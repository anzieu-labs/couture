import type { LocalChanges } from "./anny";
import { GROWTH_CALIBRATION, GROWTH_CALIBRATION_PREGNANCY } from "./growthCalibration";

/**
 * Children, from birth to 18, and pregnancy: what a body of that age (or month) measures, as
 * the standard tables give it, and what the mannequin needs to measure it.
 *
 * - Statures: WHO child growth standards (0–5 y) and growth reference (5–19 y), median and
 *   standard deviation by age, reaching at 18 the adult defaults of morphology.ts (178 / 166 cm,
 *   European adults rather than the WHO's world median).
 * - Girths by stature: the children's body measurement charts sewing patterns are sized on
 *   (Ottobre design, 92–170 cm, girls and boys apart from 128 cm); below 92 cm, where those
 *   charts allow for the nappy, the chest, waist and hips of the baby itself (infant
 *   anthropometry: about 34 cm of chest at birth, 46 at one year).
 * - Anny's children (fitted on the WHO statures only) are rounder than those charts from the age
 *   of three — a boy of 8 at average build measured 73 cm of chest for 64 — and slimmer as babies:
 *   growthLocal brings the bust, waist and hips of an average build of each age to the chart,
 *   with the same local changes the pinned girths use (fit.ts). Its numbers are computed by
 *   tools/mannequin/growth.ts, to run again after each export of the mannequin.
 */

export type Sex = "boy" | "girl";
const sexOf = (gender: number): Sex => (gender >= 0.5 ? "girl" : "boy");

/** Age at which a body is an adult one: no growth table, the morphology's own sliders. */
export const ADULT_AGE = 18;

/** Ages of the stature table (years). */
const AGES = [0, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
/** Median stature (cm) at those ages: WHO, length lying down until 2. */
const STATURE: Record<Sex, number[]> = {
  boy: [49.9, 61.4, 67.6, 72.0, 75.7, 82.3, 87.1, 96.1, 103.3, 110.0, 116.0, 121.7, 127.3, 132.6, 137.8, 143.1, 149.1, 156.0, 163.2, 169.0, 173.5, 176.3, 178],
  girl: [49.1, 59.8, 65.7, 70.1, 74.0, 80.7, 85.7, 95.1, 102.7, 109.4, 115.1, 120.8, 126.6, 132.5, 138.6, 144.0, 151.2, 156.4, 159.8, 161.7, 163.5, 164.8, 166],
};
/** Standard deviation of the stature (cm) at those ages. */
const STATURE_SD: Record<Sex, number[]> = {
  boy: [1.9, 2.1, 2.2, 2.3, 2.5, 2.8, 3.1, 3.7, 4.2, 4.6, 4.9, 5.2, 5.6, 5.9, 6.2, 6.6, 7.1, 7.5, 7.6, 7.3, 7.1, 7.0, 7.0],
  girl: [1.9, 2.1, 2.3, 2.4, 2.6, 2.9, 3.2, 3.8, 4.3, 4.7, 5.0, 5.4, 5.7, 6.1, 6.5, 6.9, 7.0, 6.8, 6.5, 6.3, 6.2, 6.1, 6.0],
};

/** Statures of the girth charts (cm). */
const CHART_STATURE = [50, 56, 62, 68, 74, 80, 86, 92, 98, 104, 110, 116, 122, 128, 134, 140, 146, 152, 158, 164, 170];
const SHARED = {
  bust: [34, 37, 40, 43, 45.5, 47.5, 49.5, 52, 56, 58, 60, 62, 64],
  waist: [33, 36, 39, 42, 44, 46, 48, 50, 52, 54, 56, 57, 58],
  hips: [34, 37, 40, 43, 46, 49, 52, 56, 60, 62, 64, 66, 68],
};
/** Body measurements by stature (cm): bust (chest), waist, hips. */
const CHART: Record<Sex, Record<"bust" | "waist" | "hips", number[]>> = {
  girl: {
    bust: [...SHARED.bust, 66, 68, 71, 73, 76, 79, 82, 85],
    waist: [...SHARED.waist, 59, 61, 63, 64, 66, 68, 70, 72],
    hips: [...SHARED.hips, 70, 72, 75, 79, 82, 85, 88, 91],
  },
  boy: {
    bust: [...SHARED.bust, 66, 68, 71, 75, 78, 81, 84, 87],
    waist: [...SHARED.waist, 59, 61, 63, 66, 68, 70, 72, 74],
    hips: [...SHARED.hips, 70, 72, 75, 78, 81, 84, 87, 90],
  },
};

export function piecewise(x: number, xs: readonly number[], ys: readonly number[]): number {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++)
    if (x <= xs[i]) return ys[i - 1] + ((x - xs[i - 1]) / (xs[i] - xs[i - 1])) * (ys[i] - ys[i - 1]);
  return ys[ys.length - 1];
}

/** Median stature (cm) of a child of that age and sex; the adult default from 18. */
export const medianStature = (gender: number, ageYears: number) => piecewise(ageYears, AGES, STATURE[sexOf(gender)]);
/** Standard deviation of the stature (cm) at that age. */
export const statureSd = (gender: number, ageYears: number) => piecewise(ageYears, AGES, STATURE_SD[sexOf(gender)]);

