import { localized, lookup } from "../i18n";

/**
 * Textile library. Each entry carries:
 *  - optical parameters for the PBR material (roughness, sheen…),
 *  - the procedural pattern used to build its albedo/normal maps,
 *  - mechanical properties driving the XPBD cloth solver: bending rigidity
 *    (order of magnitude of Kawabata KES-F "B" measurements for the fabric
 *    type), elongation per grain direction, thickness and friction.
 */

export type Pattern =
  | "jersey"
  | "pique"
  | "rib"
  | "chunkyKnit"
  | "linen"
  | "denim"
  | "satin"
  | "velvet"
  | "breton"
  | "gingham";

export interface Textile {
  id: string;
  name: string;
  family: "Maille" | "Chaîne et trame" | "Velours";
  structure: string;
  composition: string;
  /** Grammage, g/m². */
  weight: number;
  /** Elongation under light load, % (warp/weft or wale/course). */
  stretch: { warp: number; weft: number };
  drape: "fluide" | "souple" | "structuré" | "rigide";
  pattern: Pattern;
  /** Physical size of one texture tile (m). */
  tile: number;
  roughness: number;
  sheen: number;
  sheenRoughness: number;
  normalStrength: number;
  defaultColor: string;
  /** Second colour (weft, stripe, check…) when the pattern uses one. */
  secondary?: { label: string; default: string };
  /** Bending rigidity B (N·m) — 1 gf·cm²/cm ≈ 9.8e-5 N·m. */
  bending: number;
  /** Thickness (mm). */
  thickness: number;
  /** Friction coefficient against the body. */
  friction: number;
}

