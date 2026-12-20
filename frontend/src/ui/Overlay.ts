import type { Store } from '../app/store';
import type { AppState } from '../app/state';
import { h } from './dom';

/** Boot screen, fatal-error screen, hover tooltip and transient toasts. */
export class Overlay {
  private readonly boot = h('div', { className: 'boot' }, h('div', { className: 'boot-ring' }), h('p', {}, 'Acquiring orbital elements...'));
  private readonly tooltip = h('div', { className: 'tooltip', role: 'tooltip' });
  private readonly toast = h('div', { className: 'toast', role: 'status' });
  private toastTimer: number | undefined;

  constructor(root: HTMLElement, private readonly store: Store<AppState>) {
    root.append(this.boot, this.tooltip, this.toast);
    store.select((s) => s.phase, () => this.renderPhase());
    store.select((s) => s.error, () => this.renderPhase());
    store.select((s) => s.toast, (msg) => this.showToast(msg), false);
  }

  showTooltip(text: string | null, x = 0, y = 0): void {
    if (!text) {
      this.tooltip.classList.remove('open');
      return;
    }
    this.tooltip.textContent = text;
    this.tooltip.style.transform = `translate(${x + 14}px, ${y + 14}px)`;
    this.tooltip.classList.add('open');
  }

  private renderPhase(): void {
    const { phase, error } = this.store.get();
    this.boot.classList.toggle('hidden', phase === 'ready');
    if (phase === 'error') {
      this.boot.replaceChildren(
        h('h2', {}, 'Could not load orbital data'),
        h('p', {}, error ?? 'Unknown error'),
        h('button', { className: 'chip', onclick: () => location.reload() }, 'Retry'),
      );
    }
  }

  private showToast(message: string | null): void {
    if (!message) return;
    this.toast.textContent = message;
    this.toast.classList.add('open');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toast.classList.remove('open');
      this.store.update({ toast: null });
    }, 4000);
  }
}
