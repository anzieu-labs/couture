import type { GirthTargets } from "./fit";
import type { Measurements } from "./measure";

/**
 * Adult letter sizes, XXS to XXL, as a size chart gives the body they are cut for.
 *
 * The letter itself is EN 13402-3: it stands for the chest girth of a man, the bust girth of a
 * woman, each letter two size steps wide (men 70-78 / 78-86 … 118-129 cm, women 66-74 / 74-82 …
 * 119-131 cm). The standard ties nothing else to the letter, so the waist, the hips and the
 * stature are those of the matching numbered sizes in the usual European charts (DOB / Herren
 * Konfektion, normal height: women 168 cm, men 176-182 cm), at the middle of the letter's
 * interval. The build and the musculature are set by the size too, chosen so that at 30 the
 * girths are reached with little local change (at most about 0.9 of the ±1 range, fit.ts) and
 * none saturates: the build alone does not reach the large sizes (a woman's waist stops near
 * 84 cm), the girth local changes alone do not reach the small or large ones.
 */

export const LETTER_SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL"] as const;
export type LetterSize = (typeof LETTER_SIZES)[number];

export interface SizeBody {
  statureCm: number;
  /** Chest (men) or bust (women), waist and hips, cm. */
  bust: number;
  waist: number;
  hips: number;
  /** Morphology `weight` (build) and `muscle` the size starts from, for an adult of 30. */
  weight: number;
  muscle: number;
}

/** EN 13402-3 intervals of the chest (men) or bust (women) girth, cm: [from, to) per letter. */
const INTERVALS: Record<"men" | "women", [number, number][]> = {
  men: [[70, 78], [78, 86], [86, 94], [94, 102], [102, 110], [110, 118], [118, 129]],
  women: [[66, 74], [74, 82], [82, 90], [90, 98], [98, 107], [107, 119], [119, 131]],
};

const CHART: Record<"men" | "women", SizeBody[]> = {
  men: [
    { statureCm: 170, bust: 74, waist: 62, hips: 82, weight: 0.1, muscle: 0 },
    { statureCm: 174, bust: 82, waist: 70, hips: 88, weight: 0.2, muscle: 0 },
    { statureCm: 176, bust: 90, waist: 78, hips: 94, weight: 0.25, muscle: 0.1 },
    { statureCm: 178, bust: 98, waist: 86, hips: 101, weight: 0.4, muscle: 0.25 },
    { statureCm: 180, bust: 106, waist: 95, hips: 107, weight: 0.65, muscle: 0.25 },
    { statureCm: 182, bust: 114, waist: 104, hips: 113, weight: 0.85, muscle: 0.25 },
    { statureCm: 182, bust: 124, waist: 116, hips: 120, weight: 0.95, muscle: 0.25 },
  ],
  women: [
    { statureCm: 162, bust: 70, waist: 56, hips: 81, weight: 0, muscle: 0.25 },
    { statureCm: 164, bust: 78, waist: 62, hips: 88, weight: 0.1, muscle: 0.25 },
    { statureCm: 166, bust: 86, waist: 70, hips: 95, weight: 0.35, muscle: 0.1 },
    { statureCm: 168, bust: 94, waist: 78, hips: 101, weight: 0.6, muscle: 0.25 },
    { statureCm: 168, bust: 102, waist: 87, hips: 108, weight: 0.8, muscle: 0.25 },
    { statureCm: 168, bust: 113, waist: 98, hips: 119, weight: 0.85, muscle: 0 },
    { statureCm: 168, bust: 125, waist: 110, hips: 131, weight: 0.95, muscle: 0 },
  ],
};

const side = (gender: number) => (gender >= 0.5 ? "women" : "men");

/** The body a letter size is cut for, for a man (gender 0) or a woman (1). */
export const sizeBody = (gender: number, size: LetterSize): SizeBody => CHART[side(gender)][LETTER_SIZES.indexOf(size)];

/** The girths a size pins on the body (MeasurementsCard, fit.ts). */
export const sizeTargets = (b: SizeBody): GirthTargets => ({ bust: b.bust, waist: b.waist, hips: b.hips });

/** EN 13402-3 interval of a size's chest or bust girth, cm. */
export const sizeInterval = (gender: number, size: LetterSize): [number, number] => INTERVALS[side(gender)][LETTER_SIZES.indexOf(size)];

/** Letter size of a body by its chest (men) or bust (women) girth, EN 13402-3; null outside XXS-XXL. */
export function letterSizeOf(gender: number, m: Pick<Measurements, "bust">): LetterSize | null {
  const i = INTERVALS[side(gender)].findIndex(([lo, hi]) => m.bust >= lo && m.bust < hi);
  return i < 0 ? null : LETTER_SIZES[i];
}
