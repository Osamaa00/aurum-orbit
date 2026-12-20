import type { OMMJsonObject } from 'satellite.js';
import type { LoadResult } from './propagationCore';
import type { WorkerRequest, WorkerResponse } from './protocol';

export interface PositionFrame {
  timeMs: number;
  positions: Float32Array;
  velocities: Float32Array;
  alive: Uint8Array;
  computeMs: number;
}

/** Minimal Worker surface, so tests can supply an in-process fake. */
export interface WorkerLike {
  postMessage(message: WorkerRequest): void;
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null;
  terminate(): void;
}

type Pending = { resolve: (value: WorkerResponse) => void; reject: (err: Error) => void };

/**
 * Main-thread facade over the propagation worker.
 *
 * Runs a self-pacing loop: as soon as one frame of positions arrives, the
 * next is requested for the clock's current time (no faster than
 * ``minIntervalMs``). The renderer extrapolates between frames with each
 * satellite's velocity, so motion stays smooth whatever the worker's speed.
 */
export class PropagationEngine {
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private running = false;
  private generation = 0;
  private frameListener: ((frame: PositionFrame) => void) | null = null;

  constructor(
    private readonly worker: WorkerLike,
    private readonly now: () => number,
    private readonly minIntervalMs = 50,
  ) {
    worker.onmessage = (event) => this.handle(event.data);
  }

  static create(now: () => number): PropagationEngine {
    const worker = new Worker(new URL('./propagation.worker.ts', import.meta.url), {
      type: 'module',
    });
    return new PropagationEngine(worker as unknown as WorkerLike, now);
  }

  onFrame(listener: (frame: PositionFrame) => void): void {
    this.frameListener = listener;
  }

  async load(records: OMMJsonObject[]): Promise<LoadResult> {
    this.generation++; // frames for the previous catalog are discarded
    const res = await this.request({ type: 'load', id: this.nextId++, records });
    if (res.type !== 'loaded') throw new Error('unexpected response to load');
    return { count: res.count, invalid: res.invalid };
  }

  async orbit(index: number, timeMs: number, periodMin: number, samples = 360): Promise<Float32Array> {
    const res = await this.request({
      type: 'orbit',
      id: this.nextId++,
      index,
      timeMs,
      samples,
      periodMin,
    });
    if (res.type !== 'orbit') throw new Error('unexpected response to orbit');
    return res.points;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    void this.loop();
  }

  stop(): void {
    this.running = false;
  }

  dispose(): void {
    this.stop();
    this.worker.terminate();
    for (const p of this.pending.values()) p.reject(new Error('engine disposed'));
    this.pending.clear();
  }

  private async loop(): Promise<void> {
    while (this.running) {
      const started = performance.now();
      const generation = this.generation;
      try {
        const res = await this.request({ type: 'propagate', id: this.nextId++, timeMs: this.now() });
        if (res.type === 'positions' && generation === this.generation) {
          this.frameListener?.(res);
        }
      } catch (err) {
        console.error('Propagation failed', err);
      }
      const wait = this.minIntervalMs - (performance.now() - started);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    }
  }

  private request(message: WorkerRequest): Promise<WorkerResponse> {
    return new Promise((resolve, reject) => {
      this.pending.set(message.id, { resolve, reject });
      this.worker.postMessage(message);
    });
  }

  private handle(message: WorkerResponse): void {
    const pending = this.pending.get(message.id);
    if (!pending) return;
    this.pending.delete(message.id);
    if (message.type === 'error') pending.reject(new Error(message.message));
    else pending.resolve(message);
  }
}
