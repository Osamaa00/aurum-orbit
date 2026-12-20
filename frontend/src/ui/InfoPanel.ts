import type { Store } from '../app/store';
import type { AppState } from '../app/state';
import { constellationLabels, orbitClassColors, orbitClassLabels } from '../config/theme';
import { h } from './dom';
import { fmtAge, fmtFixed, fmtInt, fmtLat, fmtLon } from './format';

export interface LiveTelemetry {
  latDeg: number;
  lonDeg: number;
  altitudeKm: number;
  speedKmS: number;
  simMs: number;
}

export interface InfoActions {
  close(): void;
  toggleFollow(): void;
}

export class InfoPanel {
  private readonly panel = h('aside', { className: 'panel info-panel', 'aria-live': 'polite' });
  private readonly live = h('dl', { className: 'live' });

  constructor(root: HTMLElement, private readonly store: Store<AppState>, private readonly actions: InfoActions) {
    root.append(this.panel);
    store.select((s) => s.selected, () => this.render());
    store.select((s) => s.following, () => this.render());
    store.select((s) => s.catalog, () => this.render());
  }

  updateLive(t: LiveTelemetry | null): void {
    if (!t) {
      this.live.replaceChildren(h('dt', {}, 'Status'), h('dd', {}, 'No valid position (decayed or stale elements)'));
      return;
    }
    this.live.replaceChildren(
      ...row('Altitude', `${fmtInt(t.altitudeKm)} km`),
      ...row('Speed', `${fmtFixed(t.speedKmS, 2)} km/s`),
      ...row('Latitude', fmtLat(t.latDeg)),
      ...row('Longitude', fmtLon(t.lonDeg)),
    );
  }

  private render(): void {
    const { selected, catalog, following } = this.store.get();
    const sat = selected === null ? undefined : catalog[selected];
    this.panel.classList.toggle('open', !!sat);
    if (!sat) {
      this.panel.replaceChildren();
      return;
    }
    const followBtn = h(
      'button',
      { className: `chip${following ? ' active' : ''}`, onclick: () => this.actions.toggleFollow(), title: 'Camera follows the satellite (F)' },
      following ? 'Following' : 'Follow',
    );
    this.panel.replaceChildren(
      h(
        'div',
        { className: 'info-head' },
        h('div', {}, h('h2', {}, sat.name), h('div', { className: 'info-sub' }, `NORAD ${sat.norad_id} · ${sat.intl_designator}`)),
        h('button', { className: 'icon-btn', 'aria-label': 'Close (Esc)', onclick: () => this.actions.close() }, '✕'),
      ),
      h(
        'div',
        { className: 'tags' },
        h('span', { className: 'tag', style: `border-color:${orbitClassColors[sat.orbit_class]};color:${orbitClassColors[sat.orbit_class]}` }, `${sat.orbit_class} · ${orbitClassLabels[sat.orbit_class]}`),
        h('span', { className: 'tag' }, constellationLabels[sat.constellation]),
      ),
      h('h3', {}, 'Live'),
      this.live,
      h('h3', {}, 'Orbit'),
      h(
        'dl',
        {},
        ...row('Period', `${fmtFixed(sat.period_min, 1)} min`),
        ...row('Inclination', `${fmtFixed(sat.inclination_deg, 2)}°`),
        ...row('Apogee', `${fmtInt(sat.apogee_km)} km`),
        ...row('Perigee', `${fmtInt(sat.perigee_km)} km`),
        ...row('Elements epoch', fmtAge(`${sat.epoch}Z`, Date.now())),
      ),
      h('div', { className: 'info-actions' }, followBtn),
    );
  }
}

function row(label: string, value: string): HTMLElement[] {
  return [h('dt', {}, label), h('dd', {}, value)];
}
