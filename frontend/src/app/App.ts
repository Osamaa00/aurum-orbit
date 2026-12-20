import { eciToGeodetic, degreesLat, degreesLong } from 'satellite.js';
import { Vector3 } from 'three';
import { dimDatasets } from '../config/theme';
import { ApiClient } from '../data/apiClient';
import { mergeDatasets } from '../domain/catalog';
import { applyFilters, countBy } from '../domain/filters';
import type { SatelliteDto } from '../domain/types';
import { earthRotation, sunDirection } from '../scene/astro';
import { Earth } from '../scene/Earth';
import { OrbitPath } from '../scene/OrbitPath';
import { Picker } from '../scene/Picker';
import { SatelliteLayer } from '../scene/SatelliteLayer';
import { SceneManager } from '../scene/SceneManager';
import { SelectionMarker } from '../scene/SelectionMarker';
import { createStarfield } from '../scene/Starfield';
import { SimulationClock } from '../sim/clock';
import { EARTH_RADIUS_KM, sceneToEci } from '../sim/frames';
import { PropagationEngine } from '../sim/PropagationEngine';
import { FilterPanel } from '../ui/FilterPanel';
import { HeaderBar } from '../ui/HeaderBar';
import { InfoPanel, type LiveTelemetry } from '../ui/InfoPanel';
import { Overlay } from '../ui/Overlay';
import { SearchBox } from '../ui/SearchBox';
import { TimeControls } from '../ui/TimeControls';
import { initialState, type AppState } from './state';
import { Store } from './store';

const CLICK_TOLERANCE_PX = 5;
const TELEMETRY_INTERVAL_MS = 250;
const HOVER_INTERVAL_MS = 100;

/**
 * Composition root and controller. Owns the long-lived services and reacts
 * to state changes; UI components only read state and call actions.
 */
export class App {
  private readonly store = new Store<AppState>(initialState());
  private readonly api = new ApiClient();
  private readonly clock = new SimulationClock();
  private readonly engine = PropagationEngine.create(() => this.clock.now());
  private readonly sceneManager: SceneManager;
  private readonly earth = new Earth();
  private readonly layer: SatelliteLayer;
  private readonly orbitPath = new OrbitPath();
  private readonly marker = new SelectionMarker();
  private readonly picker: Picker;
  private readonly datasetCache = new Map<string, SatelliteDto[]>();
  private readonly sun = new Vector3();
  private readonly tmp = new Vector3();

  private overlay!: Overlay;
  private infoPanel!: InfoPanel;
  private search!: SearchBox;
  private catalogVersion = 0;
  private orbitRequestedAt: number | null = null;
  private orbitPending = false;
  private lastTelemetry = 0;
  private pointerDown: { x: number; y: number } | null = null;
  private pointer: { x: number; y: number } | null = null;
  private lastHoverPick = 0;

  constructor(canvas: HTMLCanvasElement, private readonly uiRoot: HTMLElement) {
    this.sceneManager = new SceneManager(canvas);
    this.layer = new SatelliteLayer(this.sceneManager.pixelRatio);
    this.picker = new Picker(this.sceneManager.camera, this.layer);

    const { scene } = this.sceneManager;
    scene.add(createStarfield(), this.earth.root, this.layer.points, this.orbitPath.line, this.marker.sprite);

    this.engine.onFrame((frame) => this.layer.applyFrame(frame));
    this.sceneManager.onFrame((wall) => this.onFrame(wall));
    this.clock.onChange(() => (this.orbitRequestedAt = null));
    if (import.meta.env.DEV) {
      // Handle for end-to-end checks and console debugging; stripped from production builds.
      (window as unknown as { __aurum: unknown }).__aurum = { app: this, scene: this.sceneManager, clock: this.clock };
    }
  }

  async start(): Promise<void> {
    this.mountUi();
    this.bindState();
    this.bindInput(this.sceneManager.canvas);
    this.sceneManager.start();
    this.engine.start();

    try {
      const datasets = await this.api.datasets();
      this.store.update({ datasets, enabledDatasets: datasets.filter((d) => d.default_enabled).map((d) => d.id) });
    } catch (err) {
      this.store.update({ phase: 'error', error: describe(err) });
    }
  }

  // ---------------------------------------------------------------- setup

