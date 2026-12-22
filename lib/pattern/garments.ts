import { localized } from "../i18n";
import { termIn } from "../i18n/terms";
import { BAG, DEFAULT_BAG, draftBag, type BagParams } from "./bag";
import { DEFAULT_TOTE, draftTote, TOTE, type ToteParams } from "./tote";
import { BANDANA, DEFAULT_BANDANA, DEFAULT_DOG_COAT, DEFAULT_DOG_SWEATER, DOG_COAT, DOG_SWEATER, draftBandana, draftDogCoat, draftDogSweater, type BandanaParams, type DogGarmentParams } from "./dog";
import { CUSHION, DEFAULT_CUSHION, draftCushion, type CushionParams } from "./cushion";
import { DEFAULT_HEART, DEFAULT_POUCH, DEFAULT_ROUND, DEFAULT_WIPE, draftHeart, draftPouch, draftRound, draftWipe, HEART, POUCH, ROUND, WIPE, type HeartParams, type PouchParams, type RoundParams, type WipeParams } from "./plush";
import { CAPE, CAPE_CLASPS, capeAutoLength, capeletAutoLength, DEFAULT_CAPE, draftCape, type CapeParams, type CapeStyle } from "./cape";
import { DEFAULT_SKIRT, draftSkirt, longSkirtAutoLength, SKIRT, SKIRT_BELTS, skirtAutoLength, type SkirtParams, type SkirtStyle } from "./skirt";
import { DEFAULT_TROUSERS, draftTrousers, hemAuto, kneeAuto, SHORTS, shortsAutoLength, shortsHemAuto, TROUSERS, TROUSERS_BELTS, trousersAutoLength, type TrousersParams, type TrousersStyle } from "./trousers";
import { DEFAULT_TSHIRT, draftTShirt, dressAutoLength, sleeveAutoLength, TSHIRT, tshirtAutoLength, type TShirtParams, type TShirtStyle } from "./tshirt";
import { cuffAuto, DEFAULT_JACKET, DEFAULT_SHIRT, draftShirt, JACKET, JACKET_POCKETS, jacketAutoLength, jacketClasps, SHIRT, SHIRT_POCKETS, SHIRT_SHAPING, shirtAutoLength, shirtClasps, type ShirtParams, type ShirtStyle } from "./shirt";
import { graded } from "./grade";
import { type Belt, type BodyMeasures, type Clasp, type GarmentKind, type Pattern, type PatternEdits, type Pocket, type Shaping } from "./types";

/**
 * Catalogue of garments: how to draft them and which settings the panel shows.
 *
 * A garment is a style (a t-shirt, a long skirt…) in one of two cuts, men's and women's: the
 * same draft, started from other settings — closer to the body, taken in at the waist, a lower
 * neckline, shorter sleeves for the women's — and its own picture. Either is drafted on the
 * mannequin's measurements whatever its morphology: the cut is the garment's, not the body's.
 * The styles are built on four blocks (t-shirt, cape, skirt, trousers: `kind`, which also says how the
 * garment is put on the body before sewing, lib/garment/place.ts).
 *
 * After the garments, the things that are not worn (OBJECTS: a cushion): one of each, with no
 * cut, drafted from their own settings — nothing of them comes from the body. A dog's garments
 * are among them: not worn by the mannequin, drafted from the dog's size and build, which are
 * among their settings, and sewn on the dog (lib/pattern/dog.ts).
 */

export type GarmentParams = Record<string, number>;

export type Cut = "homme" | "femme";
export const CUTS: readonly Cut[] = ["homme", "femme"];
export const CUT_LABELS: Record<Cut, string> = { homme: "Homme", femme: "Femme" };

/**
 * The shelves of the model picker, one shown at a time: the men's cut, the women's, and
 * "autre" — what neither wears: the things that are not worn (OBJECTS), which need no
 * mannequin. A garment is never there, whoever wears it: a cape is on the men's shelf and on
 * the women's.
 */
export type Shelf = Cut | "autre";
export const SHELVES: readonly Shelf[] = [...CUTS, "autre"];
export const SHELF_LABELS: Record<Shelf, string> = { ...CUT_LABELS, autre: "Autre" };

/**
 * Where a drawn pattern is filed (the assistant says which when it has one drawn:
 * lib/assistant/tools.ts): on one shelf, or — "tous" — on both the men's and the women's, as
 * what anyone wears is (a cape, a snood), and as a pattern is when nothing says (those drawn
 * before there were shelves). "autre" is for a thing that is not worn.
 */
export type Filing = Shelf | "tous";
export const FILINGS: readonly Filing[] = [...SHELVES, "tous"];
export const filingOf = (told: unknown): Filing => (FILINGS.includes(told as Filing) ? (told as Filing) : "tous");
/** Whether a pattern filed that way is on that shelf. */
export const filedOn = (filing: Filing, shelf: Shelf) => filing === shelf || (filing === "tous" && shelf !== "autre");

export interface ParamSpec {
  key: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  /** Value 0 means "automatic", worked out from the body (double-click on the slider). */
  auto?: (m: BodyMeasures) => number;
  /** Unit shown after the value (default: cm). */
  unit?: string;
  /** Shown in the filling's tab instead of with the pattern's settings (a thing that is filled). */
  tab?: "stuffing";
  /** Labels under both ends of the slider, and the text shown instead of the value at its maximum. */
  ends?: [string, string];
  maxLabel?: string;
  /** A choice among these, by index (min 0, max their count − 1), shown as buttons instead of a slider. */
  choices?: string[];
}

/**
 * What a product adds to the base that every one has — a pattern in pieces and seams, a
 * fabric, the cutting and the exports. The interface shows what each asks for and no more:
 *  - "body": it is worn — the mannequin, its morphology and its pose;
 *  - "filling": it is filled — what with, and how much (the "Rembourrage" tab);
 *  - "clasp", "belt", "pocket": the accessories the 2D editor puts on it.
 * A new kind of product starts from the base and names its own.
 */
export type Feature = "body" | "filling" | "clasp" | "belt" | "pocket";

/** What a garment has: worn, and fastened or held by an accessory. */
export const WORN: readonly Feature[] = ["body", "clasp", "belt", "pocket"];

export const hasFeature = (garment: Pick<GarmentDef, "features">, feature: Feature) => garment.features.includes(feature);

