"use client";

/**
 * The pictures the user sent with their latest message to the assistant (app/api/assistant/images):
 * when the assistant then has a garment drawn (drawGarment, components/hooks/useGarment.ts), the
 * pattern maker is given them too, to reproduce the sketch. A message without pictures forgets them.
 */
let latest: string[] = [];
export const setSketches = (urls: string[]) => {
  latest = urls;
};
export const currentSketches = () => latest;
