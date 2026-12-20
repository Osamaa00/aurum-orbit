import type { Store } from '../app/store';
import type { AppState } from '../app/state';
import { h } from './dom';
import { fmtAge, fmtInt } from './format';

export class HeaderBar {
  private readonly stats = h('div', { className: 'stats' });

  constructor(root: HTMLElement, private readonly store: Store<AppState>) {
    root.append(
      h(
        'header',
        { className: 'panel header' },
        h(
          'div',
          { className: 'brand' },
          h('span', { className: 'brand-mark', 'aria-hidden': 'true' }),
          h('span', { className: 'brand-name' }, 'AURUM'),
          h('span', { className: 'brand-sub' }, 'ORBIT'),
        ),
        this.stats,
      ),
    );
    store.subscribe(() => this.render());
    setInterval(() => this.render(), 30_000);
    this.render();
  }

  private render(): void {
    const s = this.store.get();
    const ages = Object.values(s.datasetStatus)
      .map((d) => d.fetchedAt)
      .filter((d): d is string => !!d)
      .sort();
    const stale = Object.values(s.datasetStatus).some((d) => d.stale);
    this.stats.replaceChildren(
      stat(fmtInt(s.catalog.length), 'tracked'),
      stat(fmtInt(s.visibleCount), 'shown'),
      h(
        'div',
        { className: `freshness${stale ? ' stale' : ''}`, title: 'When orbital elements were last downloaded' },
        ages[0] ? `Elements ${fmtAge(ages[0], Date.now())}${stale ? ' (cached)' : ''}` : 'Loading elements...',
      ),
    );
  }
}

function stat(value: string, label: string): HTMLElement {
  return h('div', { className: 'stat' }, h('span', { className: 'stat-value' }, value), h('span', { className: 'stat-label' }, label));
}