export interface GarmentDef {
  /** `<style>.<cut>` (the style alone for a thing that is not worn): what the interface selects and keeps settings and edits by. */
  id: string;
  style: string;
  /** None for a thing that is not worn. */
  cut?: Cut;
  /** The block it is built on. */
  kind: GarmentKind;
  /** What it adds to the base (Feature). */
  features: readonly Feature[];
  name: string;
  /** Short label. */
  short: string;
  /** One line under the name in the garment picker. */
  description: string;
  /** Picture of the draped garment (public/, captured by tools/thumbnails). */
  image: string;
  params: ParamSpec[];
  defaults: GarmentParams;
  draft: (m: BodyMeasures, p: GarmentParams, edits: PatternEdits) => Pattern;
  /** Clasps the garment comes with (lib/pattern/clasp.ts): where the user's own start from. */
  clasps?: readonly Clasp[];
  /** Belts it comes with (lib/pattern/belt.ts), likewise: a skirt's waistband. */
  belts?: readonly Belt[];
  /** Patch pockets (lib/pattern/pocket.ts), and darts, pleats and gathers (lib/pattern/shaping.ts), it comes with, likewise. */
  pockets?: readonly Pocket[];
  shaping?: readonly Shaping[];
}

/**
 * Whether the garment is worn on the mannequin. A garment is: the mannequin's morphology and
 * its pose are part of the work on it. A thing sewn for itself — a cushion — is not, and what
 * is about the body leaves the interface while it is the one chosen. (For the simulation, the
 * same is told by the pattern's block: types.ts standsAlone.)
 */
export const isWorn = (garment: Pick<GarmentDef, "features">) => hasFeature(garment, "body");

/** Whether the thing is filled (a cushion): it then has the filling's tab, where what with and how full is set. */
export const isFilled = (garment: Pick<GarmentDef, "features">) => hasFeature(garment, "filling");

/** A style: what its two cuts share, and what each starts from. */
interface Style {
  id: string;
  kind: GarmentKind;
  name: string;
  short: string;
  params: ParamSpec[];
  draft: GarmentDef["draft"];
  clasps?: readonly Clasp[];
  belts?: readonly Belt[];
  pockets?: readonly Pocket[];
  shaping?: readonly Shaping[];
  /** `clasps`: when a cut buttons its own way (a man's shirt left over right, a woman's right over left). */
  cuts: Record<Cut, { description: string; defaults: GarmentParams; clasps?: readonly Clasp[] }>;
}

// --- T-shirt block ------------------------------------------------------------------------

const tshirtDraft = (style: TShirtStyle): GarmentDef["draft"] => (m, p, e) => draftTShirt(m, p as unknown as TShirtParams, e, style);
const CHEST: ParamSpec = { key: "chestEase", label: "Aisance poitrine", min: -12, max: 30 };
const WAIST: ParamSpec = { key: "waist", label: "Cintrage à la taille (par côté)", min: 0, max: 8, step: 0.5 };
const NECK: ParamSpec = { key: "neckDrop", label: "Encolure (abaissée de)", min: 0, max: 14, step: 0.5 };
const SLEEVE_EASE: ParamSpec = { key: "sleeveEase", label: "Aisance manche", min: -4, max: 16 };

const LONG_SLEEVE: TShirtStyle = { name: "T-shirt manches longues", sleeves: true, autoLength: tshirtAutoLength };
const TANK: TShirtStyle = { name: "Débardeur", sleeves: false, autoLength: tshirtAutoLength };
const DRESS: TShirtStyle = { name: "Robe t-shirt", sleeves: true, autoLength: dressAutoLength };
const VNECK: TShirtStyle = { name: "T-shirt col V", sleeves: true, autoLength: tshirtAutoLength };
/** Oversized: longer than a t-shirt, to the top of the thigh. */
const OVERSIZE: TShirtStyle = { name: "T-shirt oversize", sleeves: true, autoLength: (m) => tshirtAutoLength(m) + 6 };
const V_DEPTH: ParamSpec = { key: "vNeck", label: "Profondeur du V", min: 2, max: 20, step: 0.5 };
const DROP_SHOULDER: ParamSpec = { key: "dropShoulder", label: "Épaule tombante", min: 0, max: 14, step: 0.5 };

// --- Cape and skirt blocks ----------------------------------------------------------------

const capeDraft = (style: CapeStyle): GarmentDef["draft"] => (m, p, e) => draftCape(m, p as unknown as CapeParams, e, style);
const CAPELET: CapeStyle = { name: "Pèlerine", hood: false, autoLength: capeletAutoLength };
const NECK_EASE: ParamSpec = { key: "neckEase", label: "Aisance d'encolure", min: 2, max: 16 };

const skirtDraft = (style: SkirtStyle): GarmentDef["draft"] => (m, p, e) => draftSkirt(m, p as unknown as SkirtParams, e, style);
const LONG_SKIRT: SkirtStyle = { name: "Jupe longue", autoLength: longSkirtAutoLength };
const skirtParams = (auto: (m: BodyMeasures) => number, longest: number): ParamSpec[] => [
  { key: "length", label: "Longueur", min: 35, max: longest, auto },
  { key: "waistEase", label: "Aisance taille", min: 0, max: 10 },
  { key: "hipEase", label: "Aisance hanches", min: 0, max: 16 },
  { key: "flare", label: "Évasement (par côté)", min: 0, max: 30 },
];

const trousersDraft = (style: TrousersStyle): GarmentDef["draft"] => (m, p, e) => draftTrousers(m, p as unknown as TrousersParams, e, style);
const trousersParams = (auto: (m: BodyMeasures) => number, shortest: number, longest: number, hem: (m: BodyMeasures) => number): ParamSpec[] => [
  { key: "length", label: "Longueur", min: shortest, max: longest, auto },
  { key: "waistEase", label: "Aisance taille", min: 0, max: 10 },
  { key: "hipEase", label: "Aisance hanches", min: 0, max: 20 },
  { key: "riseEase", label: "Aisance de fourche", min: 0, max: 8, step: 0.5 },
  { key: "knee", label: "Tour au genou", min: 30, max: 80, auto: kneeAuto },
  { key: "hem", label: "Tour du bas", min: 26, max: 90, auto: hem },
];

// --- Shirt block --------------------------------------------------------------------------

