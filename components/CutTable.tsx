"use client";

import { useMemo, useRef, useState, useEffect } from "react";
import { messages } from "@/lib/i18n";
import { term } from "@/lib/i18n/terms";
import type { P2 } from "@/lib/pattern/curves";
import { miniAllowances, miniature, type ExportOptions } from "@/lib/pattern/export";
import { cutPieces, pieceBounds } from "@/lib/pattern/markings";
import type { Pattern } from "@/lib/pattern/types";
import type { Textile } from "@/lib/textiles/catalog";
import type { TextileColors } from "@/lib/textiles/generate";
import { useUnits } from "./hooks/useSettings";
import { useT } from "./hooks/useT";
import { FabricFields, MarkerNotes, useMarker, type FabricChoice } from "./MarkerSection";
import { textileName } from "./TextilePicker";

const T = messages({
  fr: {
    table: "Pièces posées sur le tissu",
    cutAt: (length: string) => `Couper à ${length}`,
    buy: "À acheter",
    on: (fabric: string, width: string) => `${fabric}, en ${width} de large`,
    draw: "Modifier le dessin",
    folded: "pli du tissu",
    selvage: "lisière",
    apart: "À couper à part",
    none: "Rien à couper : le patron a un problème à corriger dans Dessiner.",
    turned: "posée en travers",
    pick: "Toucher une pièce pour la retrouver.",
  },
  en: {
    table: "Pieces laid on the fabric",
    cutAt: (length: string) => `Cut at ${length}`,
    buy: "To buy",
    on: (fabric: string, width: string) => `${fabric}, ${width} wide`,
    draw: "Edit the drawing",
    folded: "fabric fold",
    selvage: "selvedge",
    apart: "To cut separately",
    none: "Nothing to cut: the pattern has a problem to fix in Draw.",
    turned: "laid crosswise",
    pick: "Tap a piece to find it.",
  },
  es: {
    table: "Piezas colocadas sobre la tela",
    cutAt: (length: string) => `Cortar a ${length}`,
    buy: "Que comprar",
    on: (fabric: string, width: string) => `${fabric}, de ${width} de ancho`,
    draw: "Modificar el dibujo",
    folded: "doblez de la tela",
    selvage: "orillo",
    apart: "Que cortar aparte",
    none: "Nada que cortar: el patrón tiene un problema que corregir en Dibujar.",
    turned: "colocada al través",
    pick: "Toca una pieza para encontrarla.",
  },
  de: {
    table: "Auf den Stoff gelegte Teile",
    cutAt: (length: string) => `Bei ${length} abschneiden`,
    buy: "Zu kaufen",
    on: (fabric: string, width: string) => `${fabric}, ${width} breit`,
    draw: "Zeichnung ändern",
    folded: "Stoffbruch",
    selvage: "Webkante",
    apart: "Extra zuzuschneiden",
    none: "Nichts zuzuschneiden: Das Schnittmuster hat ein Problem, das unter Zeichnen zu beheben ist.",
    turned: "quer gelegt",
    pick: "Ein Teil antippen, um es zu finden.",
  },
});

/** Room left round the fabric (px): the scale of its length and what is written at its edges. */
const ROOM = { before: 44, after: 20, top: 30, bottom: 34 };
/** The fabric is drawn this much longer than what is bought (cm): the rest of the roll. */
const ROLL = 12;
/** A mark on the scale every so many cm. */
const TICKS = [10, 25, 50, 100];

interface Props {
  /** Null when it cannot be cut. */
  pattern: Pattern | null;
  cutting: ExportOptions;
  /** By how much the exports divide the pattern's dimensions (1: full size). */
  reduce: number;
  textile: Textile;
  colors: TextileColors;
  fabric: FabricChoice;
  onFabric: (f: FabricChoice) => void;
  /** The piece chosen (its id), and how it is changed. */
  current: string | null;
  onCurrent: (id: string) => void;
  /** Back to the drawing of the piece chosen. */
  onDraw: () => void;
}

/**
 * "Couper": the pieces laid on the fabric worn, as they will be cut (lib/pattern/marker.ts) —
 * its width chosen here, the length to buy drawn across it. Its length runs along the longer
 * side of the panel.
 */
