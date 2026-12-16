import type { StreamedPiece } from "@/app/api/pattern/route";

/**
 * The pieces of a pattern being drawn by the model (app/api/pattern/route.ts streams them as they
 * come), for the assistant to show them arriving while it waits; null when nothing is being drawn.
 * A store of the page, outside React: set where the answer is read (hooks/useGarment.ts), read
 * where it is shown (AssistantPanel.tsx DrawingPreview).
 */
export interface DrawingProgress {
  pieces: StreamedPiece[];
  /** The answer it is (0: the first; 1: asked again, the first could not be sewn). */
  attempt: number;
}

let current: DrawingProgress | null = null;
const listeners = new Set<() => void>();

export const drawingProgress = () => current;

export function setDrawingProgress(next: DrawingProgress | null) {
  current = next;
  for (const l of listeners) l();
}

export function subscribeDrawingProgress(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
