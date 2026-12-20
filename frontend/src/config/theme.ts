import type { Constellation, OrbitClass } from '../domain/types';

/** Single source of truth for the black and gold palette (hex strings). */
export const palette = {
  space: '#050505',
  panel: 'rgba(10, 9, 6, 0.78)',
  gold: '#D4AF37',
  goldBright: '#F5C451',
  amber: '#D99A2B',
  champagne: '#F3E5AB',
  bronze: '#8A6A35',
  text: '#EDE3C8',
  textDim: '#9C8F6E',
} as const;

export const orbitClassColors: Record<OrbitClass, string> = {
  LEO: palette.goldBright,
  MEO: palette.amber,
  GEO: palette.champagne,
  HEO: '#E07B39',
};

export const orbitClassLabels: Record<OrbitClass, string> = {
  LEO: 'Low Earth',
  MEO: 'Medium Earth',
  GEO: 'Geosynchronous',
  HEO: 'Highly elliptical',
};

export const constellationLabels: Record<Constellation, string> = {
  starlink: 'Starlink',
  oneweb: 'OneWeb',
  kuiper: 'Kuiper',
  china_mega: 'Qianfan / Guowang',
  gnss: 'Navigation (GNSS)',
  stations: 'Space stations',
  other: 'Everything else',
};

/** Satellites from these datasets are drawn dimmer. */
export const dimDatasetColor = palette.bronze;

/** Datasets drawn in the dim colour instead of by orbit class. */
export const dimDatasets: ReadonlySet<string> = new Set(["debris"]);
