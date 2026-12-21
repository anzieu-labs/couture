"use client";

import { useDeferredValue, useMemo } from "react";
import { messages } from "@/lib/i18n";
import { term } from "@/lib/i18n/terms";
import type { ExportOptions } from "@/lib/pattern/export";
import { FABRIC_WIDTH, planMarker, PURCHASE, purchaseLength, type Marker } from "@/lib/pattern/marker";
import type { Pattern } from "@/lib/pattern/types";
import type { Textile } from "@/lib/textiles/catalog";
import { useUnits } from "./hooks/useSettings";
import { useLanguage, useT } from "./hooks/useT";
import { textileName } from "./TextilePicker";
import { RangeField } from "./RangeField";
import { Section } from "./Section";
import { Gloss } from "./Term";

/** The fabric to buy: its width, and whether every piece is laid the same way up (null: as its textile asks). */
export interface FabricChoice {
  width: number;
  oneWay: boolean | null;
}

export const DEFAULT_FABRIC: FabricChoice = { width: FABRIC_WIDTH.default, oneWay: null };

/** Knits and pile shade when a piece is turned head to tail: laid one way unless told otherwise. */
const oneWayByDefault = (t: Textile) => t.family !== "Chaîne et trame";

const list = (names: string[]) => names.map(term).join(", ");

const T = messages({
  fr: {
    plan: "Plan de coupe",
    yardage: "Métrage",
    width: "Laize (largeur du tissu)",
    oneWay: "Toutes les pièces dans le même sens",
    oneWayNote: "(maille, velours, motif orienté)",
    buy: "À acheter",
    foldedCaption: "Pli du tissu en haut, lisières en bas",
    flatCaption: "Lisières en haut et en bas",
    missing: (names: string) => `${names} : trop grand pour cette laize, même en travers. À couper en plusieurs morceaux ; le plan de coupe ne le compte pas.`,
    folded: "Tissu plié en deux dans la longueur, lisière contre lisière : chaque pièce est coupée dans les deux épaisseurs, les pièces au pli contre le pli.",
    flatFold: "Tissu à plat : pour couper une pièce au pli, repliez le tissu sur son milieu (pointillé).",
    flat: "Tissu à plat, sur une seule épaisseur.",
    simplyFolded: (length: string) => `Simplement plié en deux, lisière contre lisière, il en faudrait ${length}.`,
    turned: (names: string) => `${names} : plus large que la laize dans le droit-fil, placé en travers.`,
    grain: (step: string, spare: number) => `Droit-fil parallèle aux lisières ; métrage arrondi aux ${step}, ${spare} % en plus pour le retrait au lavage.`,
  },
  en: {
    plan: "Cutting layout",
    yardage: "Yardage",
    width: "Fabric width",
    oneWay: "All pieces in the same direction",
    oneWayNote: "(knit, velvet, directional print)",
    buy: "To buy",
    foldedCaption: "Fabric fold at the top, selvedges at the bottom",
    flatCaption: "Selvedges at the top and bottom",
    missing: (names: string) => `${names}: too large for this width, even crosswise. Cut it in several parts; the cutting layout does not count it.`,
    folded: "Fabric folded in half lengthwise, selvedge to selvedge: each piece is cut through both layers, pieces on the fold against the fold.",
    flatFold: "Flat fabric: to cut a piece on the fold, fold the fabric along its middle (dotted line).",
    flat: "Flat fabric, single layer.",
    simplyFolded: (length: string) => `Simply folded in half, selvedge to selvedge, it would take ${length}.`,
    turned: (names: string) => `${names}: wider than the fabric on the straight grain, placed crosswise.`,
    grain: (step: string, spare: number) => `Straight grain parallel to the selvedges; yardage rounded up to ${step}, plus ${spare} % for shrinkage in the wash.`,
  },
  es: {
    plan: "Plano de corte",
    yardage: "Metraje",
    width: "Ancho de la tela",
    oneWay: "Todas las piezas en el mismo sentido",
    oneWayNote: "(punto, terciopelo, estampado con dirección)",
    buy: "Que comprar",
    foldedCaption: "Doblez de la tela arriba, orillos abajo",
    flatCaption: "Orillos arriba y abajo",
    missing: (names: string) => `${names}: demasiado grande para este ancho, incluso al través. Hay que cortarlo en varias partes; el plano de corte no lo cuenta.`,
    folded: "Tela doblada por la mitad a lo largo, orillo con orillo: cada pieza se corta en las dos capas, las piezas al doblez contra el doblez.",
    flatFold: "Tela extendida: para cortar una pieza al doblez, dobla la tela por su centro (línea de puntos).",
    flat: "Tela extendida, en una sola capa.",
    simplyFolded: (length: string) => `Simplemente doblada por la mitad, orillo con orillo, harían falta ${length}.`,
    turned: (names: string) => `${names}: más ancho que la tela al hilo, colocado al través.`,
    grain: (step: string, spare: number) => `Hilo recto paralelo a los orillos; metraje redondeado a ${step}, un ${spare} % más para el encogimiento al lavar.`,
  },
  de: {
    plan: "Zuschnittplan",
    yardage: "Stoffverbrauch",
    width: "Stoffbreite",
    oneWay: "Alle Teile in dieselbe Richtung",
    oneWayNote: "(Strick, Samt, Richtungsdruck)",
    buy: "Zu kaufen",
    foldedCaption: "Stoffbruch oben, Webkanten unten",
    flatCaption: "Webkanten oben und unten",
    missing: (names: string) => `${names}: zu groß für diese Breite, selbst quer. Schneiden Sie es in mehreren Teilen zu; der Zuschnittplan zählt es nicht mit.`,
    folded: "Stoff der Länge nach halb gefaltet, Webkante auf Webkante: Jedes Teil wird durch beide Lagen geschnitten, Bruchteile an den Bruch.",
    flatFold: "Offener Stoff: Um ein Teil im Bruch zu schneiden, falten Sie den Stoff in der Mitte (gestrichelte Linie).",
    flat: "Offener Stoff, einlagig.",
    simplyFolded: (length: string) => `Einfach halb gefaltet, Webkante auf Webkante, bräuchte er ${length}.`,
    turned: (names: string) => `${names}: auf dem Fadenlauf breiter als der Stoff, quer gelegt.`,
    grain: (step: string, spare: number) => `Fadenlauf parallel zu den Webkanten; Stoffverbrauch aufgerundet auf ${step}, plus ${spare} % für das Einlaufen beim Waschen.`,
  },
});