export const TEXTILES: Textile[] = [
  {
    id: "jersey",
    name: "Jersey coton",
    family: "Maille",
    structure: "Jersey simple",
    composition: "100 % coton peigné",
    weight: 160,
    stretch: { warp: 8, weft: 25 },
    drape: "souple",
    pattern: "jersey",
    tile: 0.024,
    roughness: 0.88,
    sheen: 0.35,
    sheenRoughness: 0.6,
    normalStrength: 0.9,
    defaultColor: "#1f2f4f",
    bending: 5e-6,
    thickness: 0.6,
    friction: 0.45,
  },
  {
    id: "breton",
    name: "Marinière",
    family: "Maille",
    structure: "Jersey rayé fil à fil",
    composition: "100 % coton",
    weight: 200,
    stretch: { warp: 6, weft: 20 },
    drape: "souple",
    pattern: "breton",
    tile: 0.03,
    roughness: 0.86,
    sheen: 0.3,
    sheenRoughness: 0.6,
    normalStrength: 0.8,
    defaultColor: "#1c2a4a",
    secondary: { label: "Fond", default: "#f3efe6" },
    bending: 8e-6,
    thickness: 0.7,
    friction: 0.45,
  },
  {
    id: "pique",
    name: "Piqué",
    family: "Maille",
    structure: "Piqué nid d'abeille",
    composition: "100 % coton",
    weight: 210,
    stretch: { warp: 5, weft: 15 },
    drape: "structuré",
    pattern: "pique",
    tile: 0.02,
    roughness: 0.9,
    sheen: 0.25,
    sheenRoughness: 0.7,
    normalStrength: 1.2,
    defaultColor: "#f2efe8",
    bending: 1.5e-5,
    thickness: 1,
    friction: 0.5,
  },
  {
    id: "rib",
    name: "Côtes 2×2",
    family: "Maille",
    structure: "Bord-côte 2×2",
    composition: "95 % coton, 5 % élasthanne",
    weight: 230,
    stretch: { warp: 10, weft: 60 },
    drape: "souple",
    pattern: "rib",
    tile: 0.024,
    roughness: 0.9,
    sheen: 0.3,
    sheenRoughness: 0.6,
    normalStrength: 1.4,
    defaultColor: "#8a9a7b",
    bending: 1e-5,
    thickness: 1.2,
    friction: 0.5,
  },
  {
    id: "wool",
    name: "Grosse maille",
    family: "Maille",
    structure: "Jersey jauge 5",
    composition: "100 % laine mérinos",
    weight: 420,
    stretch: { warp: 12, weft: 30 },
    drape: "structuré",
    pattern: "chunkyKnit",
    tile: 0.06,
    roughness: 1,
    sheen: 0.6,
    sheenRoughness: 0.8,
    normalStrength: 2,
    defaultColor: "#d0a23a",
    bending: 5e-5,
    thickness: 4,
    friction: 0.6,
  },
  {
    id: "linen",
    name: "Lin lavé",
    family: "Chaîne et trame",
    structure: "Toile",
    composition: "100 % lin",
    weight: 185,
    stretch: { warp: 1, weft: 2 },
    drape: "souple",
    pattern: "linen",
    tile: 0.02,
    roughness: 0.82,
    sheen: 0.15,
    sheenRoughness: 0.7,
    normalStrength: 1,
    defaultColor: "#c9bba3",
    bending: 2e-5,
    thickness: 0.5,
    friction: 0.4,
  },
  {
    id: "denim",
    name: "Denim",
    family: "Chaîne et trame",
    structure: "Sergé 3/1",
    composition: "100 % coton",
    weight: 340,
    stretch: { warp: 1, weft: 2 },
    drape: "rigide",
    pattern: "denim",
    tile: 0.028,
    roughness: 0.84,
    sheen: 0.1,
    sheenRoughness: 0.7,
    normalStrength: 1,
    defaultColor: "#2b4a7a",
    secondary: { label: "Trame", default: "#e7e2d6" },
    bending: 1.2e-4,
    thickness: 1,
    friction: 0.4,
  },
  {
    id: "gingham",
    name: "Vichy",
    family: "Chaîne et trame",
    structure: "Toile à carreaux tissés",
    composition: "100 % coton",
    weight: 120,
    stretch: { warp: 1, weft: 2 },
    drape: "souple",
    pattern: "gingham",
    tile: 0.032,
    roughness: 0.8,
    sheen: 0.1,
    sheenRoughness: 0.6,
    normalStrength: 0.6,
    defaultColor: "#b5313a",
    secondary: { label: "Fond", default: "#f6f3ee" },
    bending: 8e-6,
    thickness: 0.3,
    friction: 0.35,
  },
  {
    id: "satin",
    name: "Satin de soie",
    family: "Chaîne et trame",
    structure: "Satin 5 lisses",
    composition: "100 % soie",
    weight: 90,
    stretch: { warp: 1, weft: 3 },
    drape: "fluide",
    pattern: "satin",
    tile: 0.01,
    roughness: 0.38,
    sheen: 0.8,
    sheenRoughness: 0.25,
    normalStrength: 0.25,
    defaultColor: "#6b1f2a",
    bending: 2e-6,
    thickness: 0.2,
    friction: 0.15,
  },
  {
    id: "velvet",
    name: "Velours",
    family: "Velours",
    structure: "Velours ras",
    composition: "82 % coton, 18 % modal",
    weight: 280,
    stretch: { warp: 2, weft: 4 },
    drape: "fluide",
    pattern: "velvet",
    tile: 0.05,
    roughness: 0.95,
    sheen: 1,
    sheenRoughness: 0.38,
    normalStrength: 0.35,
    defaultColor: "#3d2a5c",
    bending: 2.5e-5,
    thickness: 1.5,
    friction: 0.6,
  },
];

/** Id of the user's own textile (customTextile). */
export const CUSTOM_TEXTILE = "custom";

/** What a textile looks like: the fields of the procedural material, taken from a textile of the library. */
const LOOK = ["pattern", "tile", "roughness", "sheen", "sheenRoughness", "normalStrength", "secondary"] as const;

/**
 * The user's own textile: every field of the technical sheet is theirs to set; its look is
 * that of a textile of the library (`look`, its id), in their colours. It starts as a copy of
 * the first one.
 */
export function customTextile(from: Textile = TEXTILES[0]): Textile & { look: string; savedId?: string } {
  return { ...from, id: CUSTOM_TEXTILE, name: "Tissu sur mesure", look: from.id };
}

/** The same textile with the look of another one of the library. */
export function withLook<T extends Textile>(textile: T, look: string): T & { look: string } {
  const from = TEXTILES.find((t) => t.id === look) ?? TEXTILES[0];
  const next = { ...textile, look: from.id } as T & { look: string };
  for (const k of LOOK) (next as unknown as Record<string, unknown>)[k] = from[k];
  return next;
}

/** How a textile hangs, from its bending rigidity (N·m): the library's own words for it. */
export const drapeOf = (bending: number): Textile["drape"] => (bending < 3e-6 ? "fluide" : bending < 1.2e-5 ? "souple" : bending < 4e-5 ? "structuré" : "rigide");

