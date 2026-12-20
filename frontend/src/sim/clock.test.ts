import { describe, expect, it } from 'vitest';
import { SimulationClock } from './clock';

function setup(start = 1_000_000) {
  let wall = 0;
  const clock = new SimulationClock(() => wall, start);
  return { clock, advance: (ms: number) => (wall += ms) };
}

describe('SimulationClock', () => {
  it('advances with wall time at 1x', () => {
    const { clock, advance } = setup();
    advance(500);
    expect(clock.now()).toBe(1_000_500);
  });

  it('applies the rate without jumping when it changes', () => {
    const { clock, advance } = setup();
    advance(1000);
    clock.setRate(60);
    expect(clock.now()).toBe(1_001_000);
    advance(1000);
    expect(clock.now()).toBe(1_061_000);
  });

  it('freezes while paused and resumes from the same instant', () => {
    const { clock, advance } = setup();
    clock.setPaused(true);
    advance(5000);
    expect(clock.now()).toBe(1_000_000);
    clock.setPaused(false);
    advance(10);
    expect(clock.now()).toBe(1_000_010);
  });

  it('jumps to a set time and notifies listeners', () => {
    const { clock } = setup();
    let calls = 0;
    clock.onChange(() => calls++);
    clock.setTime(42);
    expect(clock.now()).toBe(42);
    expect(calls).toBe(1);
  });

  it('rejects non-finite rates', () => {
    expect(() => setup().clock.setRate(Infinity)).toThrow(RangeError);
  });
});
