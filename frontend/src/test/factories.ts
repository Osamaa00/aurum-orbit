import type { OMMJsonObject } from 'satellite.js';
import type { CatalogEntry, Constellation, OrbitClass } from '../domain/types';
import sample from './omm-sample.json';

export const ommSample = sample as unknown as OMMJsonObject[];

export function entry(
  name: string,
  overrides: Partial<CatalogEntry> & { orbit_class?: OrbitClass; constellation?: Constellation } = {},
): CatalogEntry {
  return {
    norad_id: overrides.norad_id ?? Math.floor(Math.random() * 1e6),
    name,
    intl_designator: '2020-001A',
    orbit_class: 'LEO',
    constellation: 'other',
    period_min: 95,
    apogee_km: 550,
    perigee_km: 540,
    inclination_deg: 53,
    epoch: '2026-12-20T00:00:00',
    omm: ommSample[0]!,
    dataset: 'active',
    ...overrides,
  };
}
