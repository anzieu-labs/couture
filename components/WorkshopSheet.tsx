"use client";

import type { BodyMeasurement } from "@/lib/avatar/measure";
import { messages, plural } from "@/lib/i18n";
import { termIn } from "@/lib/i18n/terms";
import type { GarmentDef, GarmentParams } from "@/lib/pattern/garments";
import type { FreePattern } from "@/lib/pattern/free";
import type { Belt, Clasp, PatternEdits, Pocket } from "@/lib/pattern/types";
import type { Filling } from "@/lib/textiles/fillings";
import type { TextileColors } from "@/lib/textiles/generate";
import type { EmbroideryShown } from "./EmbroideryPanel";
import { useUnits } from "./hooks/useSettings";
import { useLanguage } from "./hooks/useT";

const T = messages({
  fr: {
    title: "Ce qui est choisi",
    fabric: "Tissu",
    filling: "Rembourrage",
    body: "Corps",
    bwh: "poitrine, taille, hanches",
    cut: "Coupe",
    pattern: "Patron",
    pieces: (n: number) => `${n} ${plural(n, "pièce", "pièces")}`,
    moved: (n: number) => `${n} ${plural(n, "point déplacé", "points déplacés")}`,
    extras: "Ajouts",
    pockets: (n: number) => `${n} ${plural(n, "poche", "poches")}`,
    clasps: (n: number) => `${n} ${plural(n, "fermoir", "fermoirs")}`,
    belts: (n: number) => `${n} ${plural(n, "ceinture", "ceintures")}`,
    width: "Laize",
    embroidery: "Broderie",
    embroideryImage: "Image importée",
    auto: "auto",
  },
  en: {
    title: "What is chosen",
    fabric: "Fabric",
    filling: "Filling",
    body: "Body",
    bwh: "bust, waist, hips",
    cut: "Cut",
    pattern: "Pattern",
    pieces: (n: number) => `${n} ${plural(n, "piece", "pieces")}`,
    moved: (n: number) => `${n} ${plural(n, "point moved", "points moved")}`,
    extras: "Added",
    pockets: (n: number) => `${n} ${plural(n, "pocket", "pockets")}`,
    clasps: (n: number) => `${n} ${plural(n, "clasp", "clasps")}`,
    belts: (n: number) => `${n} ${plural(n, "belt", "belts")}`,
    width: "Fabric width",
    embroidery: "Embroidery",
    embroideryImage: "Imported image",
    auto: "auto",
  },
  es: {
    title: "Lo elegido",
    fabric: "Tejido",
    filling: "Relleno",
    body: "Cuerpo",
    bwh: "pecho, cintura, cadera",
    cut: "Corte",
    pattern: "Patrón",
    pieces: (n: number) => `${n} ${plural(n, "pieza", "piezas")}`,
    moved: (n: number) => `${n} ${plural(n, "punto movido", "puntos movidos")}`,
    extras: "Añadidos",
    pockets: (n: number) => `${n} ${plural(n, "bolsillo", "bolsillos")}`,
    clasps: (n: number) => `${n} ${plural(n, "cierre", "cierres")}`,
    belts: (n: number) => `${n} ${plural(n, "cinturón", "cinturones")}`,
    width: "Ancho de tela",
    embroidery: "Bordado",
    embroideryImage: "Imagen importada",
    auto: "auto",
  },
  de: {
    title: "Was gewählt ist",
    fabric: "Stoff",
    filling: "Füllung",
    body: "Figur",
    bwh: "Brust, Taille, Hüfte",
    cut: "Schnitt",
    pattern: "Schnittmuster",
    pieces: (n: number) => `${n} ${plural(n, "Teil", "Teile")}`,
    moved: (n: number) => `${n} ${plural(n, "Punkt verschoben", "Punkte verschoben")}`,
    extras: "Hinzugefügt",
    pockets: (n: number) => `${n} ${plural(n, "Tasche", "Taschen")}`,
    clasps: (n: number) => `${n} ${plural(n, "Verschluss", "Verschlüsse")}`,
    belts: (n: number) => `${n} ${plural(n, "Gummizug", "Gummizüge")}`,
    width: "Stoffbreite",
    embroidery: "Stickerei",
    embroideryImage: "Importiertes Bild",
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
  /** The width of the fabric (cm). */
  width: number;
  /** The embroidery on the garment (null: none). */
  embroidery: EmbroideryShown | null;
}

/** A file's name as a person would read it: without its extension, and none when it is only a code (a camera's or a generated one). */
export function readableName(file: string): string | null {
  const name = file.replace(/\.[a-z0-9]+$/i, "");
  return /^[0-9a-f]{8}-[0-9a-f]{4}-|^(img|dsc|pxl)[_-]?\d[\w-]*$|^(image|gemini_generated_image)[_-][\w-]+$/i.test(name) ? null : name;
}

/**
 * Everything chosen for the garment, under its name beside the 3D view, as the caption of a
 * fashion plate: the fabric and its colours, the body, the cut as set, what was added.
 */
export function WorkshopSheet({ garment, params, free, edits, clasps, belts, pockets, fabric, colors, filling, body, width, embroidery }: Props) {
  const language = useLanguage();
  const t = T[language];
  const units = useUnits();
  const moved = Object.keys(edits).length;
  const extras = [pockets.length && t.pockets(pockets.length), clasps.length && t.clasps(clasps.length), belts.length && t.belts(belts.length)].filter(Boolean).join(" · ");
  const cut = free
    ? []
    : garment.params.map((spec) => {
        const v = params[spec.key] ?? garment.defaults[spec.key];
        const value = spec.auto && v <= 0 ? t.auto : spec.unit ? `${v} ${spec.unit}` : units.length(v, 0);
        return { label: termIn(spec.label, language), value };
      });
  const row = "grid grid-cols-[88px_1fr] gap-3 border-t border-line/80 py-2";
  const label = "pt-px text-[10px] font-semibold uppercase tracking-[0.14em] text-muted";
  return (
    <section aria-label={t.title} className="mt-6 text-xs leading-relaxed text-[#4a443d]">
      <div className={row}>
        <span className={label}>{t.fabric}</span>
        <span className="flex items-center gap-2">
          <span className="flex shrink-0" aria-hidden>
            <span className="size-3 rounded-full border border-black/10" style={{ background: colors.primary }} />
            {colors.secondary && <span className="-ml-1 size-3 rounded-full border border-black/10" style={{ background: colors.secondary }} />}
          </span>
          {fabric}
        </span>
      </div>
      {filling && (
        <div className={row}>
          <span className={label}>{t.filling}</span>
          <span>{filling.name}</span>
        </div>
      )}
      {body && (
        <div className={row}>
          <span className={label}>{t.body}</span>
          <span>
            {units.length(body.stature, 0)} · {[body.bust, body.waist, body.hips].map((m) => units.number(m, 0)).join(" / ")} <span className="text-muted">({t.bwh})</span>
          </span>
        </div>
      )}
      {free ? (
        <div className={row}>
          <span className={label}>{t.pattern}</span>
          <span>{t.pieces(free.pieces.length)}</span>
        </div>
      ) : (
        cut.length > 0 && (
          <div className={row}>
            <span className={label}>{t.cut}</span>
            <span className="flex flex-col">
              {cut.map((c) => (
                <span key={c.label} className="flex justify-between gap-3">
                  <span>{c.label}</span>
                  <span className="whitespace-nowrap tabular-nums text-ink">{c.value}</span>
                </span>
              ))}
              {moved > 0 && <span className="text-muted">{t.moved(moved)}</span>}
            </span>
          </div>
        )
      )}
      {extras && (
        <div className={row}>
          <span className={label}>{t.extras}</span>
          <span>{extras}</span>
        </div>
      )}
      {embroidery && (
        <div className={row}>
          <span className={label}>{t.embroidery}</span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="flex shrink-0" aria-hidden>
              {embroidery.colors.slice(0, 6).map((c, i) => (
                <span key={i} className={`size-3 rounded-full border border-black/10 ${i ? "-ml-1" : ""}`} style={{ background: c }} />
              ))}
            </span>
            <span className="truncate">{readableName(embroidery.name) ?? t.embroideryImage}</span>
            <span className="shrink-0 text-muted">{units.length(embroidery.size / 10, 0)}</span>
          </span>
        </div>
      )}
      <div className={`${row} border-b`}>
        <span className={label}>{t.width}</span>
        <span>{units.length(width, 0)}</span>
      </div>
    </section>
  );
}
