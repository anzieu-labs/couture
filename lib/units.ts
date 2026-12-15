import { currentLanguage, LOCALE, messages, tr } from "./i18n";

/**
 * The unit lengths are shown in. Everything is worked out and kept in centimetres (patterns,
 * measurements, the simulation, the geometry of the exports); only what is written, on screen and
 * on an exported pattern, and what is typed into a measurement, follows the unit chosen in the
 * settings (components/hooks/useSettings.ts).
 */
export type Units = "cm" | "in";

export const UNITS: readonly Units[] = ["cm", "in"];
export const isUnits = (v: unknown): v is Units => v === "cm" || v === "in";

const CM_PER_INCH = 2.54;

const SYMBOLS = messages<Record<Units, string>>({ fr: { cm: "cm", in: "po" }, en: { cm: "cm", in: "in" }, es: { cm: "cm", in: "pulg" }, de: { cm: "cm", in: "Zoll" } });
const NAMES = messages<Record<Units, string>>({ fr: { cm: "Centimètres", in: "Pouces" }, en: { cm: "Centimetres", in: "Inches" }, es: { cm: "Centímetros", in: "Pulgadas" }, de: { cm: "Zentimeter", in: "Zoll" } });
/** Symbols as written in the language of the page: « po » for the inch in French. */
export const UNIT_SYMBOL: Record<Units, string> = {
  get cm() {
    return tr(SYMBOLS).cm;
  },
  get in() {
    return tr(SYMBOLS).in;
  },
};
export const UNIT_NAME: Record<Units, string> = {
  get cm() {
    return tr(NAMES).cm;
  },
  get in() {
    return tr(NAMES).in;
  },
};

/** A length in cm, as a number of the unit. */
export const fromCm = (cm: number, units: Units) => (units === "in" ? cm / CM_PER_INCH : cm);
/** A number of the unit, in cm. */
export const toCm = (v: number, units: Units) => (units === "in" ? v * CM_PER_INCH : v);

/** Decimals a length is written with: an inch being 2.54 cm, it takes one more than the cm did (two at most). */
export const unitDigits = (digits: number, units: Units) => (units === "in" ? Math.min(2, digits + 1) : digits);

const number = (v: number, digits: number) => v.toLocaleString(LOCALE[currentLanguage()], { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** A length in cm as a number of the unit, without its symbol: `digits` are the decimals it would have in cm. */
export const lengthNumber = (cm: number, units: Units, digits = 1) => number(fromCm(cm, units), unitDigits(digits, units));

/** A length in cm, written in the unit: "92,5 cm", "36,42 po". */
export const formatLength = (cm: number, units: Units, digits = 1) => `${lengthNumber(cm, units, digits)} ${UNIT_SYMBOL[units]}`;

/** A length in cm as a note printed on a pattern, without the decimals it does not need: "1 cm", "0,39 po". */
export const noteLength = (cm: number, units: Units, digits = 1) =>
  `${fromCm(cm, units).toLocaleString(LOCALE[currentLanguage()], { maximumFractionDigits: unitDigits(digits, units) })} ${UNIT_SYMBOL[units]}`;

/** Side of the square printed on a pattern to check the scale of the print (cm): a round length of the unit, to hold a ruler against. */
export const TEST_SQUARE: Record<Units, number> = { cm: 10, in: 4 * CM_PER_INCH };

/** A length of fabric in cm, as it is bought: by the metre, or in inches (no yards: asked on 2026-12-08). */
export const formatFabricLength = (cm: number, units: Units) => (units === "in" ? formatLength(cm, units, 0) : `${number(cm / 100, 2)} m`);
