import { localized, messages, tr } from "../i18n";
import { yearsToAnnyAge, type LocalChanges, type Phenotype } from "./anny";
import type { Gait } from "./motion";
import { addLocal, canBePregnant, growthLocal, pregnancyCup, pregnancyLocal } from "./growth";

/** Morphology as edited in the UI (human units where it makes sense). */
export interface Morphology {
  gender: number; // 0 = homme, 1 = femme (the UI offers either, no blend)
  /** From birth (0) on; a child's age in months is a fraction of a year (growth.ts). */
  ageYears: number;
  statureCm: number;
  weight: number;
  muscle: number;
  /** Anny "proportions" parameter: not offered in the UI, kept at the neutral 0.5. */
  proportions: number;
  cupsize: number;
  firmness: number;
  /** Months of pregnancy, 0 to 9 (a woman of 16 or more, growth.ts); missing: none. */
  pregnancy?: number;
  /** The local changes ("ajustements de couture") the user set: the age's and the pregnancy's are added to them (bodyLocal). */
  local: LocalChanges;
}

export const MALE: Morphology = {
  gender: 0, ageYears: 30, statureCm: 178, weight: 0.5, muscle: 0.5,
  proportions: 0.5, cupsize: 0.5, firmness: 0.5, local: {},
};
export const FEMALE: Morphology = { ...MALE, gender: 1, statureCm: 166 };

/** Phenotype without `height`, which is solved from the stature. */
export function toPhenotype(m: Morphology): Phenotype {
  const months = pregnancyMonths(m);
  return {
    gender: m.gender,
    age: yearsToAnnyAge(m.ageYears),
    muscle: m.muscle,
    weight: m.weight,
    height: 0.5,
    proportions: m.proportions,
    cupsize: Math.min(1, m.cupsize + pregnancyCup(months)),
    firmness: m.firmness,
  };
}

/** Months of pregnancy of a morphology: none for a man or a girl under 16. */
export const pregnancyMonths = (m: Morphology) => (canBePregnant(m.gender, m.ageYears) ? m.pregnancy ?? 0 : 0);

/**
 * The local changes the body is built with: the user's (`local`, the morphology's own unless
 * told otherwise), plus what brings a child to the size charts and the belly of a pregnancy
 * (growth.ts). Every place that builds the body passes them to AnnyModel.compute / solveHeight.
 */
export function bodyLocal(m: Morphology, local: LocalChanges = m.local): LocalChanges {
  return addLocal(local, growthLocal(m.gender, m.ageYears), pregnancyLocal(pregnancyMonths(m)));
}

/**
 * What the morphology changes in the walk beyond its legs' length (motion.ts Gait; the legs
 * themselves scale the steps and the cadence there). From gait studies: late in a pregnancy the
 * steps are some 12 % shorter, 4 cm wider and a little slower; from 65 the steps shorten and
 * widen too; a toddler walks on a wide base with short steps, until about 4.
 */
export function gaitOf(m: Morphology): Gait {
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const belly = clamp((pregnancyMonths(m) - 3) / 6), old = clamp((m.ageYears - 65) / 15), toddler = clamp((4 - m.ageYears) / 3);
  return {
    stride: (1 - 0.12 * belly) * (1 - 0.12 * old) * (1 - 0.15 * toddler),
    width: 0.02 * belly + 0.01 * old + 0.02 * toddler,
    cadence: (1 - 0.04 * belly) * (1 - 0.05 * old),
  };
}

export interface SliderDef {
  key: Exclude<keyof Morphology, "local" | "pregnancy">;
  label: string;
  min: number;
  max: number;
  step: number;
  /** Labels for the low end, the middle and the high end. */
  ends?: [string, string, string];
  format?: (v: number) => string;
}

const pct = (v: number) => `${Math.round(v * 100)} %`;

