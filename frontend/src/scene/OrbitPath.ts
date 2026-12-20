import { BufferAttribute, BufferGeometry, Color, Line, LineBasicMaterial } from 'three';
import { palette } from '../config/theme';

/**
 * One revolution of the selected satellite. Samples start at "now", so the
 * line fades in toward the satellite like a comet tail.
 */
export class OrbitPath {
  readonly line: Line;
  private readonly geometry = new BufferGeometry();

  constructor() {
    this.line = new Line(
      this.geometry,
      new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    this.line.frustumCulled = false;
    this.line.visible = false;
    this.line.name = 'orbit-path';
  }

  set(points: Float32Array): void {
    const n = points.length / 3;
    if (n < 2) {
      this.clear();
      return;
    }
    const colors = new Float32Array(n * 3);
    const gold = new Color(palette.goldBright);
    for (let i = 0; i < n; i++) {
      const t = 0.08 + 1.4 * Math.pow(i / (n - 1), 2.0);
      colors[i * 3] = gold.r * t;
      colors[i * 3 + 1] = gold.g * t;
      colors[i * 3 + 2] = gold.b * t;
    }
    this.geometry.setAttribute('position', new BufferAttribute(points, 3));
    this.geometry.setAttribute('color', new BufferAttribute(colors, 3));
    this.geometry.computeBoundingSphere();
    this.line.visible = true;
  }

  clear(): void {
    this.line.visible = false;
  }
}
