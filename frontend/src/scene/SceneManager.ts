import {
  ACESFilmicToneMapping,
  Color,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { palette } from '../config/theme';
import { IdleAutoRotate } from './idleAutoRotate';

const UP = new Vector3(0, 1, 0);

export type FrameCallback = (wallMs: number, deltaMs: number) => void;

/** Owns renderer, camera, controls and the render loop. */
export class SceneManager {
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly renderer: WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly callbacks: FrameCallback[] = [];
  private lastWall = performance.now();
  private followTarget: Vector3 | null = null;
  private readonly autoRotate = new IdleAutoRotate();

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.scene.background = new Color(palette.space);

    this.camera = new PerspectiveCamera(45, 1, 0.005, 2000);
    this.camera.position.set(2.6, 1.9, 4.6);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 1.08;
    this.controls.maxDistance = 60;
    this.controls.rotateSpeed = 0.55;
    this.controls.zoomSpeed = 0.9;

    // Drift slowly around the globe whenever the viewer is idle. Clicks, drags,
    // pans, zooms and key presses stop it; it eases back in after a quiet spell.
    const interact = () => this.autoRotate.interact(performance.now());
    this.controls.addEventListener('start', interact);
    this.controls.addEventListener('end', interact);
    for (const type of ['pointerdown', 'wheel', 'touchstart'] as const) {
      canvas.addEventListener(type, interact, { passive: true });
    }
    window.addEventListener('keydown', interact);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new Vector2(1, 1), 0.5, 0.35, 0.55));
    this.composer.addPass(new OutputPass());

    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  get pixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  onFrame(cb: FrameCallback): void {
    this.callbacks.push(cb);
  }

  start(): void {
    this.renderer.setAnimationLoop((t) => this.tick(t));
  }

  /**
   * Third-person follow: keep the orbit-controls pivot on ``position``
   * while preserving the user's viewing angle and distance.
   */
  follow(position: Vector3 | null): void {
    if (!position) {
      this.followTarget = null;
      return;
    }
    if (!this.followTarget) this.followTarget = new Vector3();
    this.followTarget.copy(position);
  }

  /** Return the camera pivot to the Earth's centre. */
  recenter(): void {
    this.followTarget = null;
    const offset = this.camera.position.clone().sub(this.controls.target);
    this.controls.target.set(0, 0, 0);
    this.camera.position.copy(offset.setLength(Math.max(offset.length(), 3)));
  }

  private tick(wallMs: number): void {
    const delta = wallMs - this.lastWall;
    this.lastWall = wallMs;
    for (const cb of this.callbacks) cb(wallMs, delta);

    if (this.followTarget) {
      const shift = this.followTarget.clone().sub(this.controls.target);
      // Ease in on the first frames, then lock on.
      const k = shift.length() > 0.05 ? 0.15 : 1;
      shift.multiplyScalar(k);
      this.controls.target.add(shift);
      this.camera.position.add(shift);
    }
    // Idle drift is applied to the camera directly, not via controls.autoRotate,
    // so it never feeds the damping momentum and stops dead on interaction.
    const speed = this.autoRotate.step(wallMs, delta);
    if (speed > 0) {
      const angle = ((speed * 2 * Math.PI) / 60) * (delta / 1000);
      const offset = this.camera.position.clone().sub(this.controls.target);
      offset.applyAxisAngle(UP, -angle);
      this.camera.position.copy(this.controls.target).add(offset);
    }
    this.controls.update();
    this.composer.render();
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
