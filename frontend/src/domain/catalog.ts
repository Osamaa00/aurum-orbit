import type { CatalogEntry, SatelliteDto } from './types';

/**
 * Merge datasets in the given order. A satellite present in several datasets
 * is kept once, attributed to the first dataset that lists it.
 */
export function mergeDatasets(
  order: readonly string[],
  datasets: ReadonlyMap<string, readonly SatelliteDto[]>,
): CatalogEntry[] {
  const seen = new Set<number>();
  const merged: CatalogEntry[] = [];
  for (const id of order) {
    for (const sat of datasets.get(id) ?? []) {
      if (seen.has(sat.norad_id)) continue;
      seen.add(sat.norad_id);
      merged.push({ ...sat, dataset: id });
    }
  }
  return merged;
}