/**
 * The numbers of a textile the user sets on their own (the mechanics the cloth is simulated
 * with): range and unit as shown. The bending rigidity spans three decades: set by its exponent.
 */
export const TEXTILE_FIELDS = {
  weight: { label: "Grammage", min: 40, max: 800, step: 5, unit: "g/m²" },
  thickness: { label: "Épaisseur", min: 0.1, max: 4, step: 0.05, unit: "mm" },
  bending: { label: "Rigidité en flexion", min: 0.5e-6, max: 300e-6, unit: "µN·m" },
  warp: { label: "Élasticité chaîne (colonne)", min: 0, max: 60, step: 1, unit: "%" },
  weft: { label: "Élasticité trame (rangée)", min: 0, max: 60, step: 1, unit: "%" },
  friction: { label: "Frottement sur le corps", min: 0.1, max: 1, step: 0.05, unit: "" },
} as const;

export const PALETTE: { name: string; hex: string }[] = [
  { name: "Blanc cassé", hex: "#f2efe8" },
  { name: "Gris chiné", hex: "#9b9a97" },
  { name: "Noir", hex: "#1d1d1f" },
  { name: "Marine", hex: "#1f2f4f" },
  { name: "Bleu ciel", hex: "#9cc0de" },
  { name: "Sauge", hex: "#8a9a7b" },
  { name: "Moutarde", hex: "#d0a23a" },
  { name: "Terracotta", hex: "#c0643e" },
  { name: "Bordeaux", hex: "#6b1f2a" },
  { name: "Rose poudré", hex: "#e3b7b0" },
];

// --- In the language of the page (lib/i18n) -------------------------------------------------
// The library is written in French (what the assistant is told, and what is kept); shown, it
// follows the language of the page.

const TEXT: Record<string, { en: [string, string, string]; es: [string, string, string]; de: [string, string, string] }> = {
  jersey: { en: ["Cotton jersey", "Single jersey", "100 % combed cotton"], es: ["Punto de algodón", "Punto liso", "100 % algodón peinado"], de: ["Baumwolljersey", "Single Jersey", "100 % gekämmte Baumwolle"] },
  breton: { en: ["Breton stripe", "Yarn-dyed striped jersey", "100 % cotton"], es: ["Marinera", "Punto de rayas teñido en hilo", "100 % algodón"], de: ["Bretonischer Streifen", "Garngefärbter Streifenjersey", "100 % Baumwolle"] },
  pique: { en: ["Piqué", "Honeycomb piqué", "100 % cotton"], es: ["Piqué", "Piqué nido de abeja", "100 % algodón"], de: ["Piqué", "Waben-Piqué", "100 % Baumwolle"] },
  rib: { en: ["2×2 rib", "2×2 rib knit", "95 % cotton, 5 % elastane"], es: ["Canalé 2×2", "Punto canalé 2×2", "95 % algodón, 5 % elastano"], de: ["Rippe 2×2", "Rippstrick 2×2", "95 % Baumwolle, 5 % Elasthan"] },
  wool: { en: ["Chunky knit", "Gauge 5 jersey", "100 % merino wool"], es: ["Punto grueso", "Punto liso galga 5", "100 % lana merino"], de: ["Grobstrick", "Jersey Feinheit 5", "100 % Merinowolle"] },
  linen: { en: ["Washed linen", "Plain weave", "100 % linen"], es: ["Lino lavado", "Tafetán", "100 % lino"], de: ["Gewaschenes Leinen", "Leinwandbindung", "100 % Leinen"] },
  denim: { en: ["Denim", "3/1 twill", "100 % cotton"], es: ["Denim", "Sarga 3/1", "100 % algodón"], de: ["Denim", "Köper 3/1", "100 % Baumwolle"] },
  gingham: { en: ["Gingham", "Woven check plain weave", "100 % cotton"], es: ["Vichy", "Tafetán de cuadros tejidos", "100 % algodón"], de: ["Vichy-Karo", "Garngefärbte Karo-Leinwand", "100 % Baumwolle"] },
  satin: { en: ["Silk satin", "5-harness satin", "100 % silk"], es: ["Raso de seda", "Raso de 5 lizos", "100 % seda"], de: ["Seidensatin", "5-bindiger Satin", "100 % Seide"] },
  velvet: { en: ["Velvet", "Short-pile velvet", "82 % cotton, 18 % modal"], es: ["Terciopelo", "Terciopelo de pelo corto", "82 % algodón, 18 % modal"], de: ["Samt", "Kurzflorsamt", "82 % Baumwolle, 18 % Modal"] },
};
const SECONDARY: Record<string, { en: string; es: string; de: string }> = { Fond: { en: "Background", es: "Fondo", de: "Grund" }, Trame: { en: "Weft", es: "Trama", de: "Schuss" } };
for (const t of TEXTILES) {
  const x = TEXT[t.id];
  if (!x) continue;
  localized(t, { en: { name: x.en[0], structure: x.en[1], composition: x.en[2] }, es: { name: x.es[0], structure: x.es[1], composition: x.es[2] }, de: { name: x.de[0], structure: x.de[1], composition: x.de[2] } });
  if (t.secondary && SECONDARY[t.secondary.label]) localized(t.secondary, { en: { label: SECONDARY[t.secondary.label].en }, es: { label: SECONDARY[t.secondary.label].es }, de: { label: SECONDARY[t.secondary.label].de } });
}

