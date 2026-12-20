import { BufferGeometry, Float32BufferAttribute, Points, PointsMaterial } from 'three';

/**
 * Background stars on a distant sphere (deterministic layout).
 *
 * Deliberately neutral white, small and mostly faint, so they read as sky and
 * never compete with the gold satellites.
 */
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
    const b = 0.18 + Math.pow(rand(), 4) * 0.62;
    const cool = rand() * 0.06; // a hint of blue-white variety, never warm
    colors.push(b * (1 - cool), b * (1 - cool / 2), b);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const stars = new Points(
    geometry,
    new PointsMaterial({ size: 1.1, sizeAttenuation: false, vertexColors: true, depthWrite: false }),
  );
  stars.name = 'starfield';
  return stars;
}
