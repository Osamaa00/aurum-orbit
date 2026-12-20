import type { OMMJsonObject } from 'satellite.js';

export const ORBIT_CLASSES = ['LEO', 'MEO', 'GEO', 'HEO'] as const;
export type OrbitClass = (typeof ORBIT_CLASSES)[number];

export const CONSTELLATIONS = [
  'starlink',
  'oneweb',
  'kuiper',
  'china_mega',
  'gnss',
  'stations',
  'other',
] as const;
export type Constellation = (typeof CONSTELLATIONS)[number];

/** Mirrors ``app.domain.models.Satellite`` in the backend. */
export interface SatelliteDto {
  norad_id: number;
  name: string;
  intl_designator: string;
  orbit_class: OrbitClass;
  constellation: Constellation;
  period_min: number;
  apogee_km: number;
  perigee_km: number;
  inclination_deg: number;
  epoch: string;
  omm: OMMJsonObject;
}

/** A satellite inside the merged catalog, tagged with the dataset it came from. */
export interface CatalogEntry extends SatelliteDto {
  dataset: string;
}

export interface DatasetInfo {
  id: string;
  label: string;
  description: string;
  default_enabled: boolean;
}

export interface SatellitesResponse {
  dataset: DatasetInfo;
  fetched_at: string;
  stale: boolean;
  count: number;
  satellites: SatelliteDto[];
}