const shirtDraft = (style: ShirtStyle): GarmentDef["draft"] => (m, p, e) => draftShirt(m, p as unknown as ShirtParams, e, style);
const COLLAR: ParamSpec[] = [
  { key: "neckEase", label: "Aisance de col", min: 0.5, max: 12, step: 0.5 },
  { key: "collar", label: "Hauteur du col (dos)", min: 3.5, max: 9, step: 0.5 },
  { key: "point", label: "Pointes du col", min: 4, max: 12, step: 0.5 },
];

const STYLES: Style[] = [
  {
    id: "tshirt",
    kind: "tshirt",
    name: TSHIRT.name,
    short: "T-shirt",
    params: [
      { key: "length", label: "Longueur", min: 45, max: 95, auto: tshirtAutoLength },
      CHEST,
      WAIST,
      NECK,
      SLEEVE_EASE,
      { key: "sleeveLength", label: "Longueur de manche", min: 12, max: 40 },
    ],
    draft: tshirtDraft(TSHIRT),
    cuts: {
      homme: { description: "Manches courtes, coupe droite. Devant, dos et deux manches.", defaults: { ...DEFAULT_TSHIRT, waist: 0, neckDrop: 0 } },
      femme: {
        description: "Manches courtes, près du corps, cintré à la taille, encolure dégagée.",
        defaults: { ...DEFAULT_TSHIRT, chestEase: 5, waist: 2.5, neckDrop: 2.5, sleeveLength: 16, sleeveEase: 5 },
      },
    },
  },
  {
    id: "longsleeve",
    kind: "tshirt",
    name: LONG_SLEEVE.name,
    short: "Manches longues",
    params: [
      { key: "length", label: "Longueur", min: 45, max: 95, auto: tshirtAutoLength },
      CHEST,
      WAIST,
      NECK,
      SLEEVE_EASE,
      { key: "sleeveLength", label: "Longueur de manche", min: 30, max: 75, auto: sleeveAutoLength },
    ],
    draft: tshirtDraft(LONG_SLEEVE),
    cuts: {
      homme: { description: "Manches jusqu'au poignet, resserrées vers le bas, coupe droite.", defaults: { ...DEFAULT_TSHIRT, sleeveLength: 0, waist: 0, neckDrop: 0 } },
      femme: {
        description: "Manches jusqu'au poignet, près du corps, cintré à la taille.",
        defaults: { ...DEFAULT_TSHIRT, chestEase: 5, sleeveLength: 0, sleeveEase: 5, waist: 2.5, neckDrop: 2.5 },
      },
    },
  },
  {
    id: "vneck",
    kind: "tshirt",
    name: VNECK.name,
    short: "Col V",
    params: [
      { key: "length", label: "Longueur", min: 45, max: 95, auto: tshirtAutoLength },
      CHEST,
      WAIST,
      V_DEPTH,
      SLEEVE_EASE,
      { key: "sleeveLength", label: "Longueur de manche", min: 12, max: 40 },
    ],
    draft: tshirtDraft(VNECK),
    cuts: {
      homme: { description: "Manches courtes, coupe droite, encolure en pointe devant.", defaults: { ...DEFAULT_TSHIRT, waist: 0, neckDrop: 0, vNeck: 8 } },
      femme: {
        description: "Manches courtes, près du corps, cintré, V profond devant.",
        defaults: { ...DEFAULT_TSHIRT, chestEase: 5, waist: 2.5, neckDrop: 0, vNeck: 11, sleeveLength: 16, sleeveEase: 5 },
      },
    },
  },
  {
    id: "oversize",
    kind: "tshirt",
    name: OVERSIZE.name,
    short: "Oversize",
    params: [
      { key: "length", label: "Longueur", min: 50, max: 100, auto: OVERSIZE.autoLength },
      { ...CHEST, min: 10, max: 50 },
      DROP_SHOULDER,
      NECK,
      { ...SLEEVE_EASE, max: 24 },
      { key: "sleeveLength", label: "Longueur de manche", min: 12, max: 45 },
    ],
    draft: tshirtDraft(OVERSIZE),
    cuts: {
      homme: { description: "Ample et long, épaules tombantes, manches larges au coude.", defaults: { ...DEFAULT_TSHIRT, chestEase: 30, dropShoulder: 7, sleeveEase: 14, sleeveLength: 24, waist: 0, neckDrop: 0 } },
      femme: { description: "Ample et long, épaules tombantes, manches larges, encolure un peu dégagée.", defaults: { ...DEFAULT_TSHIRT, chestEase: 26, dropShoulder: 6, sleeveEase: 12, sleeveLength: 22, waist: 0, neckDrop: 1.5 } },
    },
  },
  {
    id: "tank",
    kind: "tshirt",
    name: TANK.name,
    short: "Débardeur",
    params: [
      { key: "length", label: "Longueur", min: 45, max: 95, auto: tshirtAutoLength },
      CHEST,
      WAIST,
      NECK,
      { key: "strap", label: "Largeur de bretelle", min: 3, max: 12, step: 0.5 },
      { key: "armDrop", label: "Emmanchure (abaissée de)", min: 0, max: 10, step: 0.5 },
    ],
    draft: tshirtDraft(TANK),
    cuts: {
      homme: { description: "Sans manches, larges bretelles, emmanchures basses. Devant et dos.", defaults: { ...DEFAULT_TSHIRT, chestEase: 8, waist: 0, neckDrop: 4, strap: 6, armDrop: 4 } },
      femme: {
        description: "Sans manches, bretelles fines, cintré, encolure basse. Devant et dos.",
        defaults: { ...DEFAULT_TSHIRT, chestEase: 3, waist: 2.5, neckDrop: 6, strap: 4, armDrop: 2 },
      },
    },
  },
  {
    id: "dress",
    kind: "tshirt",
    name: DRESS.name,
    short: "Robe",
    params: [
      { key: "length", label: "Longueur", min: 70, max: 130, auto: dressAutoLength },
      CHEST,
      WAIST,
      NECK,
      { key: "flare", label: "Évasement du bas (par côté)", min: 0, max: 20 },
      SLEEVE_EASE,
      { key: "sleeveLength", label: "Longueur de manche", min: 12, max: 40 },
    ],
    draft: tshirtDraft(DRESS),
    cuts: {
      homme: { description: "T-shirt long jusqu'au-dessus du genou, coupe droite, bas légèrement ouvert.", defaults: { ...DEFAULT_TSHIRT, waist: 0, neckDrop: 0, flare: 3 } },
      femme: {
        description: "Robe au-dessus du genou, cintrée à la taille, évasée sous la hanche.",
        defaults: { ...DEFAULT_TSHIRT, chestEase: 5, waist: 3, neckDrop: 3, flare: 6, sleeveLength: 16, sleeveEase: 5 },
      },
    },
  },
  {
    id: "shirt",
    kind: "shirt",
    name: SHIRT.name,
    short: "Chemise",
    params: [
      { key: "length", label: "Longueur", min: 55, max: 110, auto: shirtAutoLength },
      { ...CHEST, min: 6, max: 40 },
      WAIST,
      ...COLLAR,
      { ...SLEEVE_EASE, min: 4, max: 20 },
      { key: "sleeveLength", label: "Longueur de manche", min: 45, max: 80, auto: sleeveAutoLength },
      { key: "cuff", label: "Tour de poignet", min: 16, max: 34, step: 0.5, auto: cuffAuto },
    ],
    draft: shirtDraft(SHIRT),
    pockets: SHIRT_POCKETS,
    shaping: SHIRT_SHAPING,
    cuts: {
      homme: { description: "Boutonnée devant, col à pied de col, empiècement, poignets à un bouton, poche de poitrine.", defaults: { ...DEFAULT_SHIRT }, clasps: shirtClasps("+") },
      femme: {
        description: "Boutonnée devant, cintrée à la taille, col à pied de col, poignets à un bouton.",
        defaults: { ...DEFAULT_SHIRT, chestEase: 10, waist: 2.5, collar: 4, point: 6, sleeveEase: 7 },
        clasps: shirtClasps("-"),
      },
    },
  },
  {
    id: "jacket",
    kind: "shirt",
    name: JACKET.name,
    short: "Veste",
    params: [
      { key: "length", label: "Longueur", min: 50, max: 110, auto: jacketAutoLength },
      { ...CHEST, min: 10, max: 50 },
      WAIST,
      ...COLLAR,
      { ...SLEEVE_EASE, min: 6, max: 26 },
      { key: "sleeveLength", label: "Longueur de manche", min: 45, max: 80, auto: sleeveAutoLength },
    ],
    draft: shirtDraft(JACKET),
    pockets: JACKET_POCKETS,
    cuts: {
      homme: { description: "Veste droite non doublée, boutonnée devant, col rabattu, trois poches plaquées.", defaults: { ...DEFAULT_JACKET }, clasps: jacketClasps("+") },
      femme: { description: "Veste non doublée, légèrement cintrée, boutonnée devant, col rabattu, trois poches plaquées.", defaults: { ...DEFAULT_JACKET, chestEase: 16, waist: 1.5, collar: 5.5, point: 7 }, clasps: jacketClasps("-") },
    },
  },
  {
    id: "cape",
    kind: "cape",
    name: CAPE.name,
    short: "Cape",
    params: [
      { key: "length", label: "Longueur", min: 40, max: 150, auto: capeAutoLength },
      NECK_EASE,
      { key: "hoodHeight", label: "Hauteur de capuche (aisance)", min: 2, max: 20 },
      { key: "hoodDepth", label: "Profondeur de capuche (aisance)", min: 4, max: 24 },
      { key: "hoodPoint", label: "Pointe de capuche", min: 0, max: 25 },
    ],
    draft: capeDraft(CAPE),
    clasps: CAPE_CLASPS,
    cuts: {
      homme: { description: "Cercle complet ouvert devant, fermé au cou par un fermoir, capuche pointue.", defaults: { ...DEFAULT_CAPE } },
      femme: { description: "Cercle complet ouvert devant, fermé au cou par un fermoir, capuche ronde et ample.", defaults: { ...DEFAULT_CAPE, hoodPoint: 0, hoodDepth: 13 } },
    },
  },
  {
    id: "capelet",
    kind: "cape",
    name: CAPELET.name,
    short: "Pèlerine",
    params: [{ key: "length", label: "Longueur", min: 20, max: 70, auto: capeletAutoLength }, NECK_EASE],
    draft: capeDraft(CAPELET),
    clasps: CAPE_CLASPS,
    cuts: {
      homme: { description: "Cape courte sans capuche, jusqu'au coude, fermée au cou par un fermoir.", defaults: { ...DEFAULT_CAPE } },
      femme: { description: "Cape courte sans capuche, sur les épaules, fermée au cou par un fermoir.", defaults: { ...DEFAULT_CAPE, length: 26, neckEase: 5 } },
    },
  },
  {
    id: "skirt",
    kind: "skirt",
    name: SKIRT.name,
    short: "Jupe",
    params: skirtParams(skirtAutoLength, 110),
    draft: skirtDraft(SKIRT),
    belts: SKIRT_BELTS,
    cuts: {
      homme: { description: "Jupe droite au genou, façon kilt : peu évasée, aisée aux hanches. Devant et dos.", defaults: { ...DEFAULT_SKIRT, hipEase: 6, flare: 5 } },
      femme: { description: "Taille naturelle ajustée par des pinces, évasée sous la hanche. Devant et dos.", defaults: { ...DEFAULT_SKIRT } },
    },
  },
  {
    id: "longskirt",
    kind: "skirt",
    name: LONG_SKIRT.name,
    short: "Jupe longue",
    params: skirtParams(longSkirtAutoLength, 125),
    draft: skirtDraft(LONG_SKIRT),
    belts: SKIRT_BELTS,
    cuts: {
      homme: { description: "Jupe à la cheville, droite et aisée, assez ouverte en bas pour marcher.", defaults: { ...DEFAULT_SKIRT, hipEase: 6, flare: 12 } },
      femme: { description: "Jupe à la cheville, taille naturelle, bien évasée.", defaults: { ...DEFAULT_SKIRT, flare: 18 } },
    },
  },
  {
    id: "trousers",
    kind: "trousers",
    name: TROUSERS.name,
    short: "Pantalon",
    params: trousersParams(trousersAutoLength, 60, 115, hemAuto),
    draft: trousersDraft(TROUSERS),
    belts: TROUSERS_BELTS,
    cuts: {
      homme: { description: "Jambe droite jusqu'à la cheville, ceinture et pinces à la taille. Deux devants, deux dos.", defaults: { ...DEFAULT_TROUSERS } },
      femme: { description: "Taille naturelle, près des hanches, jambe droite jusqu'à la cheville. Deux devants, deux dos.", defaults: { ...DEFAULT_TROUSERS, hipEase: 4, waistEase: 1 } },
    },
  },
  {
    id: "shorts",
    kind: "trousers",
    name: SHORTS.name,
    short: "Short",
    params: trousersParams(shortsAutoLength, 30, 60, shortsHemAuto).filter((p) => p.key !== "knee"),
    draft: trousersDraft(SHORTS),
    belts: TROUSERS_BELTS,
    cuts: {
      homme: { description: "Jambes à mi-cuisse, larges en bas, ceinture à la taille.", defaults: { ...DEFAULT_TROUSERS, hipEase: 8 } },
      femme: { description: "Jambes courtes, près des hanches, ceinture à la taille.", defaults: { ...DEFAULT_TROUSERS, hipEase: 4, waistEase: 1, length: 0 } },
    },
  },
];

