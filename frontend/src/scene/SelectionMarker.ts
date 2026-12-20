import { CanvasTexture, Sprite, SpriteMaterial, Vector3 } from 'three';
import { palette } from '../config/theme';

function ringTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.strokeStyle = palette.goldBright;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 8, 0, Math.PI * 2);
  ctx.stroke();
  // Four tick marks, like a targeting reticle.
  ctx.lineWidth = 4;
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const r1 = size / 2 - 22;
    const r2 = size / 2 - 2;
    ctx.beginPath();
    ctx.moveTo(size / 2 + Math.cos(a) * r1, size / 2 + Math.sin(a) * r1);
    ctx.lineTo(size / 2 + Math.cos(a) * r2, size / 2 + Math.sin(a) * r2);
    ctx.stroke();
  }
  return new CanvasTexture(canvas);
}

/** Screen-constant reticle drawn around the selected satellite. */
export class SelectionMarker {
  readonly sprite: Sprite;

  constructor() {
    this.sprite = new Sprite(
      new SpriteMaterial({ map: ringTexture(), sizeAttenuation: false, depthWrite: false, transparent: true }),
    );
    this.sprite.visible = false;
    this.sprite.renderOrder = 10;
  }

  show(position: Vector3, wallMs: number): void {
    this.sprite.position.copy(position);
    const pulse = 1 + 0.08 * Math.sin(wallMs / 220);
    this.sprite.scale.setScalar(0.045 * pulse);
    this.sprite.material.rotation = wallMs / 2400;
    this.sprite.visible = true;
  }

  hide(): void {
    this.sprite.visible = false;
  }
}