  private mountUi(): void {
    new HeaderBar(this.uiRoot, this.store);
    this.search = new SearchBox(this.uiRoot, this.store, (i) => this.select(i));
    new FilterPanel(this.uiRoot, this.store, {
      toggleDataset: (id, on) =>
        this.store.update((s) => ({
          enabledDatasets: on ? [...s.enabledDatasets, id] : s.enabledDatasets.filter((d) => d !== id),
        })),
    });
    this.infoPanel = new InfoPanel(this.uiRoot, this.store, {
      close: () => this.select(null),
      toggleFollow: () => this.store.update((s) => ({ following: !s.following })),
    });
    new TimeControls(this.uiRoot, this.clock);
    this.uiRoot.append(credits());
    this.overlay = new Overlay(this.uiRoot, this.store);
  }

  private bindState(): void {
    this.store.select((s) => s.enabledDatasets, () => void this.reloadCatalog(), false);
    this.store.select((s) => s.filters, () => this.refreshVisibility());
    this.store.select((s) => s.hovered, (i) => this.layer.setHovered(i));
    this.store.select((s) => s.selected, (i) => {
      this.layer.setSelected(i);
      this.orbitRequestedAt = null;
      this.orbitPath.clear();
      if (i === null) {
        this.marker.hide();
        this.store.update({ following: false });
      }
    });
    this.store.select((s) => s.following, (on) => {
      if (!on) this.sceneManager.follow(null);
    });
  }

