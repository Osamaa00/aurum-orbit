import type { DatasetInfo, SatellitesResponse } from '../domain/types';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Thin typed client for the Aurum Orbit API. */
export class ApiClient {
  constructor(
    private readonly baseUrl = '/api',
    private readonly fetchImpl: typeof fetch = (...args) => fetch(...args),
  ) {}

  datasets(signal?: AbortSignal): Promise<DatasetInfo[]> {
    return this.get<DatasetInfo[]>('/datasets', signal);
  }

  satellites(datasetId: string, signal?: AbortSignal): Promise<SatellitesResponse> {
    return this.get<SatellitesResponse>(`/datasets/${encodeURIComponent(datasetId)}/satellites`, signal);
  }

  private async get<T>(path: string, signal?: AbortSignal): Promise<T> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      let detail = response.statusText;
      try {
        const body = (await response.json()) as { detail?: unknown };
        if (typeof body.detail === 'string') detail = body.detail;
      } catch {
        /* keep status text */
      }
      throw new ApiError(detail || `HTTP ${response.status}`, response.status);
    }
    return (await response.json()) as T;
  }
}