export const garmentId = (style: string, cut: Cut) => `${style}.${cut}`;

/**
 * The dog a dog's garment is drafted on and sewn on (lib/avatar/dog/sizes.ts): its size, the back
 * length (the French habit names a dog's size by it, in cm); its build; its chest and neck let
 * out or taken in from the size's.
 */
const DOG_SIZE: ParamSpec[] = [
  { key: "back", label: "Taille du chien (longueur de dos)", min: 20, max: 70, step: 1 },
  { key: "build", label: "Silhouette", min: 0, max: 3, step: 1, choices: ["Standard", "Dos long", "Poitrail large", "Poitrine profonde"] },
  { key: "chest", label: "Tour de poitrine (écart à la taille)", min: -12, max: 12, step: 0.5 },
  { key: "neck", label: "Tour de cou (écart à la taille)", min: -6, max: 6, step: 0.5 },
];

/** How full a thing is: 100 % is what its sides hold without stretching. Set in the filling's tab. */
const FILL: ParamSpec = { key: "fill", label: "Quantité", min: 40, max: 120, step: 5, unit: "%", ends: ["Mou", "Tendu"], tab: "stuffing" };

/**
 * The things that are not worn: sewn for themselves (lib/pattern/plush.ts: two sides of the
 * same shape), filled — the cushions — or left flat — a wipe, a pouch —, or boxed by a band
 * round them — a waist bag (lib/pattern/bag.ts), a tote (lib/pattern/tote.ts) —, with no cut; their
 * picture shows them made, alone on the plinth (public/garments/<id>.webp). All of the block "cushion", which is what says they stand
 * alone; those that are filled have a setting of the filling's tab (isFilled).
 */