  private bindInput(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('pointerdown', (e) => (this.pointerDown = { x: e.clientX, y: e.clientY }));
    canvas.addEventListener('pointerup', (e) => {
      const start = this.pointerDown;
      this.pointerDown = null;
      if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > CLICK_TOLERANCE_PX) return;
      const hit = this.picker.pick(e.clientX, e.clientY, canvas.getBoundingClientRect(), 12);
      if (hit !== null) this.select(hit);
    });
    canvas.addEventListener('pointermove', (e) => {
      this.pointer = { x: e.clientX, y: e.clientY };
      this.lastHoverPick = 0; // pick on the next frame
    });
    canvas.addEventListener('pointerleave', () => {
      this.pointer = null;
      this.setHover(null);
    });

    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Escape') this.select(null);
      else if (e.key === '/') {
        e.preventDefault();
        this.search.input.focus();
      } else if (e.key === ' ') {
        e.preventDefault();
        this.clock.setPaused(!this.clock.paused);
      } else if (e.key.toLowerCase() === 'f' && this.store.get().selected !== null) {
        this.store.update((s) => ({ following: !s.following }));
      } else if (e.key.toLowerCase() === 'c') {
        this.store.update({ following: false });
        this.sceneManager.recenter();
      }
    });
  }

  // -------------------------------------------------------------- actions

  private select(index: number | null): void {
    this.store.update({ selected: index });
  }

  private setHover(index: number | null, x = 0, y = 0): void {
    if (this.store.get().hovered !== index) this.store.update({ hovered: index });
    const sat = index === null ? undefined : this.store.get().catalog[index];
    this.overlay.showTooltip(sat ? sat.name : null, x, y);
  }

  private async reloadCatalog(): Promise<void> {
    const version = ++this.catalogVersion;
    const { enabledDatasets, datasets } = this.store.get();
    const missing = enabledDatasets.filter((id) => !this.datasetCache.has(id));

    this.patchStatus(missing, { loading: true });
    const results = await Promise.allSettled(
      missing.map(async (id) => {
        const res = await this.api.satellites(id);
        this.datasetCache.set(id, res.satellites);
        this.patchStatus([id], { loading: false, fetchedAt: res.fetched_at, stale: res.stale, count: res.count });
      }),
    );
    results.forEach((r, i) => {
      if (r.status === 'rejected') {
        const id = missing[i]!;
        this.patchStatus([id], { loading: false, error: describe(r.reason) });
        this.store.update((s) => ({
          toast: `Could not load ${id}: ${describe(r.reason)}`,
          enabledDatasets: s.enabledDatasets.filter((d) => d !== id),
        }));
      }
    });
    if (version !== this.catalogVersion) return; // superseded by a newer toggle

    const order = datasets.map((d) => d.id).filter((id) => this.store.get().enabledDatasets.includes(id));
    const catalog = mergeDatasets(order, this.datasetCache);
    const previous = this.selectedNoradId();

    await this.engine.load(catalog.map((s) => s.omm));
    if (version !== this.catalogVersion) return;

    this.layer.setCatalog(catalog, dimDatasets);
    const reselected = previous === null ? -1 : catalog.findIndex((s) => s.norad_id === previous);
    this.store.update({
      catalog,
      counts: countBy(catalog),
      selected: reselected >= 0 ? reselected : null,
      phase: catalog.length || this.store.get().phase === 'ready' ? 'ready' : this.store.get().phase,
    });
    if (this.store.get().phase !== 'ready' && results.every((r) => r.status === 'rejected')) {
      this.store.update({ phase: 'error', error: 'The orbit data service did not return any satellites.' });
    }
    this.refreshVisibility();
  }

  private refreshVisibility(): void {
    const { catalog, filters } = this.store.get();
    const mask = new Float32Array(catalog.length);
    const visibleCount = applyFilters(catalog, filters, mask);
    this.layer.setFilterMask(mask);
    this.store.update({ visibleCount });
  }

  private patchStatus(ids: string[], patch: AppState['datasetStatus'][string]): void {
    if (!ids.length) return;
    this.store.update((s) => {
      const next = { ...s.datasetStatus };
      for (const id of ids) next[id] = { ...next[id], ...patch, ...(patch.error ? {} : { error: undefined }) };
      return { datasetStatus: next };
    });
  }

  private selectedNoradId(): number | null {
    const { selected, catalog } = this.store.get();
    return selected === null ? null : (catalog[selected]?.norad_id ?? null);
  }

  // ------------------------------------------------------------ per frame

  private onFrame(wallMs: number): void {
    const simMs = this.clock.now();
    this.earth.setRotation(earthRotation(simMs));
    this.earth.setSunDirection(sunDirection(simMs, this.sun));
    this.layer.update(simMs);

    // Re-pick periodically too: satellites and the camera move under a still pointer.
    if (this.pointer && !this.pointerDown && wallMs - this.lastHoverPick > HOVER_INTERVAL_MS) {
      this.lastHoverPick = wallMs;
      const { x, y } = this.pointer;
      this.setHover(this.picker.pick(x, y, this.sceneManager.canvas.getBoundingClientRect(), 10), x, y);
    }

    const { selected, following, catalog } = this.store.get();
    if (selected === null || !this.layer.isAlive(selected)) {
      this.marker.hide();
      if (selected !== null && wallMs - this.lastTelemetry > TELEMETRY_INTERVAL_MS) {
        this.lastTelemetry = wallMs;
        this.infoPanel.updateLive(null);
      }
      return;
    }

    const position = this.layer.positionOf(selected, this.tmp);
    this.marker.show(position, wallMs);
    if (following) this.sceneManager.follow(position);

    const sat = catalog[selected];
    if (sat) this.maybeRefreshOrbit(selected, simMs, sat.period_min);

    if (wallMs - this.lastTelemetry > TELEMETRY_INTERVAL_MS) {
      this.lastTelemetry = wallMs;
      this.infoPanel.updateLive(this.telemetry(selected, simMs));
    }
  }

  /** Re-sample the orbit trail often enough that its bright end tracks the satellite. */
  private maybeRefreshOrbit(index: number, simMs: number, periodMin: number): void {
    if (this.orbitPending) return;
    const refreshMs = (periodMin * 60_000) / 48;
    if (this.orbitRequestedAt !== null && Math.abs(simMs - this.orbitRequestedAt) < refreshMs) return;
    this.orbitPending = true;
    this.orbitRequestedAt = simMs;
    // Start one period back so the trail ends at the satellite's current position.
    this.engine
      .orbit(index, simMs - periodMin * 60_000, periodMin)
      .then((points) => {
        if (this.store.get().selected === index) this.orbitPath.set(points);
      })
      .catch((err) => console.warn('Orbit sampling failed', err))
      .finally(() => (this.orbitPending = false));
  }

  private telemetry(index: number, simMs: number): LiveTelemetry {
    const p = this.layer.positionOf(index, this.tmp);
    const eci = sceneToEci(p.x, p.y, p.z);
    const geo = eciToGeodetic(eci, earthRotation(simMs));
    const speed = this.layer.velocityOf(index).length() * EARTH_RADIUS_KM;
    return {
      latDeg: degreesLat(geo.latitude),
      lonDeg: degreesLong(geo.longitude),
      altitudeKm: geo.height,
      speedKmS: speed,
      simMs,
    };
  }
}

function credits(): HTMLElement {
  const el = document.createElement('footer');
  el.className = 'credits';
  el.innerHTML =
    'Data: <a href="https://celestrak.org" target="_blank" rel="noopener">CelesTrak</a> · NASA · Natural Earth' +
    '<span class="keys">Drag to orbit · Scroll to zoom · Click a satellite</span>' +
    '<span class="keys"><kbd>/</kbd> search · <kbd>F</kbd> follow · <kbd>C</kbd> recenter · <kbd>Space</kbd> pause</span>';
  return el;
}

function describe(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
