import type { SimulationClock } from '../sim/clock';
import { h } from './dom';
import { fmtRate, fmtUtc } from './format';

const RATES = [1, 10, 60, 300, 1800, 3600] as const;

export class TimeControls {
  private readonly date = h('span', { className: 'clock-date' });
  private readonly time = h('span', { className: 'clock-time' });
  private readonly rateLabel = h('span', { className: 'rate-label' });
  private readonly playBtn = h('button', { className: 'icon-btn', title: 'Pause / play (Space)' });
  private readonly rateButtons: HTMLButtonElement[];
  private readonly picker = h('input', { type: 'datetime-local', className: 'time-input', step: 1, 'aria-label': 'Jump to UTC time' });

  constructor(root: HTMLElement, private readonly clock: SimulationClock) {
    this.playBtn.addEventListener('click', () => clock.setPaused(!clock.paused));
    this.rateButtons = RATES.map((rate) =>
      h('button', { className: 'chip rate', onclick: () => clock.setRate(rate), title: `${rate}x real time` }, rate === 1 ? '1x' : `${rate}x`),
    );
    this.picker.addEventListener('change', () => {
      const ms = Date.parse(`${this.picker.value}Z`);
      if (Number.isFinite(ms)) clock.setTime(ms);
    });

    root.append(
      h(
        'section',
        { className: 'panel time-panel', 'aria-label': 'Simulation time' },
        h('div', { className: 'clock' }, this.date, this.time, h('span', { className: 'clock-zone' }, 'UTC')),
        h(
          'div',
          { className: 'time-row' },
          this.playBtn,
          ...this.rateButtons,
          h('button', { className: 'chip live', onclick: () => clock.reset(), title: 'Back to the current time at 1x' }, 'Now'),
        ),
        h('div', { className: 'time-row small' }, this.rateLabel, this.picker),
      ),
    );
    clock.onChange(() => this.renderControls());
    this.renderControls();
    const loop = () => {
      this.renderClock();
      requestAnimationFrame(loop);
    };
    loop();
  }

  private renderClock(): void {
    const { date, time } = fmtUtc(this.clock.now());
    if (this.date.textContent !== date) this.date.textContent = date;
    if (this.time.textContent !== time) this.time.textContent = time;
  }

  private renderControls(): void {
    this.playBtn.textContent = this.clock.paused ? '▶' : '❚❚';
    this.playBtn.setAttribute('aria-label', this.clock.paused ? 'Play' : 'Pause');
    this.rateButtons.forEach((btn, i) => btn.classList.toggle('active', RATES[i] === this.clock.rate));
    const live = !this.clock.paused && this.clock.rate === 1 && Math.abs(this.clock.now() - Date.now()) < 2000;
    this.rateLabel.textContent = this.clock.paused ? 'Paused' : live ? 'Live' : fmtRate(this.clock.rate);
    this.rateLabel.classList.toggle('is-live', live);
    this.picker.value = new Date(this.clock.now()).toISOString().slice(0, 19);
  }
}