export function CutTable({ pattern, cutting, reduce, textile, colors, fabric, onFabric, current, onCurrent, onDraw }: Props) {
  const u = useUnits();
  const t = useT(T);
  const mini = useMemo(() => pattern && miniature(pattern, reduce), [pattern, reduce]);
  const cutAs = useMemo(() => ({ ...cutting, allowances: miniAllowances(cutting.allowances, reduce) }), [cutting, reduce]);
  const { marker, oneWay, complete, bought } = useMarker(mini, cutAs, textile, fabric);
  const pieces = useMemo(() => (mini ? cutPieces(mini, cutAs.allowances, { fold: false }) : []), [mini, cutAs]);
  const [hot, setHot] = useState<string | null>(null);

  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const chosen = pieces.find((p) => p.id === current);
  const apart = pieces.filter((p) => p.apart);
  const extent = (p: (typeof pieces)[number]) => {
    const b = pieceBounds(p);
    return `${u.number(b.maxX - b.minX)} × ${u.length(b.maxY - b.minY)}`;
  };

  const drawing = (() => {
    if (!marker || !marker.length || !size.w || !size.h) return null;
    const end = complete ? bought : marker.length, length = end + ROLL, width = marker.width;
    const w = size.w - ROOM.before - ROOM.after, h = size.h - ROOM.top - ROOM.bottom;
    const down = Math.min(w / width, h / length), across = Math.min(w / length, h / width);
    const upright = down >= across, k = Math.max(0.1, upright ? down : across);
    const ox = ROOM.before + (w - (upright ? width : length) * k) / 2, oy = ROOM.top + (h - (upright ? length : width) * k) / 2;
    /** A place on the fabric (cm: across it, along it), on the screen. */
    const at = ([x, y]: P2): P2 => (upright ? [ox + x * k, oy + y * k] : [ox + y * k, oy + x * k]);
    const line = (pts: P2[]) => pts.map((p) => at(p).map((v) => v.toFixed(1)).join(",")).join(" ");
    const step = TICKS.find((s) => s * k > 34) ?? 200;
    const ticks = Array.from({ length: Math.floor(length / step) + 1 }, (_, i) => i * step);
    const [cx, cy] = at([0, end]), [dx, dy] = at([width, end]);
    const [ex, ey] = at([width, length]);
    return (
      <svg width={size.w} height={size.h} className="absolute inset-0" role="group" aria-label={t.table}>
        <defs>
          <pattern id="weave" width={4} height={4} patternUnits="userSpaceOnUse">
            <path d="M0 1h4M0 3h4" stroke="#fff" strokeOpacity={0.12} strokeWidth={0.6} />
            <path d="M1 0v4M3 0v4" stroke="#000" strokeOpacity={0.08} strokeWidth={0.6} />
          </pattern>
        </defs>
        {[colors.primary, "url(#weave)"].map((fill) => (
          <rect key={fill} x={ox} y={oy} width={ex - ox} height={ey - oy} fill={fill} stroke="#1c1a17" strokeOpacity={0.25} />
        ))}
        {/* What is left on the roll once the length is cut. */}
        <polygon points={line([[0, end], [width, end], [width, length], [0, length]])} fill="var(--color-canvas)" fillOpacity={0.72} />
        {marker.layout === "folded" && <polyline points={line([[0, 0], [0, length]])} fill="none" stroke="var(--color-ink)" strokeWidth={2.5} strokeDasharray="10 4 2 4" />}
        {/* The scale of its length. */}
        <g className="tabular-nums" fontSize={10.5} fill="var(--color-muted)">
          {ticks.map((v) => {
            const [x, y] = at([0, v]);
            return (
              <g key={v}>
                <line x1={x} y1={y} x2={upright ? x - 6 : x} y2={upright ? y : y - 6} stroke="var(--color-muted)" />
                <text x={upright ? x - 9 : x} y={upright ? y : y - 10} textAnchor={upright ? "end" : "middle"} dominantBaseline={upright ? "central" : "auto"}>
                  {u.number(v, 0)}
                </text>
              </g>
            );
          })}
        </g>
        {marker.placed.map((p, i) => {
          const on = p.id === current, fill = on ? "#ecd1c5" : p.id === hot ? "#f6e9e2" : "#fbf9f5";
          const [x, y] = at(p.label);
          const parts = term(p.name).split(" · ");
          // Its name where it fits: across the piece or along it, whole or its first word; else on hover only.
          const seen = p.outline.map(at);
          const span = [0, 1].map((n) => Math.max(...seen.map((q) => q[n])) - Math.min(...seen.map((q) => q[n])));
          const fits = (lines: string[], [w, h]: number[]) => Math.max(...lines.map((l) => l.length)) * 6.6 + 8 <= w && lines.length * 13 + 4 <= h;
          const name = [parts, parts.slice(0, 1)].flatMap((lines) => [{ lines, turn: 0, room: span }, { lines, turn: -90, room: [span[1], span[0]] }]).find((n) => fits(n.lines, n.room));
          return (
            <g
              key={i}
              role="button"
              tabIndex={0}
              aria-pressed={on}
              aria-label={term(p.name)}
              className="cursor-pointer outline-none [&:focus-visible>polygon]:stroke-[#a84f2b]"
              onClick={() => onCurrent(p.id)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                onCurrent(p.id);
              }}
              onPointerEnter={() => setHot(p.id)}
              onPointerLeave={() => setHot((id) => (id === p.id ? null : id))}
            >
              <polygon points={line(p.outline)} fill={fill} fillOpacity={0.95} stroke={on ? "#a84f2b" : "var(--color-ink)"} strokeWidth={on ? 2.5 : 1.2} strokeLinejoin="round" />
              {p.fold && <polyline points={line(p.fold)} fill="none" stroke="var(--color-muted)" strokeDasharray="7 3 1.5 3" />}
              <title>{term(p.name)}</title>
              {name && (
                <text transform={`rotate(${name.turn} ${x} ${y})`} y={y - ((name.lines.length - 1) * 13) / 2} fontSize={11.5} textAnchor="middle" dominantBaseline="central" fill="var(--color-ink)" stroke={fill} strokeWidth={4} strokeLinejoin="round" paintOrder="stroke" pointerEvents="none">
                  {name.lines.map((part, n) => (
                    <tspan key={n} x={x} dy={n ? 13 : 0} fontWeight={n ? 400 : 600}>
                      {part}
                    </tspan>
                  ))}
                </text>
              )}
            </g>
          );
        })}
        {complete && (
          <g>
            <line x1={cx} y1={cy} x2={dx} y2={dy} stroke="#a84f2b" strokeWidth={2} strokeDasharray="8 5" />
            <text x={upright ? (cx + dx) / 2 : cx} y={upright ? cy + 14 : dy + 15} fontSize={12} fontWeight={600} textAnchor={upright ? "middle" : "end"} fill="#a84f2b">
              {t.cutAt(u.fabric(bought))}
            </text>
          </g>
        )}
        <text x={ox} y={upright ? oy - 10 : oy + width * k + 15} fontSize={10.5} fill="var(--color-muted)">
          {marker.layout === "folded" ? (upright ? t.folded : t.selvage) : t.selvage}
        </text>
      </svg>
    );
  })();

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div ref={box} className="relative min-h-40 flex-1 overflow-hidden">
        {drawing}
        {!pattern && (
          <p className="absolute inset-x-6 top-1/2 -translate-y-1/2 text-center text-sm text-muted" role="alert">
            {t.none}
          </p>
        )}
      </div>
      <div className="max-h-[45%] shrink-0 space-y-3 overflow-y-auto border-t border-line bg-panel px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <p>
            <span className="text-muted">{t.buy}</span>
            <span className="ml-2 font-serif text-3xl leading-none">{complete ? u.fabric(bought) : "—"}</span>
            <span className="ml-2 text-muted">{t.on(textileName(textile), u.length(fabric.width, 0))}</span>
          </p>
          {chosen ? (
            <p className="flex items-center gap-3">
              <span>
                <span className="font-semibold">{term(chosen.name)}</span>
                {chosen.quantity > 1 && ` ×${chosen.quantity}`} <span className="tabular-nums text-muted">· {extent(chosen)}</span>
                {marker?.turned.includes(chosen.name) && <span className="text-muted"> · {t.turned}</span>}
              </span>
              <button type="button" onClick={onDraw} className="shrink-0 rounded-full border border-ink px-3 py-1.5 font-medium transition-colors hover:bg-ink hover:text-white">
                {t.draw}
              </button>
            </p>
          ) : (
            <p className="text-muted">{t.pick}</p>
          )}
        </div>
        <FabricFields fabric={fabric} oneWay={oneWay} onFabric={onFabric} className="grid items-end gap-x-6 gap-y-2 md:grid-cols-2" />
        {apart.length > 0 && (
          <p>
            <span className="font-medium">{t.apart}</span>{" "}
            <span className="text-muted">{apart.map((p) => `${term(p.name)}${p.quantity > 1 ? ` ×${p.quantity}` : ""} (${extent(p)})`).join(", ")}</span>
          </p>
        )}
        {marker && <MarkerNotes marker={marker} fold={cutting.fold} />}
      </div>
    </div>
  );
}
