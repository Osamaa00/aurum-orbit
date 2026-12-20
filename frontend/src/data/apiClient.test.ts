import { describe, expect, it, vi } from 'vitest';
import { ApiClient, ApiError } from './apiClient';

describe('ApiClient', () => {
  it('requests the encoded dataset URL', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ count: 0, satellites: [] })));
    await new ApiClient('/api', fetchImpl as unknown as typeof fetch).satellites('a b');
    expect(fetchImpl).toHaveBeenCalledWith('/api/datasets/a%20b/satellites', expect.anything());
  });

  it('surfaces the API error detail', async () => {
    const fetchImpl = async () => new Response(JSON.stringify({ detail: 'Orbital data is unavailable' }), { status: 503 });
    const client = new ApiClient('/api', fetchImpl as unknown as typeof fetch);
    await expect(client.datasets()).rejects.toEqual(expect.objectContaining({ status: 503, message: 'Orbital data is unavailable' }));
    await expect(client.datasets()).rejects.toBeInstanceOf(ApiError);
  });
});
