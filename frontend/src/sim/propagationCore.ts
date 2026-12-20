import { json2satrec, sgp4, type OMMJsonObject, type SatRec } from 'satellite.js';
import { EARTH_RADIUS_KM, eciToScene, julianDate } from './frames';

/** Anything closer than this to Earth's centre has decayed (or diverged). */
const MIN_RADIUS_KM = EARTH_RADIUS_KM - 50;
const MAX_RADIUS_KM = 1_000_000;

export interface LoadResult {
  count: number;
  invalid: number[];
}

/**
 * SGP4 over a whole catalog, written into flat typed arrays.
 *
 * Framework-free and synchronous so it runs in a worker and in unit tests.
 * Output units: scene units (Earth radii) and Earth radii per second.
 */
export class PropagationCore {
  private satrecs: (SatRec | null)[] = [];

  load(records: readonly OMMJsonObject[]): LoadResult {
    const invalid: number[] = [];
    this.satrecs = records.map((record, i) => {
      try {
        return json2satrec(record);
      } catch {
        invalid.push(i);
        return null;
      }
    });
    return { count: records.length, invalid };
  }

  get size(): number {
    return this.satrecs.length;
  }

  /** Fill positions/velocities (3 floats each) and alive flags for ``unixMs``. */
  propagateAll(unixMs: number, pos: Float32Array, vel: Float32Array, alive: Uint8Array): number {
    const jd = julianDate(unixMs);
    let ok = 0;
    for (let i = 0; i < this.satrecs.length; i++) {
      const o = i * 3;
      if (this.propagateOne(i, jd, pos, vel, o)) {
        alive[i] = 1;
        ok++;
      } else {
        alive[i] = 0;
        pos[o] = pos[o + 1] = pos[o + 2] = 0;
        vel[o] = vel[o + 1] = vel[o + 2] = 0;
      }
    }
    return ok;
  }

  /**
   * Sample one full revolution, starting at ``unixMs``, as scene-space points.
   * Returns an empty array if the satellite cannot be propagated.
   */
  orbitPath(index: number, unixMs: number, samples: number, periodMin: number): Float32Array {
    const out = new Float32Array(samples * 3);
    const scratchVel = new Float32Array(3);
    const stepMs = (periodMin * 60_000) / (samples - 1);
    for (let s = 0; s < samples; s++) {
      const jd = julianDate(unixMs + s * stepMs);
      if (!this.propagateOne(index, jd, out, scratchVel, s * 3, true)) return new Float32Array(0);
    }
    return out;
  }

  private propagateOne(
    i: number,
    jd: number,
    pos: Float32Array,
    vel: Float32Array,
    offset: number,
    skipVelocity = false,
  ): boolean {
    const satrec = this.satrecs[i];
    if (!satrec) return false;
    const minutes = (jd - satrec.jdsatepoch) * 1440;
    const pv = sgp4(satrec, minutes);
    if (!pv) return false;
    const { position: p, velocity: v } = pv;
    const r = Math.hypot(p.x, p.y, p.z);
    if (!Number.isFinite(r) || r < MIN_RADIUS_KM || r > MAX_RADIUS_KM) return false;
    eciToScene(p, pos, offset);
    if (!skipVelocity) eciToScene(v, vel, offset);
    return true;
  }
}
