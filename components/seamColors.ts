import { localized } from "@/lib/i18n";
import { seamKinds, type Pattern } from "@/lib/pattern/types";

/** Seam colours and legend labels, by seam kind (seam id without its "+" / "-" side). */
const SEAM_STYLES: Record<string, { color: string; label: string }> = {
  shoulder: { color: "#c0643e", label: "Épaules" },
  side: { color: "#3f7cac", label: "Côtés" },
  armFront: { color: "#8a6bb8", label: "Emmanchures" },
  armBack: { color: "#8a6bb8", label: "Emmanchures" },
  underarm: { color: "#4f9a6a", label: "Dessous de bras" },
  neckFront: { color: "#c49a2c", label: "Encolure" },
  neckBack: { color: "#c49a2c", label: "Encolure" },
  hood: { color: "#3f9a96", label: "Milieu de capuche" },
  // Trousers' (lib/pattern/trousers.ts).
  inseam: { color: "#4f9a6a", label: "Entrejambes" },
  crotchFront: { color: "#c0643e", label: "Fourche" },
  crotchBack: { color: "#c0643e", label: "Fourche" },
  ...Object.fromEntries(["frontDart1", "frontDart2", "backDart1", "backDart2"].map((dart) => [dart, { color: "#6b7f2a", label: "Pinces" }])),
  // Those put on in the 2D editor (lib/pattern/shaping.ts openPattern: "dart·3", "pleat·1").
  dart: { color: "#6b7f2a", label: "Pinces" },
  pleat: { color: "#b0527a", label: "Plis" },
  // A cushion's (lib/pattern/cushion.ts), with its sides.
  top: { color: "#c0643e", label: "Haut" },
  bottom: { color: "#4f9a6a", label: "Bas" },
  // A waist bag's (lib/pattern/bag.ts).
  gussetFront: { color: "#3f7cac", label: "Soufflet" },
  gussetBack: { color: "#3f7cac", label: "Soufflet" },
  bandFront: { color: "#8a6bb8", label: "Bande de fermeture" },
  bandBack: { color: "#8a6bb8", label: "Bande de fermeture" },
  zip: { color: "#c49a2c", label: "Fermeture à glissière" },
  endLow: { color: "#c0643e", label: "Bouts (sangle prise dedans)" },
  endHigh: { color: "#c0643e", label: "Bouts (sangle prise dedans)" },
  // A tote's (lib/pattern/tote.ts).
  ...Object.fromEntries(["bottomFront", "bottomBack", "sideFront", "sideBack"].map((kind) => [kind, { color: "#3f7cac", label: "Soufflet" }])),
  handleFront: { color: "#c0643e", label: "Anses" },
  handleBack: { color: "#c0643e", label: "Anses" },
  // A dog's garments (lib/pattern/dog.ts).
  dogSideBack: { color: "#3f7cac", label: "Côtés" },
  dogSideFront: { color: "#3f7cac", label: "Côtés" },
  dogArmhole: { color: "#8a6bb8", label: "Emmanchures" },
  dogUnderarm: { color: "#4f9a6a", label: "Dessous de bras" },
  dogNape: { color: "#c0643e", label: "Nuque" },
  // A rib band sewn on as a piece (lib/pattern/finish.ts withRibBands): to its edge, and its ends together.
  rib: { color: "#3f9a96", label: "Bord-côte" },
  ribEnd: { color: "#3f9a96", label: "Bord-côte" },
};

/** Colours of the seams that have no name of their own (a drawn pattern's: "shoulder·1", "e12·4"). */
const OTHER = ["#c0643e", "#3f7cac", "#8a6bb8", "#4f9a6a", "#c49a2c", "#3f9a96", "#b0527a", "#6b7f2a"];

export function seamColor(kind: string | undefined): string | null {
  if (!kind) return null;
  const numbered = kind.match(/^(.*)·(\d+)$/);
  if (!numbered) return SEAM_STYLES[kind]?.color ?? null;
  return SEAM_STYLES[numbered[1]]?.color ?? OTHER[(Number(numbered[2]) - 1) % OTHER.length];
}

/** Colour of an edge of a pattern piece, from the seam it belongs to. */
export function edgeColorer(pattern: Pattern): (piece: string, edge: string) => string | null {
  const kinds = seamKinds(pattern);
  return (piece, edge) => seamColor(kinds.get(`${piece}/${edge}`));
}

/** Legend entries for the seams of a pattern (one per label). */
export function seamLegend(pattern: Pattern): { color: string; label: string }[] {
  const seen = new Map<string, string>();
  for (const s of pattern.seams) {
    // Numbered seams ("dart·3", a dog sweater's "dogArmhole·2") under their kind.
    const style = SEAM_STYLES[s.id.replace(/[+-]$/, "").replace(/·\d+$/, "")];
    if (style && !seen.has(style.label)) seen.set(style.label, style.color);
  }
  return [...seen].map(([label, color]) => ({ label, color }));
}

// In the language of the page (lib/i18n).
const LABELS: Record<string, { en: string; es: string; de: string }> = {
  Épaules: { en: "Shoulders", es: "Hombros", de: "Schultern" },
  Nuque: { en: "Nape", es: "Nuca", de: "Nacken" },
  Côtés: { en: "Sides", es: "Costados", de: "Seiten" },
  Emmanchures: { en: "Armholes", es: "Sisas", de: "Armlöcher" },
  "Dessous de bras": { en: "Underarms", es: "Bajo del brazo", de: "Unterarme" },
  Encolure: { en: "Neckline", es: "Escote", de: "Halsausschnitt" },
  "Bord-côte": { en: "Rib band", es: "Canalé", de: "Bündchen" },
  "Milieu de capuche": { en: "Hood centre", es: "Centro de la capucha", de: "Kapuzenmitte" },
  Entrejambes: { en: "Inseams", es: "Entrepiernas", de: "Innere Beinnähte" },
  Fourche: { en: "Crotch", es: "Tiro", de: "Schritt" },
  Pinces: { en: "Darts", es: "Pinzas", de: "Abnäher" },
  Plis: { en: "Pleats", es: "Pliegues", de: "Falten" },
  Haut: { en: "Top", es: "Arriba", de: "Oben" },
  Bas: { en: "Bottom", es: "Abajo", de: "Unten" },
  Soufflet: { en: "Gusset", es: "Fuelle", de: "Seitenstreifen" },
  "Bande de fermeture": { en: "Zip band", es: "Banda de cierre", de: "Reißverschlussblende" },
  "Fermeture à glissière": { en: "Zip", es: "Cremallera", de: "Reißverschluss" },
  Anses: { en: "Handles", es: "Asas", de: "Henkel" },
  "Bouts (sangle prise dedans)": { en: "Ends (strap caught in)", es: "Extremos (correa incluida)", de: "Enden (Gurt mitgefasst)" },
};
for (const style of Object.values(SEAM_STYLES)) {
  const t = LABELS[style.label];
  if (t) localized(style, { en: { label: t.en }, es: { label: t.es }, de: { label: t.de } });
}
