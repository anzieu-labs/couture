import { localized } from "../i18n";
import { yearsToAnnyAge, type LocalChanges, type Phenotype } from "./anny";

/** Morphology as edited in the UI (human units where it makes sense). */
export interface Morphology {
  gender: number; // 0 = homme, 1 = femme (the UI offers either, no blend)
  ageYears: number;
  statureCm: number;
  weight: number;
  muscle: number;
  /** Anny "proportions" parameter: not offered in the UI, kept at the neutral 0.5. */
  proportions: number;
  cupsize: number;
  firmness: number;
  local: LocalChanges;
}

export const MALE: Morphology = {
  gender: 0, ageYears: 30, statureCm: 178, weight: 0.5, muscle: 0.5,
  proportions: 0.5, cupsize: 0.5, firmness: 0.5, local: {},
};
export const FEMALE: Morphology = { ...MALE, gender: 1, statureCm: 166 };

/** Phenotype without `height`, which is solved from the stature. */
export function toPhenotype(m: Morphology): Phenotype {
  return {
    gender: m.gender,
    age: yearsToAnnyAge(m.ageYears),
    muscle: m.muscle,
    weight: m.weight,
    height: 0.5,
    proportions: m.proportions,
    cupsize: m.cupsize,
    firmness: m.firmness,
  };
}

export interface SliderDef {
  key: Exclude<keyof Morphology, "local">;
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
  { key: "statureCm", label: "Stature", min: 150, max: 200, step: 1, format: (v) => `${v} cm` },
  { key: "ageYears", label: "Âge", min: 18, max: 80, step: 1, format: (v) => `${v} ans` },
  { key: "weight", label: "Corpulence", min: 0, max: 1, step: 0.01, ends: ["Mince", "Moyenne", "Forte"] },
  { key: "muscle", label: "Musculature", min: 0, max: 1, step: 0.01, ends: ["Faible", "Moyenne", "Athlétique"] },
  { key: "cupsize", label: "Poitrine", min: 0, max: 1, step: 0.01, format: pct },
  { key: "firmness", label: "Fermeté", min: 0, max: 1, step: 0.01, format: pct },
];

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
const years = MORPHOLOGY_SLIDERS.find((s) => s.key === "ageYears")!;
localized(years, { en: { format: (v: number) => `${v} years` }, es: { format: (v: number) => `${v} años` }, de: { format: (v: number) => `${v} Jahre` } });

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