export const MORPHOLOGY_SLIDERS: SliderDef[] = [
  // A child's stature is offered around the median of its age (growth.ts statureRange): these are the bounds of all.
  { key: "statureCm", label: "Stature", min: 45, max: 200, step: 1, format: (v) => `${v} cm` },
  // Offered by steps (AGE_STOPS): months for a baby, years after.
  { key: "ageYears", label: "Âge", min: 0, max: 80, step: 1, format: (v) => formatAge(v) },
  { key: "weight", label: "Corpulence", min: 0, max: 1, step: 0.01, ends: ["Mince", "Moyenne", "Forte"] },
  { key: "muscle", label: "Musculature", min: 0, max: 1, step: 0.01, ends: ["Faible", "Moyenne", "Athlétique"] },
  { key: "cupsize", label: "Poitrine", min: 0, max: 1, step: 0.01, format: pct },
  { key: "firmness", label: "Fermeté", min: 0, max: 1, step: 0.01, format: pct },
];

/** The ages the age slider stops at (years): every month the first year, then by quarters, half years, years. */
export const AGE_STOPS: number[] = [
  ...Array.from({ length: 12 }, (_, i) => i / 12),
  1, 1.25, 1.5, 1.75, 2, 2.5, 3,
  ...Array.from({ length: 78 }, (_, i) => i + 4).filter((a) => a <= 80),
];
/** Index of the stop nearest an age. */
export const ageStop = (ageYears: number) =>
  AGE_STOPS.reduce((best, a, i) => (Math.abs(a - ageYears) < Math.abs(AGE_STOPS[best] - ageYears) ? i : best), 0);

const AGE_WORDS = messages({
  fr: { birth: "Naissance", months: (n: number) => `${n} mois`, years: (n: number) => (n < 2 ? `${n} an` : `${n} ans`) },
  en: { birth: "Newborn", months: (n: number) => `${n} month${n > 1 ? "s" : ""}`, years: (n: number) => `${n} year${n !== 1 ? "s" : ""}` },
  es: { birth: "Recién nacido", months: (n: number) => `${n} mes${n > 1 ? "es" : ""}`, years: (n: number) => `${n} año${n !== 1 ? "s" : ""}` },
  de: { birth: "Neugeboren", months: (n: number) => `${n} Monat${n > 1 ? "e" : ""}`, years: (n: number) => `${n} Jahr${n !== 1 ? "e" : ""}` },
});

/** An age as a sewer reads it on a size label: months until 2 years, then years. */
export function formatAge(ageYears: number): string {
  const w = tr(AGE_WORDS);
  const months = Math.round(ageYears * 12);
  if (months === 0) return w.birth;
  if (months < 24 || months % 12) return w.months(months);
  return w.years(months / 12);
}

/** Anny local changes exported by tools/mannequin/export.py, with French labels. */
export const LOCAL_CHANGE_LABELS: Record<string, string> = {
  "measure-shoulder-dist-incr": "Carrure",
  "measure-frontchest-dist-incr": "Largeur devant",
  "torso-vshape-incr": "Buste en V",
  "measure-bust-circ-incr": "Tour de poitrine",
  "measure-underbust-circ-incr": "Tour sous-poitrine",
  "measure-waist-circ-incr": "Tour de taille",
  "measure-hips-circ-incr": "Tour de hanches",
  "buttocks-volume-incr": "Fessiers",
  "stomach-pregnant-incr": "Ventre",
  "measure-napetowaist-dist-incr": "Longueur nuque-taille",
  "measure-waisttohip-dist-incr": "Hauteur taille-hanches",
  "measure-neck-circ-incr": "Tour de cou",
  "measure-upperarm-circ-incr": "Tour de bras",
  "measure-upperarm-length-incr": "Longueur de bras",
  "measure-lowerarm-length-incr": "Longueur d'avant-bras",
  "measure-thigh-circ-incr": "Tour de cuisse",
  "measure-upperleg-height-incr": "Hauteur de cuisse",
  "measure-lowerleg-height-incr": "Hauteur de jambe",
};

