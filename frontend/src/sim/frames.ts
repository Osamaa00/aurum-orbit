/**
 * Frame conventions.
 *
 * Physics uses TEME/ECI kilometres (Z = north pole). The scene is Three.js
 * (Y = up) in Earth radii, so: scene = (x, z, -y) / EARTH_RADIUS_KM.
 * With this mapping, rotating the Earth mesh about scene Y by GMST turns
 * Earth-fixed coordinates into inertial ones.
 */
export const EARTH_RADIUS_KM = 6371;
const MS_PER_DAY = 86_400_000;
const UNIX_EPOCH_JD = 2_440_587.5;

export function julianDate(unixMs: number): number {
  return unixMs / MS_PER_DAY + UNIX_EPOCH_JD;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function eciToScene(v: Vec3, out: Float32Array, offset: number): void {
  out[offset] = v.x / EARTH_RADIUS_KM;
  out[offset + 1] = v.z / EARTH_RADIUS_KM;
  out[offset + 2] = -v.y / EARTH_RADIUS_KM;
}

export function sceneToEci(x: number, y: number, z: number): Vec3 {
  return { x: x * EARTH_RADIUS_KM, y: -z * EARTH_RADIUS_KM, z: y * EARTH_RADIUS_KM };
}
