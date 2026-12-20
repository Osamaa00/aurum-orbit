import type { Store } from '../app/store';
import type { AppState } from '../app/state';
import { orbitClassColors } from '../config/theme';
import { searchCatalog } from '../domain/filters';
import { h } from './dom';

export class SearchBox {
  readonly input = h('input', {
    type: 'search',
    className: 'search-input',
    placeholder: 'Search name or NORAD ID  ( / )',
    'aria-label': 'Search satellites',
    autocomplete: 'off',
    spellcheck: false,
  });
  private readonly list = h('ul', { className: 'search-results', role: 'listbox' });
  private results: number[] = [];
  private active = 0;

  constructor(root: HTMLElement, private readonly store: Store<AppState>, private readonly onSelect: (index: number) => void) {
    root.append(h('div', { className: 'panel search' }, this.input, this.list));
    this.input.addEventListener('input', () => this.update());
    this.input.addEventListener('focus', () => this.update());
    this.input.addEventListener('blur', () => setTimeout(() => this.close(), 150));
    this.input.addEventListener('keydown', (e) => this.onKey(e));
  }

  private update(): void {
    const catalog = this.store.get().catalog;
    this.results = searchCatalog(catalog, this.input.value, 12).map((hit) => hit.index);
    this.active = 0;
    this.renderList();
  }

  private renderList(): void {
    const catalog = this.store.get().catalog;
    this.list.replaceChildren(
      ...this.results.map((index, i) => {
        const sat = catalog[index]!;
        const li = h(
          'li',
          { className: i === this.active ? 'active' : '', role: 'option' },
          h('span', { className: 'dot', style: `background:${orbitClassColors[sat.orbit_class]}` }),
          h('span', { className: 'result-name' }, sat.name),
          h('span', { className: 'result-id' }, `#${sat.norad_id}`),
        );
        li.addEventListener('mousedown', (e) => {
          e.preventDefault();
          this.choose(index);
        });
        return li;
      }),
    );
    this.list.classList.toggle('open', this.results.length > 0);
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = this.results.length;
      if (n) this.active = (this.active + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
      this.renderList();
    } else if (e.key === 'Enter' && this.results.length) {
      this.choose(this.results[this.active]!);
    } else if (e.key === 'Escape') {
      this.input.blur();
    }
  }

  private choose(index: number): void {
    this.onSelect(index);
    this.input.value = '';
    this.close();
    this.input.blur();
  }

  private close(): void {
    this.results = [];
    this.renderList();
  }
}
