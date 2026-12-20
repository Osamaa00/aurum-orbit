import {
  CONSTELLATIONS,
  ORBIT_CLASSES,
  type CatalogEntry,
  type Constellation,
  type OrbitClass,
} from './types';

export interface FilterState {
  orbitClasses: Record<OrbitClass, boolean>;
  constellations: Record<Constellation, boolean>;
}

export function defaultFilters(): FilterState {
  return {
    orbitClasses: Object.fromEntries(ORBIT_CLASSES.map((c) => [c, true])) as FilterState['orbitClasses'],
    constellations: Object.fromEntries(
      CONSTELLATIONS.map((c) => [c, true]),
    ) as FilterState['constellations'],
  };
}

/** Writes 1 (shown) or 0 (hidden) per satellite into ``out``; returns the shown count. */
export function applyFilters(
  catalog: readonly CatalogEntry[],
  filters: FilterState,
  out: Float32Array,
): number {
  let shown = 0;
  for (let i = 0; i < catalog.length; i++) {
    const sat = catalog[i]!;
    const on = filters.orbitClasses[sat.orbit_class] && filters.constellations[sat.constellation];
    out[i] = on ? 1 : 0;
    if (on) shown++;
  }
  return shown;
}

export interface Counts {
  orbitClasses: Record<OrbitClass, number>;
  constellations: Record<Constellation, number>;
}

export function countBy(catalog: readonly CatalogEntry[]): Counts {
  const counts: Counts = {
    orbitClasses: { LEO: 0, MEO: 0, GEO: 0, HEO: 0 },
    constellations: Object.fromEntries(CONSTELLATIONS.map((c) => [c, 0])) as Counts['constellations'],
  };
  for (const sat of catalog) {
    counts.orbitClasses[sat.orbit_class]++;
    counts.constellations[sat.constellation]++;
  }
  return counts;
}

export interface SearchHit {
  index: number;
  score: number;
}

/**
 * Rank satellites by how well they match ``query``:
 * exact NORAD id, then name prefix, then word prefix, then substring.
 */
export function searchCatalog(
  catalog: readonly CatalogEntry[],
  query: string,
  limit = 20,
): SearchHit[] {
  const q = query.trim().toUpperCase();
  if (!q) return [];
  const asId = /^\d+$/.test(q) ? Number(q) : null;
  const hits: SearchHit[] = [];
  for (let i = 0; i < catalog.length; i++) {
    const sat = catalog[i]!;
    const name = sat.name.toUpperCase();
    let score = 0;
    if (asId !== null && sat.norad_id === asId) score = 100;
    else if (name === q) score = 90;
    else if (name.startsWith(q)) score = 70;
    else if (name.includes(` ${q}`) || name.includes(`-${q}`) || name.includes(`(${q}`)) score = 50;
    else if (name.includes(q)) score = 30;
    else if (sat.intl_designator.toUpperCase().startsWith(q)) score = 20;
    if (score > 0) hits.push({ index: i, score });
  }
  hits.sort((a, b) => b.score - a.score || catalog[a.index]!.name.localeCompare(catalog[b.index]!.name));
  return hits.slice(0, limit);
}