/** The layout, fabric lying along the page: its length runs to the right, its width down (the fold, when folded, at the top). */
function MarkerSvg({ marker, bought }: { marker: Marker; bought: number }) {
  const length = Math.max(bought, marker.length), width = marker.width;
  const pad = Math.max(length, width) / 80;
  // Text of about 9 px whatever the layout's size: the drawing fits the panel's width, or its own greatest height.
  const font = 9 / Math.min(310 / (length + 2 * pad), 288 / (width + 2 * pad));
  const d = (pts: [number, number][], closed = true) => `M${pts.map(([x, y]) => `${y.toFixed(1)},${x.toFixed(1)}`).join("L")}${closed ? "Z" : ""}`;
  return (
    <svg viewBox={`${-pad} ${-pad} ${length + 2 * pad} ${width + 2 * pad}`} className="max-h-72 w-full" role="img" aria-label={T[useLanguage()].plan}>
      <rect width={length} height={width} fill="var(--color-canvas)" stroke="var(--color-line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      {/* The spare bought beyond the layout. */}
      {length > marker.length && <rect x={marker.length} width={length - marker.length} height={width} fill="var(--color-panel)" opacity={0.7} />}
      {marker.placed.map((p, i) => (
        <path key={i} d={d(p.outline)} fill="white" stroke="var(--color-ink)" strokeWidth={1} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      ))}
      {marker.placed.map((p, i) => p.fold && <path key={i} d={d(p.fold, false)} fill="none" stroke="var(--color-muted)" strokeWidth={1} strokeDasharray="5 2 1 2" vectorEffect="non-scaling-stroke" />)}
      {marker.layout === "folded" && <path d={`M0,0H${length}`} stroke="var(--color-ink)" strokeWidth={2} strokeDasharray="5 2 1 2" vectorEffect="non-scaling-stroke" />}
      {marker.placed.map((p, i) => (
        <text key={i} x={p.label[1]} y={p.label[0]} fontSize={font} textAnchor="middle" dominantBaseline="middle" fill="var(--color-ink)">
          {p.name}
        </text>
      ))}
    </svg>
  );
}

interface Props {
  /** Null while the pattern is drafted, or cannot be cut (its problems are told above). */
  pattern: Pattern | null;
  cutting: ExportOptions;
  textile: Textile;
  fabric: FabricChoice;
  onFabric: (f: FabricChoice) => void;
}

