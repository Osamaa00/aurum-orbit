import { describe, expect, it } from 'vitest';
import { ommSample } from '../test/factories';
import { EARTH_RADIUS_KM, sceneToEci } from './frames';
import { PropagationCore } from './propagationCore';

const epochMs = Date.parse(`${ommSample[0]!.EPOCH}Z`);

function radiusKm(pos: Float32Array, i: number): number {
  return Math.hypot(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!) * EARTH_RADIUS_KM;
}

describe('PropagationCore', () => {
  const core = new PropagationCore();
  const load = core.load(ommSample);
  const n = ommSample.length;
  const pos = new Float32Array(n * 3);
  const vel = new Float32Array(n * 3);
  const alive = new Uint8Array(n);
  const ok = core.propagateAll(epochMs + 60_000, pos, vel, alive);
  const idx = (name: string) => ommSample.findIndex((r) => r.OBJECT_NAME === name);

  it('loads every valid record', () => {
    expect(load).toEqual({ count: n, invalid: [] });
    expect(ok).toBe(n);
  });

  it('puts the ISS in low Earth orbit at orbital speed', () => {
    const i = idx('ISS (ZARYA)');
    const altitude = radiusKm(pos, i) - EARTH_RADIUS_KM;
    expect(altitude).toBeGreaterThan(350);
    expect(altitude).toBeLessThan(460);
    const speed = Math.hypot(vel[i * 3]!, vel[i * 3 + 1]!, vel[i * 3 + 2]!) * EARTH_RADIUS_KM;
    expect(speed).toBeCloseTo(7.66, 1);
  });

  it('puts a geostationary satellite near 42,164 km from Earth centre', () => {
    expect(radiusKm(pos, idx('INTELSAT 902 (IS-902)'))).toBeCloseTo(42_164, -2);
  });

  it('maps the ECI north pole to scene +Y', () => {
    // ISS inclination is 51.6 deg, so |z_eci| / r can never exceed sin(51.6 deg).
    const i = idx('ISS (ZARYA)');
    const eci = sceneToEci(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
    expect(Math.abs(eci.z) / Math.hypot(eci.x, eci.y, eci.z)).toBeLessThanOrEqual(Math.sin((51.7 * Math.PI) / 180));
  });

  it('marks satellites as dead far outside their element validity', () => {
    const decayed = new Uint8Array(n);
    core.propagateAll(epochMs + 200 * 365 * 86_400_000, new Float32Array(n * 3), new Float32Array(n * 3), decayed);
    expect(decayed[idx('ISS (ZARYA)')]).toBe(0);
  });

  it('samples a closed orbit for one period', () => {
    const i = idx('ISS (ZARYA)');
    const path = core.orbitPath(i, epochMs, 181, 92.9);
    expect(path).toHaveLength(181 * 3);
    const gap = Math.hypot(path[0]! - path[540]!, path[1]! - path[541]!, path[2]! - path[542]!) * EARTH_RADIUS_KM;
    expect(gap).toBeLessThan(150); // start and end nearly coincide
  });

  it('flags malformed records as invalid instead of throwing', () => {
    const c = new PropagationCore();
    const bad = { ...ommSample[0]!, EPOCH: 'not a date', MEAN_MOTION: 'x' };
    const result = c.load([bad, ommSample[0]!]);
    const a = new Uint8Array(2);
    c.propagateAll(epochMs, new Float32Array(6), new Float32Array(6), a);
    expect(a[1]).toBe(1);
    expect(result.count).toBe(2);
    expect(a[0] === 0 || result.invalid.includes(0)).toBe(true);
  });
});