export const OBJECTS: GarmentDef[] = [
  {
    id: "cushion",
    style: "cushion",
    kind: "cushion",
    features: ["filling"],
    name: CUSHION.name,
    short: "Coussin",
    description: "Deux faces cousues sur tout le tour, puis garni. Il se pose seul, sans mannequin.",
    image: "/garments/cushion.webp",
    params: [{ key: "width", label: "Largeur", min: 25, max: 60 }, { key: "height", label: "Hauteur", min: 25, max: 60 }, FILL],
    defaults: { ...DEFAULT_CUSHION },
    draft: (_m, p, e) => draftCushion(p as unknown as CushionParams, e),
  },
  {
    id: "round",
    style: "round",
    kind: "cushion",
    features: ["filling"],
    name: ROUND.name,
    short: "Coussin rond",
    description: "Deux disques cousus bord à bord et garnis : une galette bombée.",
    image: "/garments/round.webp",
    params: [{ key: "diameter", label: "Diamètre", min: 25, max: 60 }, FILL],
    defaults: { ...DEFAULT_ROUND },
    draft: (_m, p) => draftRound(p as unknown as RoundParams),
  },
  {
    id: "heart",
    style: "heart",
    kind: "cushion",
    features: ["filling"],
    name: HEART.name,
    short: "Cœur",
    description: "Un coussin en forme de cœur : deux faces, une couture qui en fait le tour.",
    image: "/garments/heart.webp",
    params: [{ key: "width", label: "Largeur", min: 25, max: 55 }, FILL],
    defaults: { ...DEFAULT_HEART },
    draft: (_m, p) => draftHeart(p as unknown as HeartParams),
  },
  {
    id: "wipe",
    style: "wipe",
    kind: "cushion",
    features: [],
    name: WIPE.name,
    short: "Lingette",
    description: "Un carré aux coins ronds en deux épaisseurs cousues sur tout le tour, à plat : sans rembourrage.",
    image: "/garments/wipe.webp",
    params: [{ key: "size", label: "Côté", min: 7, max: 16, step: 0.5 }, { key: "corner", label: "Arrondi des coins", min: 0, max: 4, step: 0.5 }],
    defaults: { ...DEFAULT_WIPE },
    draft: (_m, p) => draftWipe(p as unknown as WipeParams),
  },
  {
    id: "pouch",
    style: "pouch",
    kind: "cushion",
    // A press stud or a button closes it.
    features: ["clasp"],
    name: POUCH.name,
    short: "Pochette",
    description: "Deux rectangles cousus sur trois côtés, le haut laissé ouvert : une trousse plate.",
    image: "/garments/pouch.webp",
    params: [{ key: "width", label: "Largeur", min: 12, max: 35 }, { key: "height", label: "Hauteur", min: 8, max: 25 }],
    defaults: { ...DEFAULT_POUCH },
    draft: (_m, p) => draftPouch(p as unknown as PouchParams),
  },
  {
    id: "bag",
    style: "bag",
    kind: "cushion",
    features: [],
    name: BAG.name,
    short: "Banane",
    description: "Un sac qui se porte à la taille : devant, dos, soufflet et bande à glissière, sangle à boucle clip.",
    image: "/garments/bag.webp",
    params: [
      { key: "width", label: "Largeur", min: 22, max: 45 },
      { key: "height", label: "Hauteur", min: 10, max: 22, step: 0.5 },
      { key: "depth", label: "Profondeur (soufflet)", min: 4, max: 12, step: 0.5 },
      { key: "belly", label: "Galbe du bas", min: 40, max: 90, step: 5, unit: "%", ends: ["Plat", "Demi-lune"] },
      { key: "waist", label: "Tour de taille (sangle)", min: 55, max: 150 },
    ],
    defaults: { ...DEFAULT_BAG },
    draft: (_m, p) => draftBag(p as unknown as BagParams),
  },
  {
    id: "tote",
    style: "tote",
    kind: "cushion",
    features: [],
    name: TOTE.name,
    short: "Tote bag",
    description: "Un sac cabas ouvert en haut : devant, dos, un soufflet qui fait le tour du fond, deux anses prises dans l'ourlet.",
    image: "/garments/tote.webp",
    params: [
      { key: "width", label: "Largeur", min: 28, max: 50 },
      { key: "height", label: "Hauteur", min: 28, max: 50 },
      { key: "depth", label: "Profondeur (soufflet)", min: 4, max: 18, step: 0.5 },
      { key: "handle", label: "Longueur des anses", min: 40, max: 75 },
      { key: "handleWidth", label: "Largeur des anses", min: 2, max: 5, step: 0.5 },
      { key: "spacing", label: "Écart des anses", min: 8, max: 24 },
    ],
    defaults: { ...DEFAULT_TOTE },
    draft: (_m, p) => draftTote(p as unknown as ToteParams),
  },
  {
    id: "dogcoat",
    style: "dogcoat",
    kind: "dog",
    features: [],
    name: DOG_COAT.name,
    short: "Manteau chien",
    description: "Un manteau pour chien : un dos sur l'échine et les flancs, un plastron sous la poitrine, deux trous pour les pattes avant.",
    image: "/garments/dogcoat.webp",
    params: [...DOG_SIZE, { key: "ease", label: "Aisance poitrine", min: 2, max: 16, step: 0.5 }, { key: "length", label: "Longueur (part du dos)", min: 60, max: 105, step: 5, unit: "%" }],
    defaults: { ...DEFAULT_DOG_COAT },
    draft: (_m, p) => draftDogCoat(p as unknown as DogGarmentParams),
  },
  {
    id: "dogsweater",
    style: "dogsweater",
    kind: "dog",
    features: [],
    name: DOG_SWEATER.name,
    short: "Pull chien",
    description: "Un pull pour chien : dos, ventre jusqu'à la taille et deux manches courtes aux pattes avant.",
    image: "/garments/dogsweater.webp",
    params: [
      ...DOG_SIZE,
      { key: "ease", label: "Aisance poitrine", min: 0, max: 12, step: 0.5 },
      { key: "length", label: "Longueur (part du dos)", min: 60, max: 100, step: 5, unit: "%" },
      { key: "sleeves", label: "Longueur des manches (0 : sans)", min: 0, max: 20, step: 0.5 },
    ],
    defaults: { ...DEFAULT_DOG_SWEATER },
    draft: (_m, p) => draftDogSweater(p as unknown as DogGarmentParams),
  },
  {
    id: "bandana",
    style: "bandana",
    kind: "dog",
    features: [],
    name: BANDANA.name,
    short: "Bandana",
    description: "Un bandana noué au cou du chien : un bandeau fermé derrière la nuque, une pointe sur le poitrail.",
    image: "/garments/bandana.webp",
    params: [...DOG_SIZE.filter((s) => s.key !== "chest"), { key: "ease", label: "Aisance au cou", min: 0, max: 10, step: 0.5 }, { key: "drop", label: "Pointe (part du tour de cou)", min: 20, max: 60, step: 5, unit: "%" }],
    defaults: { ...DEFAULT_BANDANA },
    draft: (_m, p) => draftBandana(p as unknown as BandanaParams),
  },
];