/** Range of the stature slider at an age (cm): ±2.5 SD around the median for a child, the adult range from 18. */
export function statureRange(gender: number, ageYears: number): [number, number] {
  if (ageYears >= ADULT_AGE) return [150, 200];
  const m = medianStature(gender, ageYears), sd = statureSd(gender, ageYears);
  // Up to 16 the range stays under the adult one; it joins it at 18.
  return [Math.max(40, Math.round(m - 2.5 * sd)), Math.round(m + 2.5 * sd)];
}

/**
 * The stature a body keeps when its age or sex changes: the same place among its age group
 * (its z-score), so a tall child stays tall. Adults keep theirs, unless they become a child.
 */
export function followStature(from: { gender: number; ageYears: number; statureCm: number }, to: { gender: number; ageYears: number }): number {
  if (from.ageYears >= ADULT_AGE && to.ageYears >= ADULT_AGE && from.gender === to.gender) return from.statureCm;
  const z = (from.statureCm - medianStature(from.gender, from.ageYears)) / statureSd(from.gender, from.ageYears);
  const cm = medianStature(to.gender, to.ageYears) + Math.max(-2.5, Math.min(2.5, z)) * statureSd(to.gender, to.ageYears);
  const [lo, hi] = statureRange(to.gender, to.ageYears);
  return Math.round(Math.max(lo, Math.min(hi, cm)));
}

/** Chest, waist and hips (cm) of a child of that stature, as the size charts give them. */
export function chartGirths(gender: number, statureCm: number) {
  const c = CHART[sexOf(gender)];
  return {
    bust: piecewise(statureCm, CHART_STATURE, c.bust),
    waist: piecewise(statureCm, CHART_STATURE, c.waist),
    hips: piecewise(statureCm, CHART_STATURE, c.hips),
  };
}

/** European clothing size of a child (EN 13402: the stature, by steps of 6 cm), or null for an adult. */
export function childSize(ageYears: number, statureCm: number): number | null {
  if (ageYears >= ADULT_AGE) return null;
  return Math.max(50, Math.round((statureCm - 50) / 6) * 6 + 50);
}

/** Age from which the size charts give way to the adult body, reached at 18. */
const FADE_FROM = 14;

/** The local changes growthCalibration.ts gives the bust, waist and hips at an age, faded out towards 18. */
export function growthLocal(gender: number, ageYears: number): LocalChanges {
  if (ageYears >= ADULT_AGE) return {};
  const cal = GROWTH_CALIBRATION[sexOf(gender)];
  const ages = cal.map((r) => r[0]);
  // The charts stop at 170 cm, a slim teenager: from 14 the body joins the adult's average build instead.
  const fade = ageYears <= FADE_FROM ? 1 : (ADULT_AGE - ageYears) / (ADULT_AGE - FADE_FROM);
  const at = (k: number) => fade * piecewise(ageYears, ages, cal.map((r) => r[k]));
  return { "measure-bust-circ-incr": at(1), "measure-waist-circ-incr": at(2), "measure-hips-circ-incr": at(3) };
}

/* ---------------------------------------------------------------------------------------------
 * Pregnancy, by month (0 to 9). The belly grows little before the fourth month, then about
 * 1 cm a week (the fundal height); its girth at the navel gains some 28 cm at term, the
 * bust 5 to 8 cm (a cup or two), the natural waist disappears. The belly is Anny's
 * "stomach-pregnant" local change (the "Ventre" adjustment), calibrated on its tape
 * (localMeasures.ts) by tools/mannequin/growth.ts.
 * ------------------------------------------------------------------------------------------- */

/** Girth gained around the belly (cm), by month of pregnancy (0 to 9). */
export const PREGNANCY_BELLY_CM = [0, 0, 1, 2, 5, 9, 14, 19, 24, 28];

/** Months of pregnancy offered (a woman of 16 or more). */
export const PREGNANCY_MONTHS = 9;
export const canBePregnant = (gender: number, ageYears: number) => gender >= 0.5 && ageYears >= 16;

/** The local change of the belly at a month of pregnancy (growthCalibration.ts: its value per cm gained). */
export function pregnancyLocal(months: number): LocalChanges {
  if (!(months > 0)) return {};
  const cm = piecewise(months, PREGNANCY_BELLY_CM.map((_, i) => i), PREGNANCY_BELLY_CM);
  const { cm: steps, value } = GROWTH_CALIBRATION_PREGNANCY;
  return { "stomach-pregnant-incr": piecewise(cm, steps, value) };
}

/** What a pregnancy adds to the bust slider (Anny cupsize, 0–1) at that month: about a cup and a half at term. */
export const pregnancyCup = (months: number) => (months > 3 ? Math.min(0.3, ((months - 3) / 6) * 0.3) : 0);

/** Sum of local changes (the user's own, the age's, the pregnancy's): Anny adds the blendshapes of each side of 0. */
export function addLocal(...all: LocalChanges[]): LocalChanges {
  const out: LocalChanges = {};
  for (const lc of all) for (const [k, v] of Object.entries(lc)) if (v) out[k] = (out[k] ?? 0) + v;
  return out;
}
