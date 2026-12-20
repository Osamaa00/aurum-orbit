/// <reference lib="webworker" />
import { PropagationCore } from './propagationCore';
import type { WorkerRequest, WorkerResponse } from './protocol';

const core = new PropagationCore();
const scope = self as unknown as DedicatedWorkerGlobalScope;

function reply(message: WorkerResponse, transfer: Transferable[] = []): void {
  scope.postMessage(message, transfer);
}

scope.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    switch (msg.type) {
      case 'load': {
        const result = core.load(msg.records);
        reply({ type: 'loaded', id: msg.id, ...result });
        break;
      }
      case 'propagate': {
        const n = core.size;
        const positions = new Float32Array(n * 3);
        const velocities = new Float32Array(n * 3);
        const alive = new Uint8Array(n);
        const started = performance.now();
        core.propagateAll(msg.timeMs, positions, velocities, alive);
        reply(
          {
            type: 'positions',
            id: msg.id,
            timeMs: msg.timeMs,
            positions,
            velocities,
            alive,
            computeMs: performance.now() - started,
          },
          [positions.buffer, velocities.buffer, alive.buffer],
        );
        break;
      }
      case 'orbit': {
        const points = core.orbitPath(msg.index, msg.timeMs, msg.samples, msg.periodMin);
        reply({ type: 'orbit', id: msg.id, index: msg.index, points }, [points.buffer]);
        break;
      }
    }
  } catch (err) {
    reply({ type: 'error', id: msg.id, message: err instanceof Error ? err.message : String(err) });
  }
};