/** Every garment — each style in both cuts — then the things that are not worn. */
export const GARMENTS: GarmentDef[] = [
  ...STYLES.flatMap(({ cuts, id, ...style }) =>
    // Graded for a child's body (grade.ts): drafted at an adult's size, brought down to the child's.
    CUTS.map((cut): GarmentDef => ({ ...style, ...cuts[cut], draft: graded(style.draft), features: WORN, id: garmentId(id, cut), style: id, cut, image: `/garments/${id}-${cut}.webp` })),
  ),
  ...OBJECTS,
];

/** The garments of a cut, in the catalogue's order. */
export const garmentsOf = (cut: Cut) => GARMENTS.filter((g) => g.cut === cut);

/** A garment by its id, or by its style and cut. */
export const garmentDef = (id: string, cut: Cut = "homme") => GARMENTS.find((g) => g.id === id || (g.style === id && g.cut === cut))!;

// --- In the language of the page (lib/i18n) -------------------------------------------------
// Names, labels and descriptions are written in French above (what the assistant is told, and
// what is kept); shown, they follow the language of the page.

const DESCRIPTIONS: Record<string, { en: string; es: string; de: string }> = {
  "tshirt.homme": { en: "Short sleeves, straight cut. Front, back and two sleeves.", es: "Manga corta, corte recto. Delantero, espalda y dos mangas.", de: "Kurze Ärmel, gerader Schnitt. Vorderteil, Rückenteil und zwei Ärmel." },
  "tshirt.femme": { en: "Short sleeves, close-fitting, shaped at the waist, open neckline.", es: "Manga corta, ajustada, entallada en la cintura, escote abierto.", de: "Kurze Ärmel, figurnah, tailliert, offener Ausschnitt." },
  "longsleeve.homme": { en: "Sleeves down to the wrist, narrowing towards the cuff, straight cut.", es: "Mangas hasta la muñeca, estrechas hacia abajo, corte recto.", de: "Ärmel bis zum Handgelenk, zum Bündchen schmaler werdend, gerader Schnitt." },
  "longsleeve.femme": { en: "Sleeves down to the wrist, close-fitting, shaped at the waist.", es: "Mangas hasta la muñeca, ajustada, entallada en la cintura.", de: "Ärmel bis zum Handgelenk, figurnah, tailliert." },
  "vneck.homme": { en: "Short sleeves, straight cut, neckline coming to a point at the front.", es: "Manga corta, corte recto, escote en pico delante.", de: "Kurze Ärmel, gerader Schnitt, vorne spitz zulaufender Ausschnitt." },
  "vneck.femme": { en: "Short sleeves, close-fitting, shaped, deep V at the front.", es: "Manga corta, ajustada, entallada, pico profundo delante.", de: "Kurze Ärmel, figurnah, tailliert, tiefer V-Ausschnitt vorne." },
  "oversize.homme": { en: "Roomy and long, dropped shoulders, sleeves wide to the elbow.", es: "Holgada y larga, hombros caídos, mangas anchas hasta el codo.", de: "Weit und lang, überschnittene Schultern, weite Ärmel bis zum Ellbogen." },
  "oversize.femme": { en: "Roomy and long, dropped shoulders, wide sleeves, slightly open neckline.", es: "Holgada y larga, hombros caídos, mangas anchas, escote algo abierto.", de: "Weit und lang, überschnittene Schultern, weite Ärmel, leicht offener Ausschnitt." },
  "tank.homme": { en: "Sleeveless, wide straps, low armholes. Front and back.", es: "Sin mangas, tirantes anchos, sisas bajas. Delantero y espalda.", de: "Ärmellos, breite Träger, tiefe Armlöcher. Vorderteil und Rückenteil." },
  "tank.femme": { en: "Sleeveless, thin straps, fitted, low neckline. Front and back.", es: "Sin mangas, tirantes finos, entallada, escote bajo. Delantero y espalda.", de: "Ärmellos, schmale Träger, anliegend, tiefer Ausschnitt. Vorderteil und Rückenteil." },
  "dress.homme": { en: "Long T-shirt to just above the knee, straight cut, slightly open hem.", es: "Camiseta larga hasta encima de la rodilla, corte recto, bajo ligeramente abierto.", de: "Langes T-Shirt bis knapp über das Knie, gerader Schnitt, leicht offener Saum." },
  "dress.femme": { en: "Above-the-knee dress, shaped at the waist, flared below the hip.", es: "Vestido por encima de la rodilla, entallado en la cintura, con vuelo bajo la cadera.", de: "Kleid über dem Knie, tailliert, unterhalb der Hüfte ausgestellt." },
  "cape.homme": { en: "Full circle open at the front, closed at the neck by a clasp, pointed hood.", es: "Círculo completo abierto delante, cerrado en el cuello con un cierre, capucha en pico.", de: "Ganzer Kreis, vorne offen, am Hals mit einem Verschluss geschlossen, spitze Kapuze." },
  "cape.femme": { en: "Full circle open at the front, closed at the neck by a clasp, round and roomy hood.", es: "Círculo completo abierto delante, cerrado en el cuello con un cierre, capucha redonda y amplia.", de: "Ganzer Kreis, vorne offen, am Hals mit einem Verschluss geschlossen, runde, weite Kapuze." },
  "capelet.homme": { en: "Short cape without a hood, down to the elbow, closed at the neck by a clasp.", es: "Capa corta sin capucha, hasta el codo, cerrada en el cuello con un cierre.", de: "Kurzes Cape ohne Kapuze, bis zum Ellbogen, am Hals mit einem Verschluss geschlossen." },
  "capelet.femme": { en: "Short cape without a hood, over the shoulders, closed at the neck by a clasp.", es: "Capa corta sin capucha, sobre los hombros, cerrada en el cuello con un cierre.", de: "Kurzes Cape ohne Kapuze, über den Schultern, am Hals mit einem Verschluss geschlossen." },
  "shirt.homme": { en: "Buttoned front, collar on a stand, yoke, one-button cuffs, chest pocket.", es: "Abotonada delante, cuello con pie, canesú, puños de un botón, bolsillo en el pecho.", de: "Vorne geknöpft, Kragen mit Steg, Passe, Manschetten mit einem Knopf, Brusttasche." },
  "shirt.femme": { en: "Buttoned front, shaped at the waist, collar on a stand, one-button cuffs.", es: "Abotonada delante, entallada en la cintura, cuello con pie, puños de un botón.", de: "Vorne geknöpft, tailliert, Kragen mit Steg, Manschetten mit einem Knopf." },
  "jacket.homme": { en: "Straight unlined jacket, buttoned front, turn-down collar, three patch pockets.", es: "Chaqueta recta sin forro, abotonada delante, cuello vuelto, tres bolsillos de parche.", de: "Gerade, ungefütterte Jacke, vorne geknöpft, Umlegekragen, drei aufgesetzte Taschen." },
  "jacket.femme": { en: "Unlined jacket, lightly shaped, buttoned front, turn-down collar, three patch pockets.", es: "Chaqueta sin forro, ligeramente entallada, abotonada delante, cuello vuelto, tres bolsillos de parche.", de: "Ungefütterte Jacke, leicht tailliert, vorne geknöpft, Umlegekragen, drei aufgesetzte Taschen." },
  "skirt.homme": { en: "Straight knee-length skirt, kilt style: little flare, roomy at the hips. Front and back.", es: "Falda recta hasta la rodilla, estilo kilt: poco vuelo, holgada en la cadera. Delantero y espalda.", de: "Gerader knielanger Rock im Kilt-Stil: wenig ausgestellt, weit an der Hüfte. Vorderteil und Rückenteil." },
  "skirt.femme": { en: "Natural waist fitted with darts, flared below the hip. Front and back.", es: "Cintura natural ajustada con pinzas, con vuelo bajo la cadera. Delantero y espalda.", de: "Natürliche Taille mit Abnähern angepasst, unterhalb der Hüfte ausgestellt. Vorderteil und Rückenteil." },
  "longskirt.homme": { en: "Ankle-length skirt, straight and roomy, open enough at the hem to walk.", es: "Falda hasta el tobillo, recta y holgada, lo bastante abierta abajo para caminar.", de: "Knöchellanger Rock, gerade und weit, am Saum offen genug zum Gehen." },
  "longskirt.femme": { en: "Ankle-length skirt, natural waist, well flared.", es: "Falda hasta el tobillo, cintura natural, con mucho vuelo.", de: "Knöchellanger Rock, natürliche Taille, stark ausgestellt." },
  "trousers.homme": { en: "Straight leg down to the ankle, waistband and darts at the waist. Two fronts, two backs.", es: "Pierna recta hasta el tobillo, pretina y pinzas en la cintura. Dos delanteros, dos espaldas.", de: "Gerades Bein bis zum Knöchel, Bund und Abnäher an der Taille. Zwei Vorderteile, zwei Hinterteile." },
  "trousers.femme": { en: "Natural waist, close at the hips, straight leg down to the ankle. Two fronts, two backs.", es: "Cintura natural, ajustado en la cadera, pierna recta hasta el tobillo. Dos delanteros, dos espaldas.", de: "Natürliche Taille, anliegend an der Hüfte, gerades Bein bis zum Knöchel. Zwei Vorderteile, zwei Hinterteile." },
  "shorts.homme": { en: "Mid-thigh legs, wide at the hem, waistband at the waist.", es: "Perneras a medio muslo, anchas abajo, pretina en la cintura.", de: "Beine bis zur Oberschenkelmitte, weit am Saum, Bund an der Taille." },
  "shorts.femme": { en: "Short legs, close at the hips, waistband at the waist.", es: "Perneras cortas, ajustado en la cadera, pretina en la cintura.", de: "Kurze Beine, anliegend an der Hüfte, Bund an der Taille." },
  cushion: { en: "Two faces sewn all the way round, then filled. It stands on its own, without the mannequin.", es: "Dos caras cosidas por todo el contorno y luego rellenas. Se presenta sola, sin maniquí.", de: "Zwei Flächen rundherum zusammengenäht, dann gefüllt. Es steht für sich, ohne die Puppe." },
  round: { en: "Two discs sewn edge to edge and filled: a domed round cushion.", es: "Dos discos cosidos borde con borde y rellenos: una galleta abombada.", de: "Zwei Scheiben Kante an Kante genäht und gefüllt: ein gewölbtes rundes Kissen." },
  heart: { en: "A heart-shaped cushion: two faces, one seam all the way round.", es: "Un cojín en forma de corazón: dos caras y una costura por todo el contorno.", de: "Ein herzförmiges Kissen: zwei Flächen, eine Naht rundherum." },
  wipe: { en: "A square with rounded corners in two layers sewn all the way round, flat: no filling.", es: "Un cuadrado de esquinas redondeadas en dos capas cosidas por todo el contorno, plano: sin relleno.", de: "Ein Quadrat mit abgerundeten Ecken aus zwei Lagen, rundherum genäht, flach: keine Füllung." },
  pouch: { en: "Two rectangles sewn on three sides, the top left open: a flat pouch.", es: "Dos rectángulos cosidos por tres lados, la parte de arriba abierta: un neceser plano.", de: "Zwei Rechtecke an drei Seiten genäht, oben offen: eine flache Tasche." },
  tote: { en: "A tote open at the top: front, back, a gusset round the bottom, two handles caught in the hem.", es: "Un bolso tote abierto por arriba: delantero, espalda, un fuelle que rodea el fondo y dos asas metidas en el dobladillo.", de: "Eine oben offene Tragetasche: Vorderteil, Rückenteil, ein Seitenstreifen um den Boden, zwei im Saum mitgefasste Henkel." },
  dogcoat: { en: "A dog coat: a back over the spine and the flanks, a chest piece underneath, two holes for the front legs.", es: "Un abrigo para perro: una espalda sobre el lomo y los flancos, un peto bajo el pecho y dos agujeros para las patas delanteras.", de: "Ein Hundemantel: ein Rückenteil über Rücken und Flanken, ein Bruststück darunter, zwei Löcher für die Vorderbeine." },
  dogsweater: { en: "A dog sweater: back, belly up to the waist and two short sleeves on the front legs.", es: "Un jersey para perro: espalda, vientre hasta la cintura y dos mangas cortas en las patas delanteras.", de: "Ein Hundepullover: Rücken, Bauch bis zur Taille und zwei kurze Ärmel an den Vorderbeinen." },
  bandana: { en: "A bandana for a dog's neck: a band closed at the nape, a point over the chest.", es: "Un pañuelo para el cuello del perro: una banda cerrada en la nuca y una punta sobre el pecho.", de: "Ein Halstuch für den Hund: ein im Nacken geschlossenes Band, eine Spitze über der Brust." },
  bag: { en: "A bag worn at the waist: front, back, gusset and zip band, strap with a clip buckle.", es: "Una bolsa que se lleva en la cintura: delantero, espalda, fuelle y banda de cremallera, correa con hebilla de clip.", de: "Eine an der Taille getragene Tasche: Vorderteil, Rückenteil, Seitenstreifen und Reißverschlussblende, Gurt mit Steckschnalle." },
};

