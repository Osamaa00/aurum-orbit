import { BufferGeometry, Float32BufferAttribute, Points, PointsMaterial } from 'three';

/** Warm-tinted background stars on a distant sphere (deterministic layout). */
export function createStarfield(count = 6000, radius = 600, seed = 7): Points {
  let s = seed;
  const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const positions: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i < count; i++) {
    const u = rand() * 2 - 1;
    const theta = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    positions.push(radius * r * Math.cos(theta), radius * u, radius * r * Math.sin(theta));
    const b = 0.25 + Math.pow(rand(), 3) * 0.75;
    colors.push(b, b * 0.92, b * 0.75);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const stars = new Points(
    geometry,
    new PointsMaterial({ size: 1.4, sizeAttenuation: false, vertexColors: true, depthWrite: false }),
  );
  stars.name = 'starfield';
  return stars;
}
