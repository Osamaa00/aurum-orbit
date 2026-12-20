export type TimeSource = () => number;

/**
 * Simulation clock decoupled from wall time.
 *
 * Simulated time advances at ``rate`` times real time. Changing the rate,
 * pausing or jumping rebases the clock so simulated time never jumps.
 */
export class SimulationClock {
  private baseWall: number;
  private baseSim: number;
  private _rate = 1;
  private _paused = false;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly wallNow: TimeSource = () => performance.now(),
    startSimMs: number = Date.now(),
  ) {
    this.baseWall = wallNow();
    this.baseSim = startSimMs;
  }

  /** Current simulated time, as Unix milliseconds. */
  now(): number {
    if (this._paused) return this.baseSim;
    return this.baseSim + (this.wallNow() - this.baseWall) * this._rate;
  }

  get rate(): number {
    return this._rate;
  }

  get paused(): boolean {
    return this._paused;
  }

  setRate(rate: number): void {
    if (!Number.isFinite(rate)) throw new RangeError('rate must be finite');
    this.rebase();
    this._rate = rate;
    this.emit();
  }

  setPaused(paused: boolean): void {
    this.rebase();
    this._paused = paused;
    this.emit();
  }

  /** Jump to a simulated instant (Unix ms). */
  setTime(simMs: number): void {
    this.baseWall = this.wallNow();
    this.baseSim = simMs;
    this.emit();
  }

  /** Back to live: current wall-clock time at 1x. */
  reset(): void {
    this._rate = 1;
    this._paused = false;
    this.setTime(Date.now());
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private rebase(): void {
    this.baseSim = this.now();
    this.baseWall = this.wallNow();
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }
}
