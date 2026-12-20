import { describe, expect, it } from 'vitest';
import { entry } from '../test/factories';
import { mergeDatasets } from './catalog';
import { applyFilters, countBy, defaultFilters, searchCatalog } from './filters';

const catalog = [
  entry('ISS (ZARYA)', { norad_id: 25544, constellation: 'stations' }),
  entry('STARLINK-1008', { norad_id: 44714, constellation: 'starlink' }),
  entry('STARLINK-2000', { norad_id: 46000, constellation: 'starlink' }),
  entry('INTELSAT 902', { norad_id: 26900, orbit_class: 'GEO' }),
];

describe('applyFilters', () => {
  it('shows everything by default', () => {
    const mask = new Float32Array(catalog.length);
    expect(applyFilters(catalog, defaultFilters(), mask)).toBe(4);
    expect([...mask]).toEqual([1, 1, 1, 1]);
  });

  it('combines orbit-class and constellation filters with AND', () => {
    const filters = defaultFilters();
    filters.constellations.starlink = false;
    filters.orbitClasses.GEO = false;
    const mask = new Float32Array(catalog.length);
    expect(applyFilters(catalog, filters, mask)).toBe(1);
    expect([...mask]).toEqual([1, 0, 0, 0]);
  });
});

describe('countBy', () => {
  it('counts per class and constellation', () => {
    const counts = countBy(catalog);
    expect(counts.orbitClasses).toEqual({ LEO: 3, MEO: 0, GEO: 1, HEO: 0 });
    expect(counts.constellations.starlink).toBe(2);
  });
});

describe('searchCatalog', () => {
  it('ranks an exact NORAD id first', () => {
    expect(searchCatalog(catalog, '25544')[0]?.index).toBe(0);
  });

  it('ranks name prefixes above substrings and sorts ties by name', () => {
    const hits = searchCatalog(catalog, 'starlink');
    expect(hits.map((h) => catalog[h.index]!.name)).toEqual(['STARLINK-1008', 'STARLINK-2000']);
  });

  it('matches word starts inside names, case-insensitively', () => {
    expect(searchCatalog(catalog, 'zarya').map((h) => h.index)).toEqual([0]);
  });

  it('returns nothing for blank queries and respects the limit', () => {
    expect(searchCatalog(catalog, '   ')).toEqual([]);
    expect(searchCatalog(catalog, 'S', 2)).toHaveLength(2);
  });
});

describe('mergeDatasets', () => {
  it('keeps dataset order, de-duplicates and tags the source dataset', () => {
    const a = [entry('A', { norad_id: 1 }), entry('B', { norad_id: 2 })];
    const b = [entry('B again', { norad_id: 2 }), entry('C', { norad_id: 3 })];
    const merged = mergeDatasets(['active', 'debris'], new Map([['active', a], ['debris', b]]));
    expect(merged.map((s) => [s.name, s.dataset])).toEqual([
      ['A', 'active'],
      ['B', 'active'],
      ['C', 'debris'],
    ]);
  });
});
