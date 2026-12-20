import type { Store } from '../app/store';
import type { AppState } from '../app/state';
import { constellationLabels, dimDatasetColor, dimDatasets, orbitClassColors, orbitClassLabels } from '../config/theme';
import { CONSTELLATIONS, ORBIT_CLASSES } from '../domain/types';
import { h } from './dom';
import { fmtInt } from './format';

export interface FilterActions {
  toggleDataset(id: string, enabled: boolean): void;
}

export class FilterPanel {
  private readonly body = h('div', { className: 'filter-body' });
  private readonly panel: HTMLElement;

  constructor(root: HTMLElement, private readonly store: Store<AppState>, private readonly actions: FilterActions) {
    const toggle = h('button', { className: 'panel-title', 'aria-expanded': 'true' }, 'Layers & filters');
    this.panel = h('aside', { className: 'panel filter-panel' }, toggle, this.body);
    toggle.addEventListener('click', () => {
      const collapsed = this.panel.classList.toggle('collapsed');
      toggle.setAttribute('aria-expanded', String(!collapsed));
    });
    if (window.innerWidth < 1000) this.panel.classList.add('collapsed');
    root.append(this.panel);
    store.select((s) => s.datasets, () => this.render());
    store.select((s) => s.datasetStatus, () => this.render());
    store.select((s) => s.counts, () => this.render());
    store.select((s) => s.filters, () => this.render());
  }

  private render(): void {
    const s = this.store.get();
    const datasetRows = s.datasets.map((d) => {
      const status = s.datasetStatus[d.id];
      const enabled = s.enabledDatasets.includes(d.id);
      const input = h('input', { type: 'checkbox', checked: enabled, disabled: status?.loading });
      input.addEventListener('change', () => this.actions.toggleDataset(d.id, input.checked));
      const color = dimDatasets.has(d.id) ? dimDatasetColor : orbitClassColors.LEO;
      return h(
        'label',
        { className: 'row', title: d.description },
        input,
        h('span', { className: 'swatch', style: `background:${color}` }),
        h('span', { className: 'row-label' }, d.label),
        h('span', { className: 'row-count' }, status?.loading ? '...' : status?.error ? '!' : status?.count ? fmtInt(status.count) : ''),
      );
    });

    const classRows = ORBIT_CLASSES.map((c) =>
      this.filterRow(orbitClassLabels[c], c, s.filters.orbitClasses[c], s.counts?.orbitClasses[c], orbitClassColors[c], (on) =>
        this.store.update((st) => ({ filters: { ...st.filters, orbitClasses: { ...st.filters.orbitClasses, [c]: on } } })),
      ),
    );
    const constRows = CONSTELLATIONS.map((c) =>
      this.filterRow(constellationLabels[c], null, s.filters.constellations[c], s.counts?.constellations[c], null, (on) =>
        this.store.update((st) => ({ filters: { ...st.filters, constellations: { ...st.filters.constellations, [c]: on } } })),
      ),
    );

    this.body.replaceChildren(
      h('h3', {}, 'Datasets'),
      ...datasetRows,
      h('h3', {}, 'Orbit'),
      ...classRows,
      h('h3', {}, 'Constellation'),
      ...constRows,
    );
  }

  private filterRow(
    label: string,
    tag: string | null,
    on: boolean,
    count: number | undefined,
    color: string | null,
    onChange: (on: boolean) => void,
  ): HTMLElement {
    const input = h('input', { type: 'checkbox', checked: on });
    input.addEventListener('change', () => onChange(input.checked));
    return h(
      'label',
      { className: 'row' },
      input,
      color ? h('span', { className: 'swatch', style: `background:${color}` }) : h('span', { className: 'swatch hollow' }),
      h('span', { className: 'row-label' }, tag ? h('b', {}, tag) : null, tag ? ` ${label}` : label),
      h('span', { className: 'row-count' }, count !== undefined ? fmtInt(count) : ''),
    );
  }
}