const localizedSpecs = new WeakSet<ParamSpec>();
for (const g of GARMENTS) {
  const description = DESCRIPTIONS[g.id];
  const { name, short } = g;
  localized(g, {
    en: { name: termIn(name, "en"), short: termIn(short, "en"), description: description?.en ?? g.description },
    es: { name: termIn(name, "es"), short: termIn(short, "es"), description: description?.es ?? g.description },
    de: { name: termIn(name, "de"), short: termIn(short, "de"), description: description?.de ?? g.description },
  });
  for (const spec of g.params) {
    if (localizedSpecs.has(spec)) continue;
    localizedSpecs.add(spec);
    const ends = spec.ends;
    const choices = spec.choices;
    localized(spec, {
      en: { label: termIn(spec.label, "en"), ...(ends && { ends: ends.map((e) => termIn(e, "en")) as [string, string] }), ...(choices && { choices: choices.map((c) => termIn(c, "en")) }) },
      es: { label: termIn(spec.label, "es"), ...(ends && { ends: ends.map((e) => termIn(e, "es")) as [string, string] }), ...(choices && { choices: choices.map((c) => termIn(c, "es")) }) },
      de: { label: termIn(spec.label, "de"), ...(ends && { ends: ends.map((e) => termIn(e, "de")) as [string, string] }), ...(choices && { choices: choices.map((c) => termIn(c, "de")) }) },
    });
  }
}
for (const labels of [CUT_LABELS, SHELF_LABELS] as Record<string, string>[]) {
  const fr = { ...labels };
  localized(labels, {
    en: Object.fromEntries(Object.entries(fr).map(([k, v]) => [k, termIn(v, "en")])),
    es: Object.fromEntries(Object.entries(fr).map(([k, v]) => [k, termIn(v, "es")])),
    de: Object.fromEntries(Object.entries(fr).map(([k, v]) => [k, termIn(v, "de")])),
  });
}
