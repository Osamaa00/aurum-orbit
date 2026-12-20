import { defaultFilters, type Counts, type FilterState } from '../domain/filters';
import type { CatalogEntry, DatasetInfo } from '../domain/types';

export interface DatasetStatus {
  loading: boolean;
  fetchedAt?: string;
  stale?: boolean;
  count?: number;
  error?: string;
}

export interface AppState {
  phase: 'booting' | 'ready' | 'error';
  error: string | null;
  datasets: DatasetInfo[];
  enabledDatasets: readonly string[];
  datasetStatus: Readonly<Record<string, DatasetStatus>>;
  catalog: readonly CatalogEntry[];
  counts: Counts | null;
  filters: FilterState;
  visibleCount: number;
  selected: number | null;
  hovered: number | null;
  following: boolean;
  toast: string | null;
}

export function initialState(): AppState {
  return {
    phase: 'booting',
    error: null,
    datasets: [],
    enabledDatasets: [],
    datasetStatus: {},
    catalog: [],
    counts: null,
    filters: defaultFilters(),
    visibleCount: 0,
    selected: null,
    hovered: null,
    following: false,
    toast: null,
  };
}
