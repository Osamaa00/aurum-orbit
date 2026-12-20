import { describe, expect, it } from 'vitest';
import { IdleAutoRotate } from './idleAutoRotate';

const opts = { speed: 0.4, resumeAfterMs: 5000, easeInMs: 1000 };

function run(r: IdleAutoRotate, fromMs: number, toMs: number, stepMs = 16): number {
  let speed = 0;
  for (let t = fromMs; t <= toMs; t += stepMs) speed = r.step(t, stepMs);
  return speed;
}

describe('IdleAutoRotate', () => {
  it('cruises when nobody has interacted', () => {
    expect(run(new IdleAutoRotate(opts), 0, 3000)).toBeCloseTo(0.4, 3);
  });

  it('eases in rather than jumping to full speed', () => {
    const r = new IdleAutoRotate(opts);
    const first = r.step(0, 16);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(0.05);
  });

  it('stops immediately on interaction and stays stopped while active', () => {
    const r = new IdleAutoRotate(opts);
    run(r, 0, 3000);
    r.interact(3000);
    expect(r.step(3000, 16)).toBe(0);
    expect(run(r, 3016, 7900)).toBe(0); // still within the 5 s quiet period
  });

  it('resumes after the quiet period', () => {
    const r = new IdleAutoRotate(opts);
    r.interact(0);
    expect(run(r, 0, 4900)).toBe(0);
    expect(run(r, 5000, 8000)).toBeCloseTo(0.4, 3);
  });

  it('ignores negative frame deltas', () => {
    const r = new IdleAutoRotate(opts);
    expect(r.step(0, -50)).toBe(0);
  });
});
