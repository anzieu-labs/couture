/// <reference lib="webworker" />
import { digitize, type DigitizeOptions, type Plan } from "./digitize";

/** Digitizing off the main thread (a 100 mm design is 500 × 500 pixels to sort and fill). */

export interface DigitizeRequest {
  id: number;
  rgba: Uint8ClampedArray<ArrayBuffer>;
  options: DigitizeOptions;
}

export interface DigitizeResponse {
  id: number;
  plan: Plan | null;
  error?: string;
}

const ctx = self as unknown as DedicatedWorkerGlobalScope;
let pending: DigitizeRequest | null = null;

ctx.onmessage = (e: MessageEvent<DigitizeRequest>) => {
  // Bursts (a slider dragged): only the latest request runs.
  const idle = pending === null;
  pending = e.data;
  if (idle) setTimeout(run, 0);
};

function run() {
  const req = pending!;
  pending = null;
  let res: DigitizeResponse;
  try {
    res = { id: req.id, plan: digitize(req.rgba, req.options) };
  } catch (err) {
    res = { id: req.id, plan: null, error: err instanceof Error ? err.message : String(err) };
  }
  ctx.postMessage(res);
}
