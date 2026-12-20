import { gstime, jday, sunPos } from 'satellite.js';
import { Vector3 } from 'three';
import { julianDate } from '../sim/frames';

/** Greenwich Mean Sidereal Time, radians: the Earth's rotation angle. */
export function earthRotation(unixMs: number): number {
  return gstime(julianDate(unixMs));
}

/** Unit vector to the Sun in scene coordinates (inertial frame). */
export function sunDirection(unixMs: number, target = new Vector3()): Vector3 {
  const { rsun } = sunPos(jday(new Date(unixMs)));
  return target.set(rsun.x, rsun.z, -rsun.y).normalize();
}
