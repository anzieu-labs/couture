"use client";

import type { BodyMeasurement } from "@/lib/avatar/measure";
import { messages, plural } from "@/lib/i18n";
import { termIn } from "@/lib/i18n/terms";
import { isWorn, type GarmentDef, type GarmentParams } from "@/lib/pattern/garments";
import { gradedValue } from "@/lib/pattern/grade";
import type { FreePattern } from "@/lib/pattern/free";
import type { Belt, BodyMeasures, Clasp, FastenerKind, PatternEdits, Pocket } from "@/lib/pattern/types";
import { miniAllowances } from "@/lib/pattern/export";
import { suppliesTitle } from "@/lib/pattern/supplies";
import type { Filling } from "@/lib/textiles/fillings";
import type { TextileColors } from "@/lib/textiles/generate";
import type { EmbroideryShown } from "./EmbroideryPanel";
import { useUnits } from "./hooks/useSettings";
import { useLanguage } from "./hooks/useT";
import { useSupplies, type SuppliesInput } from "./Supplies";

const T = messages({
  fr: {
    title: "Ce qui est choisi",
    body: "Mensurations",
    stature: "Stature",
    bwh: "Poitrine, taille, hanches",
    cut: "Coupe",
    extras: "Ajouts",
    pockets: (n: number) => `${n} ${plural(n, "poche", "poches")}`,
    clasps: (n: number) => `${n} ${plural(n, "fermoir", "fermoirs")}`,
    rows: { button: (n: number) => `${n} ${plural(n, "rangée de boutons", "rangées de boutons")}`, snap: (n: number) => `${n} ${plural(n, "rangée de pressions", "rangées de pressions")}`, zip: (n: number) => `${n} ${plural(n, "fermeture à glissière", "fermetures à glissière")}` },
    belts: (n: number) => `${n} ${plural(n, "ceinture", "ceintures")}`,
    embroidery: "Broderie",
    embroideryImage: "Image importée",
    piecesCut: "Pièces",
    mini: "Mini patron",
    moved: "Points déplacés",
    pattern: "Patron",
    seams: "Marges de couture",
    hems: "Ourlets",
    auto: "auto",
  },
  en: {
    title: "What is chosen",
    body: "Measurements",
    stature: "Height",
    bwh: "Bust, waist, hips",
    cut: "Cut",
    extras: "Added",
    pockets: (n: number) => `${n} ${plural(n, "pocket", "pockets")}`,
    clasps: (n: number) => `${n} ${plural(n, "clasp", "clasps")}`,
    rows: { button: (n: number) => `${n} ${plural(n, "row of buttons", "rows of buttons")}`, snap: (n: number) => `${n} ${plural(n, "row of snaps", "rows of snaps")}`, zip: (n: number) => `${n} ${plural(n, "zip", "zips")}` },
    belts: (n: number) => `${n} ${plural(n, "belt", "belts")}`,
    embroidery: "Embroidery",
    embroideryImage: "Imported image",
    piecesCut: "Pieces",
    mini: "Mini pattern",
    moved: "Points moved",
    pattern: "Pattern",
    seams: "Seam allowances",
    hems: "Hems",
    auto: "auto",
  },
  es: {
    title: "Lo elegido",
    body: "Medidas",
    stature: "Estatura",
    bwh: "Pecho, cintura, cadera",
    cut: "Corte",
    extras: "Añadidos",
    pockets: (n: number) => `${n} ${plural(n, "bolsillo", "bolsillos")}`,
    clasps: (n: number) => `${n} ${plural(n, "cierre", "cierres")}`,
    rows: { button: (n: number) => `${n} ${plural(n, "fila de botones", "filas de botones")}`, snap: (n: number) => `${n} ${plural(n, "fila de automáticos", "filas de automáticos")}`, zip: (n: number) => `${n} ${plural(n, "cremallera", "cremalleras")}` },
    belts: (n: number) => `${n} ${plural(n, "cinturón", "cinturones")}`,
    embroidery: "Bordado",
    embroideryImage: "Imagen importada",
    piecesCut: "Piezas",
    mini: "Minipatrón",
    moved: "Puntos movidos",
    pattern: "Patrón",
    seams: "Márgenes de costura",
    hems: "Dobladillos",
    auto: "auto",
  },
  de: {
    title: "Was gewählt ist",
    body: "Körpermaße",
    stature: "Körpergröße",
    bwh: "Brust, Taille, Hüfte",
    cut: "Schnitt",
    extras: "Hinzugefügt",
    pockets: (n: number) => `${n} ${plural(n, "Tasche", "Taschen")}`,
    clasps: (n: number) => `${n} ${plural(n, "Verschluss", "Verschlüsse")}`,
    rows: { button: (n: number) => `${n} ${plural(n, "Knopfleiste", "Knopfleisten")}`, snap: (n: number) => `${n} ${plural(n, "Druckknopfleiste", "Druckknopfleisten")}`, zip: (n: number) => `${n} ${plural(n, "Reißverschluss", "Reißverschlüsse")}` },
    belts: (n: number) => `${n} ${plural(n, "Gummizug", "Gummizüge")}`,
    embroidery: "Stickerei",
    embroideryImage: "Importiertes Bild",
    piecesCut: "Teile",
    mini: "Mini-Schnitt",
    moved: "Verschobene Punkte",
    pattern: "Schnittmuster",
    seams: "Nahtzugaben",
    hems: "Säume",
    auto: "auto",
  },
});

