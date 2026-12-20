import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { dimDatasetColor, orbitClassColors } from '../config/theme';
import type { CatalogEntry } from '../domain/types';
import type { PositionFrame } from '../sim/PropagationEngine';

const vertexShader = /* glsl */ `
  attribute vec3 velocity;
  attribute vec3 color;
  attribute float visible;
  uniform float uDt;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform int uSelected;
  uniform int uHovered;
  varying vec3 vColor;
  varying float vHighlight;

  void main() {
    if (visible < 0.5) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    vec3 p = position + velocity * uDt;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float size = uSize * uPixelRatio * clamp(3.2 / -mv.z, 0.55, 2.2);
    vHighlight = 0.0;
    if (gl_VertexID == uSelected) { size *= 2.8; vHighlight = 1.0; }
    else if (gl_VertexID == uHovered) { size *= 2.0; vHighlight = 0.6; }
    gl_PointSize = size;
    vColor = color;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vHighlight;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float a = pow(smoothstep(0.5, 0.0, d), 1.8);
    vec3 col = mix(vColor, vec3(1.0, 0.97, 0.88), vHighlight * 0.7 + smoothstep(0.15, 0.0, d) * 0.3);
    float gain = mix(0.55, 2.2, vHighlight);
    gl_FragColor = vec4(col * a * gain, a);
  }
`;

/**
 * All satellites as one GPU point cloud (a single draw call).
 *
 * Positions arrive a few times per second from the worker; in between the
 * vertex shader extrapolates ``position + velocity * uDt``.
 */
export class SatelliteLayer {
  readonly points: Points;
  private geometry = new BufferGeometry();
  private readonly material: ShaderMaterial;
  private filterMask: Float32Array = new Float32Array(0);
  private alive: Uint8Array = new Uint8Array(0);
  private frameTimeMs = 0;
  private hasFrame = false;

  constructor(pixelRatio: number) {
    this.material = new ShaderMaterial({
      uniforms: {
        uDt: { value: 0 },
        uSize: { value: 3.6 },
        uPixelRatio: { value: pixelRatio },
        uSelected: { value: -1 },
        uHovered: { value: -1 },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.points = new Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.name = 'satellites';
    this.setCatalog([], new Set());
  }

  get count(): number {
    return this.filterMask.length;
  }

  /** Rebuild buffers for a new catalog. */
  setCatalog(catalog: readonly CatalogEntry[], dimDatasets: ReadonlySet<string>): void {
    const n = catalog.length;
    const colors = new Float32Array(n * 3);
    const color = new Color();
    catalog.forEach((sat, i) => {
      color.set(dimDatasets.has(sat.dataset) ? dimDatasetColor : orbitClassColors[sat.orbit_class]);
      color.toArray(colors, i * 3);
    });

    this.geometry.dispose();
    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', dynamic(new Float32Array(n * 3), 3));
    this.geometry.setAttribute('velocity', dynamic(new Float32Array(n * 3), 3));
    this.geometry.setAttribute('color', new BufferAttribute(colors, 3));
    this.geometry.setAttribute('visible', dynamic(new Float32Array(n), 1));
    this.points.geometry = this.geometry;

    this.filterMask = new Float32Array(n).fill(1);
    this.alive = new Uint8Array(n);
    this.hasFrame = false;
    this.setSelected(null);
    this.setHovered(null);
  }

  setFilterMask(mask: Float32Array): void {
    if (mask.length !== this.count) return; // mask for a different catalog
    this.filterMask = mask;
    this.syncVisibility();
  }

  applyFrame(frame: PositionFrame): void {
    if (frame.alive.length !== this.count) return; // stale frame for an old catalog
    (this.geometry.getAttribute('position') as BufferAttribute).copyArray(frame.positions).needsUpdate = true;
    (this.geometry.getAttribute('velocity') as BufferAttribute).copyArray(frame.velocities).needsUpdate = true;
    this.alive = frame.alive;
    this.frameTimeMs = frame.timeMs;
    this.hasFrame = true;
    this.syncVisibility();
  }

  /** Advance the shader's extrapolation to simulated time ``simMs``. */
  update(simMs: number): void {
    this.material.uniforms.uDt!.value = this.hasFrame ? (simMs - this.frameTimeMs) / 1000 : 0;
  }

  setSelected(index: number | null): void {
    this.material.uniforms.uSelected!.value = index ?? -1;
  }

  setHovered(index: number | null): void {
    this.material.uniforms.uHovered!.value = index ?? -1;
  }

  isVisible(index: number): boolean {
    return this.hasFrame && this.alive[index] === 1 && this.filterMask[index] === 1;
  }

  isAlive(index: number): boolean {
    return this.hasFrame && this.alive[index] === 1;
  }

  /** Current (extrapolated) scene position of one satellite. */
  positionOf(index: number, target = new Vector3()): Vector3 {
    const pos = (this.geometry.getAttribute('position') as BufferAttribute).array as Float32Array;
    const vel = (this.geometry.getAttribute('velocity') as BufferAttribute).array as Float32Array;
    const dt = this.material.uniforms.uDt!.value as number;
    const o = index * 3;
    return target.set(pos[o]! + vel[o]! * dt, pos[o + 1]! + vel[o + 1]! * dt, pos[o + 2]! + vel[o + 2]! * dt);
  }

  velocityOf(index: number, target = new Vector3()): Vector3 {
    const vel = (this.geometry.getAttribute('velocity') as BufferAttribute).array as Float32Array;
    const o = index * 3;
    return target.set(vel[o]!, vel[o + 1]!, vel[o + 2]!);
  }

  private syncVisibility(): void {
    const attr = this.geometry.getAttribute('visible') as BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < arr.length; i++) arr[i] = this.filterMask[i]! * (this.alive[i] ?? 0);
    attr.needsUpdate = true;
  }
}

function dynamic(array: Float32Array, size: number): BufferAttribute {
  return new BufferAttribute(array, size).setUsage(DynamicDrawUsage);
}
