/// <reference lib="webworker" />
import { buildDog, type DogBody } from "./body";
import type { DogMeasures } from "./sizes";

/**
 * Builds a dog (lib/avatar/dog/body.ts, about a second) off the main thread. Requests that come
 * in a burst (the size slider stepped) are coalesced: only the latest one is built and answered.
 */

export interface DogRequest {
  id: number;
  measures: DogMeasures;
}

export type DogResponse = { id: number; dog: DogBody } | { id: number; error: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let pending: DogRequest | null = null;

ctx.onmessage = (e: MessageEvent<DogRequest>) => {
  const idle = pending === null;
  pending = e.data;
  if (idle) setTimeout(build, 0);
};

// Messages that come during a build wait until it ends, then only the last one is built.
function build() {
  const req = pending!;
  pending = null;
  try {
    const dog = buildDog(req.measures);
    ctx.postMessage({ id: req.id, dog } satisfies DogResponse, [dog.positions.buffer, dog.normals.buffer, dog.indices.buffer]);
  } catch (e) {
    ctx.postMessage({ id: req.id, error: e instanceof Error ? e.message : String(e) } satisfies DogResponse);
  }
}