interface Props {
  garment: GarmentDef;
  params: GarmentParams;
  /** The drawing worn (null: a garment of the catalogue). */
  free: FreePattern | null;
  edits: PatternEdits;
  clasps: readonly Clasp[];
  belts: readonly Belt[];
  pockets: readonly Pocket[];
  fabric: string;
  colors: TextileColors;
  /** What a thing that is not worn is filled with (null: it is worn, or not filled). */
  filling: Filling | null;
  /** The body, for a garment that is worn. */
  body: BodyMeasurement | null;
  /** What the pieces, the allowances and the supplies are told from (Supplies.tsx). */
  supplies: Omit<SuppliesInput, "filling" | "embroidery">;
  /** The embroidery on the garment (null: none). */
  embroidery: EmbroideryShown | null;
  /** The garment's measurements drafted on (lib/pattern/grade.ts): on a child, its lengths are shown graded. */
  measures?: BodyMeasures | null;
}

/** A file's name as a person would read it: without its extension, and none when it is only a code (a camera's or a generated one). */
export function readableName(file: string): string | null {
  const name = file.replace(/\.[a-z0-9]+$/i, "");
  return /^[0-9a-f]{8}-[0-9a-f]{4}-|^(img|dsc|pxl)[_-]?\d[\w-]*$|^(image|gemini_generated_image)[_-][\w-]+$/i.test(name) ? null : name;
}

/** Round samples of colours, side by side. */
function Swatches({ colors }: { colors: string[] }) {
  return (
    <span className="mr-2 inline-flex align-[-1px]" aria-hidden>
      {colors.map((c, i) => (
        <span key={i} className={`size-3 rounded-full border border-black/10 ${i ? "-ml-1" : ""}`} style={{ background: c }} />
      ))}
    </span>
  );
}

/** One line of the sheet, the same for all: what it is on the left, how much on the right, what to know of it below. */
interface Line {
  label: string;
  value: string;
  detail?: string;
  swatches?: string[];
}

