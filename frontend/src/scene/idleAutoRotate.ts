export interface IdleAutoRotateOptions {
  /** Cruise speed in OrbitControls units (1 = one revolution per minute). */
  speed: number;
  /** Quiet time after the last interaction before rotation resumes. */
  resumeAfterMs: number;
  /** Roughly how long the speed takes to ease back up to cruise. */
  easeInMs: number;
}

export const DEFAULT_IDLE_AUTO_ROTATE: IdleAutoRotateOptions = {
  speed: 0.35, // about three minutes per revolution
  resumeAfterMs: 5000,
  easeInMs: 1500,
};

/**
 * Decides how fast the camera should drift around the globe.
 *
 * Any interaction stops the drift at once, so it never fights the user. After
 * ``resumeAfterMs`` of quiet the speed eases back in, so it never jerks.
 * Pure state and arithmetic: the caller supplies the times.
 */
export class IdleAutoRotate {
  private lastInteraction = -Infinity;
  private current = 0;

  constructor(private readonly options: IdleAutoRotateOptions = DEFAULT_IDLE_AUTO_ROTATE) {}

  interact(nowMs: number): void {
    this.lastInteraction = nowMs;
    this.current = 0;
  }

  /** Advance by ``deltaMs`` and return the speed to apply this frame. */
  step(nowMs: number, deltaMs: number): number {
    const idle = nowMs - this.lastInteraction >= this.options.resumeAfterMs;
    const target = idle ? this.options.speed : 0;
    // Exponential approach: about 95% of the way after easeInMs.
    const k = 1 - Math.exp((-3 * Math.max(deltaMs, 0)) / this.options.easeInMs);
    this.current += (target - this.current) * k;
    if (Math.abs(target - this.current) < 1e-4) this.current = target;
    return this.current;
  }
}