const FIELD_TEXT: Record<keyof typeof TEXTILE_FIELDS, { en: string; es: string; de: string }> = {
  weight: { en: "Weight", es: "Gramaje", de: "Gewicht" },
  thickness: { en: "Thickness", es: "Grosor", de: "Dicke" },
  bending: { en: "Bending rigidity", es: "Rigidez a la flexión", de: "Biegesteifigkeit" },
  warp: { en: "Warp stretch (wale)", es: "Elasticidad de urdimbre (columna)", de: "Dehnung Kette (Stäbchen)" },
  weft: { en: "Weft stretch (course)", es: "Elasticidad de trama (pasada)", de: "Dehnung Schuss (Reihe)" },
  friction: { en: "Friction on the body", es: "Fricción sobre el cuerpo", de: "Reibung am Körper" },
};
for (const [key, text] of Object.entries(FIELD_TEXT)) localized(TEXTILE_FIELDS[key as keyof typeof TEXTILE_FIELDS] as { label: string }, { en: { label: text.en }, es: { label: text.es }, de: { label: text.de } });

const COLOURS: Record<string, { en: string; es: string; de: string }> = {
  "Blanc cassé": { en: "Off-white", es: "Blanco roto", de: "Naturweiß" },
  "Gris chiné": { en: "Heather grey", es: "Gris jaspeado", de: "Grau meliert" },
  Noir: { en: "Black", es: "Negro", de: "Schwarz" },
  Marine: { en: "Navy", es: "Azul marino", de: "Marine" },
  "Bleu ciel": { en: "Sky blue", es: "Azul cielo", de: "Himmelblau" },
  Sauge: { en: "Sage", es: "Salvia", de: "Salbei" },
  Moutarde: { en: "Mustard", es: "Mostaza", de: "Senf" },
  Terracotta: { en: "Terracotta", es: "Terracota", de: "Terrakotta" },
  Bordeaux: { en: "Burgundy", es: "Burdeos", de: "Bordeaux" },
  "Rose poudré": { en: "Dusty pink", es: "Rosa empolvado", de: "Altrosa" },
};
for (const p of PALETTE) if (COLOURS[p.name]) localized(p, { en: { name: COLOURS[p.name].en }, es: { name: COLOURS[p.name].es }, de: { name: COLOURS[p.name].de } });

const WORDS: Record<string, { en: string; es: string; de: string }> = {
  Maille: { en: "Knit", es: "Punto", de: "Strick" },
  "Chaîne et trame": { en: "Woven", es: "Tejido plano", de: "Webware" },
  Velours: { en: "Velvet", es: "Terciopelo", de: "Samt" },
  fluide: { en: "fluid", es: "fluida", de: "fließend" },
  souple: { en: "supple", es: "flexible", de: "geschmeidig" },
  structuré: { en: "structured", es: "estructurada", de: "strukturiert" },
  rigide: { en: "stiff", es: "rígida", de: "steif" },
  "Tissu sur mesure": { en: "Custom fabric", es: "Tela a medida", de: "Eigener Stoff" },
};
/** A family, a drape (the library's own words, in French) or the custom textile's name, in the language of the page. */
export const textileWord = (french: string) => lookup(french, WORDS);
