"use client";

import { useDeferredValue, useMemo } from "react";
import type { ExportOptions } from "@/lib/pattern/export";
import { FABRIC_WIDTH, planMarker, PURCHASE, purchaseLength, type Marker } from "@/lib/pattern/marker";
import type { Pattern } from "@/lib/pattern/types";
import type { Textile } from "@/lib/textiles/catalog";
import { useUnits } from "./hooks/useSettings";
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

const list = (names: string[]) => names.join(", ");

/** The layout, fabric lying along the page: its length runs to the right, its width down (the fold, when folded, at the top). */
function MarkerSvg({ marker, bought }: { marker: Marker; bought: number }) {
  const length = Math.max(bought, marker.length), width = marker.width;
  const pad = Math.max(length, width) / 80;
  // Text of about 9 px whatever the layout's size: the drawing fits the panel's width, or its own greatest height.
  const font = 9 / Math.min(310 / (length + 2 * pad), 288 / (width + 2 * pad));
  const d = (pts: [number, number][], closed = true) => `M${pts.map(([x, y]) => `${y.toFixed(1)},${x.toFixed(1)}`).join("L")}${closed ? "Z" : ""}`;
  return (
    <svg viewBox={`${-pad} ${-pad} ${length + 2 * pad} ${width + 2 * pad}`} className="max-h-72 w-full" role="img" aria-label="Plan de coupe">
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

/** How much fabric to buy for the pattern, by the fabric's width, and the cutting layout it comes from. */
export function MarkerSection({ pattern, cutting, textile, fabric, onFabric }: Props) {
  const u = useUnits();
  const { marker, oneWay, complete, bought } = useMarker(pattern, cutting, textile, fabric);
  return (
    <Section title="Métrage" aside={textile.name}>
      <div className="space-y-4">
        <RangeField
          label="Laize (largeur du tissu)"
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
            <span className="font-medium">Toutes les pièces dans le même sens</span>{" "}
            <span className="text-muted">
              <Gloss>(maille, velours, motif orienté)</Gloss>
            </span>
          </span>
        </label>

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line text-center text-xs">
          <div className="bg-panel px-1 py-2">
            <dt className="text-[10px] text-muted">
              <Gloss>Plan de coupe</Gloss>
            </dt>
            <dd className="font-semibold tabular-nums">{marker?.length ? u.length(Math.ceil(marker.length), 0) : "—"}</dd>
          </div>
          <div className="bg-white px-1 py-2">
            <dt className="text-[10px] text-muted">À acheter</dt>
            <dd className="text-sm font-semibold tabular-nums">{complete ? u.fabric(bought) : "—"}</dd>
          </div>
        </dl>

        {marker && marker.placed.length > 0 && (
          <figure className="rounded-lg border border-line bg-white/60 p-3">
            <MarkerSvg marker={marker} bought={complete ? bought : marker.length} />
            <figcaption className="mt-2 flex justify-between gap-3 text-[10px] text-muted">
              <span>
                <Gloss>{marker.layout === "folded" ? "Pli du tissu en haut, lisières en bas" : "Lisières en haut et en bas"}</Gloss>
              </span>
              <span className="shrink-0 tabular-nums">
                {u.fabric(complete ? bought : marker.length)} × {u.length(marker.width, 0)}
              </span>
            </figcaption>
          </figure>
        )}

        {marker && marker.missing.length > 0 && (
          <p className="text-[11px] text-[#b2442f]" role="alert">
            <Gloss>{`${list(marker.missing)} : trop grand pour cette laize, même en travers. À couper en plusieurs morceaux ; le plan de coupe ne le compte pas.`}</Gloss>
          </p>
        )}
        {marker && (
          <p className="text-[11px] leading-relaxed text-muted">
            <Gloss>
              {[
                marker.layout === "folded"
                  ? "Tissu plié en deux dans la longueur, lisière contre lisière : chaque pièce est coupée dans les deux épaisseurs, les pièces au pli contre le pli."
                  : cutting.fold && marker.placed.some((p) => p.fold)
                    ? "Tissu à plat : pour couper une pièce au pli, repliez le tissu sur son milieu (pointillé)."
                    : "Tissu à plat, sur une seule épaisseur.",
                marker.foldedLength !== null && `Simplement plié en deux, lisière contre lisière, il en faudrait ${u.fabric(purchaseLength(marker.foldedLength))}.`,
                marker.turned.length > 0 && `${list(marker.turned)} : plus large que la laize dans le droit-fil, placé en travers.`,
                `Droit-fil parallèle aux lisières ; métrage arrondi aux ${u.length(PURCHASE.step, 0)}, ${Math.round(PURCHASE.spare * 100)} % en plus pour le retrait au lavage.`,
              ]
                .filter(Boolean)
                .join(" ")}
            </Gloss>
          </p>
        )}
      </div>
    </Section>
  );
}
