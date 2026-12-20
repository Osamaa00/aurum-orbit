import { Matrix4, Vector3, type PerspectiveCamera } from 'three';
import type { SatelliteLayer } from './SatelliteLayer';

const EARTH_RADIUS = 1;

/**
 * CPU picking: project every visible satellite to screen space and return
 * the nearest one within ``radiusPx`` that is not hidden behind the Earth.
 * Projecting ~20k points is well under a millisecond.
 */
export class Picker {
  private readonly viewProj = new Matrix4();
  private readonly p = new Vector3();

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly layer: SatelliteLayer,
  ) {}

  pick(clientX: number, clientY: number, rect: DOMRect, radiusPx = 10): number | null {
    this.viewProj.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    const e = this.viewProj.elements;
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const r2 = radiusPx * radiusPx;
    const candidates: { index: number; d2: number }[] = [];

    for (let i = 0; i < this.layer.count; i++) {
      if (!this.layer.isVisible(i)) continue;
      const { x, y, z } = this.layer.positionOf(i, this.p);
      const w = e[3]! * x + e[7]! * y + e[11]! * z + e[15]!;
      if (w <= 0) continue; // behind the camera
      const sx = ((e[0]! * x + e[4]! * y + e[8]! * z + e[12]!) / w + 1) * 0.5 * rect.width;
      const sy = (1 - (e[1]! * x + e[5]! * y + e[9]! * z + e[13]!) / w) * 0.5 * rect.height;
      const d2 = (sx - px) ** 2 + (sy - py) ** 2;
      if (d2 <= r2) candidates.push({ index: i, d2 });
    }

    candidates.sort((a, b) => a.d2 - b.d2);
    for (const c of candidates) {
      if (!this.occludedByEarth(this.layer.positionOf(c.index, this.p))) return c.index;
    }
    return null;
  }

  /** Does the segment camera -> point pass through the Earth sphere? */
  private occludedByEarth(point: Vector3): boolean {
    const o = this.camera.position;
    const dx = point.x - o.x;
    const dy = point.y - o.y;
    const dz = point.z - o.z;
    const a = dx * dx + dy * dy + dz * dz;
    const b = 2 * (o.x * dx + o.y * dy + o.z * dz);
    const c = o.lengthSq() - EARTH_RADIUS * EARTH_RADIUS;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return false;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    return t > 0 && t < 1;
  }
}
