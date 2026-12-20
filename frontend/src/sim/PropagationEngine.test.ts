import { describe, expect, it } from 'vitest';
import { ommSample } from '../test/factories';
import { PropagationEngine, type PositionFrame, type WorkerLike } from './PropagationEngine';
import { PropagationCore } from './propagationCore';
import type { WorkerRequest, WorkerResponse } from './protocol';

/** Runs the real core in-process, answering asynchronously like a worker. */
class InProcessWorker implements WorkerLike {
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null;
  private readonly core = new PropagationCore();
  terminated = false;

  postMessage(msg: WorkerRequest): void {
    queueMicrotask(() => {
      let res: WorkerResponse;
      if (msg.type === 'load') res = { type: 'loaded', id: msg.id, ...this.core.load(msg.records) };
      else if (msg.type === 'orbit')
        res = { type: 'orbit', id: msg.id, index: msg.index, points: this.core.orbitPath(msg.index, msg.timeMs, msg.samples, msg.periodMin) };
      else {
        const n = this.core.size;
        const positions = new Float32Array(n * 3);
        const velocities = new Float32Array(n * 3);
        const alive = new Uint8Array(n);
        this.core.propagateAll(msg.timeMs, positions, velocities, alive);
        res = { type: 'positions', id: msg.id, timeMs: msg.timeMs, positions, velocities, alive, computeMs: 0 };
      }
      this.onmessage?.({ data: res } as MessageEvent<WorkerResponse>);
    });
  }

  terminate(): void {
    this.terminated = true;
  }
}

const epochMs = Date.parse(`${ommSample[0]!.EPOCH}Z`);

describe('PropagationEngine', () => {
  it('loads a catalog and streams position frames for the clock time', async () => {
    const worker = new InProcessWorker();
    const engine = new PropagationEngine(worker, () => epochMs, 0);
    expect(await engine.load(ommSample)).toEqual({ count: ommSample.length, invalid: [] });

    const frame = await new Promise<PositionFrame>((resolve) => {
      engine.onFrame(resolve);
      engine.start();
    });
    engine.stop();
    expect(frame.timeMs).toBe(epochMs);
    expect(frame.positions).toHaveLength(ommSample.length * 3);
    expect([...frame.alive].every((a) => a === 1)).toBe(true);
  });

  it('returns orbit samples', async () => {
    const engine = new PropagationEngine(new InProcessWorker(), () => epochMs, 0);
    await engine.load(ommSample);
    expect(await engine.orbit(0, epochMs, 95, 10)).toHaveLength(30);
  });

  it('rejects pending requests on dispose', async () => {
    const worker = new InProcessWorker();
    worker.postMessage = () => {}; // never answers
    const engine = new PropagationEngine(worker, () => 0, 0);
    const pending = engine.load([]);
    engine.dispose();
    await expect(pending).rejects.toThrow('engine disposed');
    expect(worker.terminated).toBe(true);
  });
});