function Group({ title, lines }: { title: string; lines: Line[] }) {
  if (!lines.length) return null;
  return (
    <div className="border-t border-line py-2.5">
      <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">{title}</h3>
      <dl className="mt-1 space-y-0.5">
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[1fr_auto] gap-x-4">
            <dt>
              {l.swatches && <Swatches colors={l.swatches} />}
              {l.label}
            </dt>
            <dd className="max-w-36 truncate text-right font-medium tabular-nums text-ink">{l.value}</dd>
            {l.detail && <dd className="col-span-2 text-[11px] leading-snug text-muted">{l.detail}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * Everything chosen for the garment, under its name beside the 3D view, as the back of a pattern
 * envelope: what to buy to sew it, the cut as set, the pattern, the body. Every line reads the same way.
 */
export function WorkshopSheet({ garment, params, free, edits, clasps, belts, pockets, fabric, colors, filling, body, supplies: input, embroidery, measures = null }: Props) {
  const language = useLanguage();
  const t = T[language];
  const units = useUnits();
  const { pattern, cutting, reduce } = input;
  const supplies = useSupplies({ ...input, filling, embroidery: embroidery?.colors.length ?? 0 });
  const cloth = { label: fabric, swatches: [colors.primary, ...(colors.secondary ? [colors.secondary] : [])] };
  // The fabric is told even while there is no pattern to cut in it.
  const toBuy: Line[] = supplies.length
    ? supplies.map((s) => ({
        label: s.label,
        value: s.quantity,
        detail: s.detail,
        ...(s.kind === "fabric" ? cloth : s.kind === "embroidery" && embroidery ? { swatches: embroidery.colors.slice(0, 6) } : null),
      }))
    : [{ ...cloth, value: "—" }];

  const cut: Line[] = free
    ? []
    : garment.params.map((spec) => {
        const v = params[spec.key] ?? garment.defaults[spec.key];
        const value = spec.choices ? (spec.choices[Math.round(v)] ?? "") : spec.auto && v <= 0 ? t.auto : spec.unit ? `${v} ${spec.unit}` : units.length(gradedValue(spec, v, isWorn(garment) ? measures : null), v % 1 ? 1 : 0);
        return { label: termIn(spec.label, language), value };
      });
  const moved = Object.keys(edits).length;
  if (moved) cut.push({ label: t.moved, value: String(moved) });

  // Pieces as cut: a piece listed twice for the simulation is one piece cut ×2.
  const counts = new Map<string, number>();
  for (const p of pattern?.pieces ?? []) counts.set(termIn(p.name, language), (counts.get(termIn(p.name, language)) ?? 0) + 1);
  const count = (kind?: FastenerKind) => clasps.filter((c) => c.row?.kind === kind).length;
  const rows = (["button", "snap", "zip"] as const).map((kind) => count(kind) && t.rows[kind](count(kind)));
  const extras = [pockets.length && t.pockets(pockets.length), count() && t.clasps(count()), ...rows, belts.length && t.belts(belts.length)].filter((x): x is string => !!x);
  const allowances = miniAllowances(cutting.allowances, reduce);
  const drawn: Line[] = [
    ...(counts.size ? [{ label: t.piecesCut, value: String(pattern!.pieces.length), detail: [...counts].map(([name, n]) => (n > 1 ? `${name} ×${n}` : name)).join(", ") }] : []),
    ...(extras.length === 1 ? [{ label: t.extras, value: extras[0] }] : extras.length ? [{ label: t.extras, value: String(pockets.length + clasps.length + belts.length), detail: extras.join(", ") }] : []),
    ...(embroidery ? [{ label: t.embroidery, value: units.length(embroidery.size / 10, 0), detail: readableName(embroidery.name) ?? t.embroideryImage }] : []),
    { label: t.seams, value: units.length(allowances.seam) },
    { label: t.hems, value: units.length(allowances.hem) },
    ...(reduce > 1 ? [{ label: t.mini, value: `÷ ${reduce}` }] : []),
  ];

  const worn: Line[] = body
    ? [
        { label: t.stature, value: units.length(body.stature, 0) },
        { label: t.bwh, value: [body.bust, body.waist, body.hips].map((m) => units.number(m, 0)).join(" / ") },
      ]
    : [];
  return (
    <section aria-label={t.title} className="mt-5 border-b border-line text-xs leading-relaxed text-[#4a443d]">
      <Group title={suppliesTitle()} lines={toBuy} />
      <Group title={t.cut} lines={cut} />
      <Group title={t.pattern} lines={drawn} />
      <Group title={t.body} lines={worn} />
    </section>
  );
}
