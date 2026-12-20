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
