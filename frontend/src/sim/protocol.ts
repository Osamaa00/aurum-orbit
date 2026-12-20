import type { OMMJsonObject } from 'satellite.js';

/** Messages from the main thread to the propagation worker. */
export type WorkerRequest =
  | { type: 'load'; id: number; records: OMMJsonObject[] }
  | { type: 'propagate'; id: number; timeMs: number }
  | { type: 'orbit'; id: number; index: number; timeMs: number; samples: number; periodMin: number };

/** Messages from the worker back to the main thread. */
export type WorkerResponse =
  | { type: 'loaded'; id: number; count: number; invalid: number[] }
  | {
      type: 'positions';
      id: number;
      timeMs: number;
      positions: Float32Array;
      velocities: Float32Array;
      alive: Uint8Array;
      computeMs: number;
    }
  | { type: 'orbit'; id: number; index: number; points: Float32Array }
  | { type: 'error'; id: number; message: string };