// In the language of the page (lib/i18n): the labels above are the French ones.
const SLIDER_TEXT: Record<string, { en: [string, ...string[]]; es: [string, ...string[]]; de: [string, ...string[]] }> = {
  statureCm: { en: ["Height"], es: ["Estatura"], de: ["Körpergröße"] },
  ageYears: { en: ["Age"], es: ["Edad"], de: ["Alter"] },
  weight: { en: ["Build", "Slim", "Average", "Heavy"], es: ["Complexión", "Delgada", "Media", "Fuerte"], de: ["Statur", "Schlank", "Mittel", "Kräftig"] },
  muscle: { en: ["Muscle", "Low", "Average", "Athletic"], es: ["Musculatura", "Baja", "Media", "Atlética"], de: ["Muskeln", "Wenig", "Mittel", "Athletisch"] },
  cupsize: { en: ["Bust"], es: ["Pecho"], de: ["Brust"] },
  firmness: { en: ["Firmness"], es: ["Firmeza"], de: ["Festigkeit"] },
};
for (const s of MORPHOLOGY_SLIDERS) {
  const text = SLIDER_TEXT[s.key];
  const of = (t: [string, ...string[]]) => ({ label: t[0], ...(s.ends && { ends: [t[1], t[2], t[3]] as [string, string, string] }) });
  localized(s, { en: of(text.en), es: of(text.es), de: of(text.de) });
}

const LOCAL_TEXT: Record<string, { en: string; es: string; de: string }> = {
  "measure-shoulder-dist-incr": { en: "Shoulder width", es: "Ancho de hombros", de: "Schulterbreite" },
  "measure-frontchest-dist-incr": { en: "Front chest width", es: "Ancho de pecho delantero", de: "Vordere Brustbreite" },
  "torso-vshape-incr": { en: "V-shaped torso", es: "Torso en V", de: "V-förmiger Oberkörper" },
  "measure-bust-circ-incr": { en: "Bust", es: "Contorno de pecho", de: "Brust" },
  "measure-underbust-circ-incr": { en: "Underbust", es: "Contorno bajo el pecho", de: "Unterbrust" },
  "measure-waist-circ-incr": { en: "Waist", es: "Contorno de cintura", de: "Taille" },
  "measure-hips-circ-incr": { en: "Hips", es: "Contorno de cadera", de: "Hüfte" },
  "buttocks-volume-incr": { en: "Buttocks", es: "Glúteos", de: "Gesäß" },
  "stomach-pregnant-incr": { en: "Belly", es: "Vientre", de: "Bauch" },
  "measure-napetowaist-dist-incr": { en: "Nape to waist", es: "Largo nuca-cintura", de: "Rückenlänge" },
  "measure-waisttohip-dist-incr": { en: "Waist to hip height", es: "Alto cintura-cadera", de: "Hüfttiefe" },
  "measure-neck-circ-incr": { en: "Neck", es: "Contorno de cuello", de: "Hals" },
  "measure-upperarm-circ-incr": { en: "Upper arm", es: "Contorno de brazo", de: "Oberarm" },
  "measure-upperarm-length-incr": { en: "Upper arm length", es: "Largo de brazo", de: "Oberarmlänge" },
  "measure-lowerarm-length-incr": { en: "Forearm length", es: "Largo de antebrazo", de: "Unterarmlänge" },
  "measure-thigh-circ-incr": { en: "Thigh", es: "Contorno de muslo", de: "Oberschenkel" },
  "measure-upperleg-height-incr": { en: "Thigh height", es: "Alto de muslo", de: "Oberschenkelhöhe" },
  "measure-lowerleg-height-incr": { en: "Lower leg height", es: "Alto de pierna", de: "Unterschenkelhöhe" },
};
localized(LOCAL_CHANGE_LABELS, {
  en: Object.fromEntries(Object.entries(LOCAL_TEXT).map(([k, v]) => [k, v.en])),
  es: Object.fromEntries(Object.entries(LOCAL_TEXT).map(([k, v]) => [k, v.es])),
  de: Object.fromEntries(Object.entries(LOCAL_TEXT).map(([k, v]) => [k, v.de])),
});