/** The cutting layout of the pattern on the fabric chosen, and the length to buy for it (`complete`: every piece is in it). */
export function useMarker(pattern: Pattern | null, cutting: ExportOptions, textile: Textile, fabric: FabricChoice) {
  const oneWay = fabric.oneWay ?? oneWayByDefault(textile);
  // The layout follows the sliders a moment behind rather than holding them back.
  const drawn = useDeferredValue(pattern), width = useDeferredValue(fabric.width);
  const marker = useMemo(
    () => drawn && planMarker(drawn, cutting.allowances, { width, fold: cutting.fold, oneWay }),
    [drawn, cutting, width, oneWay],
  );
  const complete = !!marker && !marker.missing.length && marker.length > 0;
  return { marker, oneWay, complete, bought: marker ? purchaseLength(marker.length) : 0 };
}

/** The fabric the pattern is laid on: its width, and whether every piece lies the same way up. */
export function FabricFields({ fabric, oneWay, onFabric, className }: { fabric: FabricChoice; oneWay: boolean; onFabric: (f: FabricChoice) => void; className?: string }) {
  const u = useUnits();
  const t = useT(T);
  return (
    <div className={className ?? "space-y-4"}>
      <RangeField
        label={t.width}
        min={FABRIC_WIDTH.min}
        max={FABRIC_WIDTH.max}
        step={1}
        value={fabric.width}
        display={u.length(fabric.width, 0)}
        onChange={(v) => onFabric({ ...fabric, width: v })}
      />
      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" checked={oneWay} onChange={(e) => onFabric({ ...fabric, oneWay: e.target.checked })} className="mt-0.5 accent-ink" />
        <span>
          <span className="font-medium">{t.oneWay}</span>{" "}
          <span className="text-muted">
            <Gloss>{t.oneWayNote}</Gloss>
          </span>
        </span>
      </label>
    </div>
  );
}

/** What to know of a cutting layout: the pieces it has no room for, how the fabric is laid. `fold`: the symmetric pieces are cut on the fold. */
export function MarkerNotes({ marker, fold }: { marker: Marker; fold: boolean }) {
  const u = useUnits();
  const t = useT(T);
  return (
    <>
      {marker.missing.length > 0 && (
        <p className="text-[11px] text-[#b2442f]" role="alert">
          <Gloss>{t.missing(list(marker.missing))}</Gloss>
        </p>
      )}
      <p className="text-[11px] leading-relaxed text-muted">
        <Gloss>
          {[
            marker.layout === "folded" ? t.folded : fold && marker.placed.some((p) => p.fold) ? t.flatFold : t.flat,
            marker.foldedLength !== null && t.simplyFolded(u.fabric(purchaseLength(marker.foldedLength))),
            marker.turned.length > 0 && t.turned(list(marker.turned)),
            t.grain(u.length(PURCHASE.step, 0), Math.round(PURCHASE.spare * 100)),
          ]
            .filter(Boolean)
            .join(" ")}
        </Gloss>
      </p>
    </>
  );
}

/** How much fabric to buy for the pattern, by the fabric's width, and the cutting layout it comes from. */
export function MarkerSection({ pattern, cutting, textile, fabric, onFabric }: Props) {
  const u = useUnits();
  const t = useT(T);
  const { marker, oneWay, complete, bought } = useMarker(pattern, cutting, textile, fabric);
  return (
    <Section title={t.yardage} aside={textileName(textile)}>
      <div className="space-y-4">
        <FabricFields fabric={fabric} oneWay={oneWay} onFabric={onFabric} />

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line text-center text-xs">
          <div className="bg-panel px-1 py-2">
            <dt className="text-[10px] text-muted">
              <Gloss>{t.plan}</Gloss>
            </dt>
            <dd className="font-semibold tabular-nums">{marker?.length ? u.length(Math.ceil(marker.length), 0) : "—"}</dd>
          </div>
          <div className="bg-white px-1 py-2">
            <dt className="text-[10px] text-muted">{t.buy}</dt>
            <dd className="text-sm font-semibold tabular-nums">{complete ? u.fabric(bought) : "—"}</dd>
          </div>
        </dl>

        {marker && marker.placed.length > 0 && (
          <figure className="rounded-lg border border-line bg-white/60 p-3">
            <MarkerSvg marker={marker} bought={complete ? bought : marker.length} />
            <figcaption className="mt-2 flex justify-between gap-3 text-[10px] text-muted">
              <span>
                <Gloss>{marker.layout === "folded" ? t.foldedCaption : t.flatCaption}</Gloss>
              </span>
              <span className="shrink-0 tabular-nums">
                {u.fabric(complete ? bought : marker.length)} × {u.length(marker.width, 0)}
              </span>
            </figcaption>
          </figure>
        )}

        {marker && <MarkerNotes marker={marker} fold={cutting.fold} />}
      </div>
    </Section>
  );
}
