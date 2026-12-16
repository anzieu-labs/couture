"use client";

import { useState } from "react";
import { piecePointAt, piecePointPosition, twinPiece, twinPoint, validClasps } from "@/lib/pattern/clasp";
import type { P2 } from "@/lib/pattern/curves";
import { acrossSeam, clampSize, FASTENERS, fastenerMarks, isRow, pointOnEdge, ROW_COUNT, rowCount, rowLength, rowPoints, rowSides, withRow, zipSeam, type Row } from "@/lib/pattern/fastener";
import type { Clasp, FastenerKind, Pattern, Piece, PiecePoint } from "@/lib/pattern/types";
import { messages, plural } from "@/lib/i18n";
import { term } from "@/lib/i18n/terms";
import { useUnits } from "./hooks/useSettings";
import { useT } from "./hooks/useT";

/**
 * The "Fermeture" tool of the 2D editor (lib/pattern/fastener.ts): a row of buttons, of snaps,
 * or a zip, put along an opening in two or four clicks — the first and the last fastening on the
 * side that laps over, then the same on the side under it. That side is found without clicks
 * when it can be: across the seam for a zip put in a seam, the same places on the other piece
 * of a pair cut twice (the other front) otherwise — Alt on the second click to click it instead.
 * Then what is drawn of each row on the pattern, and its line in the list of accessories.
 */

/** The colour of each kind, on the drawing and in the list. */
export const FASTENER_COLOR: Record<FastenerKind, string> = { button: "#2f6f8f", snap: "#5b5f97", zip: "#a1662f" };
/** How much a zip opens or closes at a click of its buttons. */
const ZIP_STEP = 0.25;

const M = messages({
  fr: {
    closure: "Fermeture",
    closureWhat: "Boutons et boutonnières, pressions ou fermeture à glissière, le long d'une ouverture.",
    kinds: { button: "Boutons", snap: "Pressions", zip: "Fermeture à glissière" } as Record<FastenerKind, string>,
    kindWhat: {
      button: "Une rangée de boutons, leurs boutonnières sur le côté qui croise.",
      snap: "Une rangée de pressions, cachées sous le côté qui croise.",
      zip: "Le long d'une couture (jupe, pantalon) ou entre deux bords (veste).",
    } as Record<FastenerKind, string>,
    first: { button: "cliquer la première boutonnière, sur le côté qui croise", snap: "cliquer la première pression, sur le côté qui croise", zip: "cliquer le haut de la fermeture, sur un bord" } as Record<FastenerKind, string>,
    last: { button: "puis la dernière, sur la même pièce (Alt : choisir l'autre côté)", snap: "puis la dernière, sur la même pièce (Alt : choisir l'autre côté)", zip: "puis son bas, sur le même bord (Alt : choisir l'autre côté)" } as Record<FastenerKind, string>,
    under: { button: "côté dessous : cliquer le premier bouton", snap: "côté dessous : cliquer la première pression", zip: "l'autre côté : cliquer le haut, sur un bord" } as Record<FastenerKind, string>,
    underLast: { button: "puis le dernier bouton", snap: "puis la dernière pression", zip: "puis le bas, sur le même bord" } as Record<FastenerKind, string>,
    count: (kind: FastenerKind, n: number) => (kind === "button" ? `${n} ${plural(n, "bouton", "boutons")}` : `${n} ${plural(n, "pression", "pressions")}`),
    fewer: "Un de moins",
    more: "Un de plus",
    smaller: "Plus petit",
    larger: "Plus grand",
    vertical: "Boutonnières verticales (une patte de chemise)",
    horizontal: "Boutonnières horizontales",
    inSeam: "dans la couture",
    closed: "fermée",
    open: (pct: number) => `ouverte ${pct} %`,
    close: "Fermer un peu",
    opening: "Ouvrir un peu",
    other: (piece: string) => `l'autre ${piece}`,
    remove: (what: string) => `Supprimer : ${what}`,
  },
  en: {
    closure: "Closure",
    closureWhat: "Buttons and buttonholes, snaps or a zip, along an opening.",
    kinds: { button: "Buttons", snap: "Snaps", zip: "Zip" },
    kindWhat: {
      button: "A row of buttons, their buttonholes on the side that laps over.",
      snap: "A row of snaps, hidden under the side that laps over.",
      zip: "Along a seam (skirt, trousers) or between two edges (jacket).",
    },
    first: { button: "click the first buttonhole, on the side that laps over", snap: "click the first snap, on the side that laps over", zip: "click the top of the zip, on an edge" },
    last: { button: "then the last one, on the same piece (Alt: choose the other side)", snap: "then the last one, on the same piece (Alt: choose the other side)", zip: "then its bottom, on the same edge (Alt: choose the other side)" },
    under: { button: "under side: click the first button", snap: "under side: click the first snap", zip: "other side: click the top, on an edge" },
    underLast: { button: "then the last button", snap: "then the last snap", zip: "then the bottom, on the same edge" },
    count: (kind: FastenerKind, n: number) => (kind === "button" ? `${n} ${plural(n, "button", "buttons")}` : `${n} ${plural(n, "snap", "snaps")}`),
    fewer: "One fewer",
    more: "One more",
    smaller: "Smaller",
    larger: "Larger",
    vertical: "Vertical buttonholes (a shirt placket)",
    horizontal: "Horizontal buttonholes",
    inSeam: "in the seam",
    closed: "closed",
    open: (pct: number) => `${pct} % open`,
    close: "Close a little",
    opening: "Open a little",
    other: (piece: string) => `the other ${piece}`,
    remove: (what: string) => `Remove: ${what}`,
  },
  es: {
    closure: "Cierre",
    closureWhat: "Botones y ojales, automáticos o cremallera, a lo largo de una abertura.",
    kinds: { button: "Botones", snap: "Automáticos", zip: "Cremallera" },
    kindWhat: {
      button: "Una fila de botones, con sus ojales en el lado que cruza.",
      snap: "Una fila de automáticos, ocultos bajo el lado que cruza.",
      zip: "En una costura (falda, pantalón) o entre dos bordes (chaqueta).",
    },
    first: { button: "pulsar el primer ojal, en el lado que cruza", snap: "pulsar el primer automático, en el lado que cruza", zip: "pulsar el principio de la cremallera, en un borde" },
    last: { button: "luego el último, en la misma pieza (Alt: elegir el otro lado)", snap: "luego el último, en la misma pieza (Alt: elegir el otro lado)", zip: "luego su final, en el mismo borde (Alt: elegir el otro lado)" },
    under: { button: "lado de debajo: pulsar el primer botón", snap: "lado de debajo: pulsar el primer automático", zip: "el otro lado: pulsar el principio, en un borde" },
    underLast: { button: "luego el último botón", snap: "luego el último automático", zip: "luego el final, en el mismo borde" },
    count: (kind: FastenerKind, n: number) => (kind === "button" ? `${n} ${plural(n, "botón", "botones")}` : `${n} ${plural(n, "automático", "automáticos")}`),
    fewer: "Uno menos",
    more: "Uno más",
    smaller: "Más pequeño",
    larger: "Más grande",
    vertical: "Ojales verticales (una tapeta de camisa)",
    horizontal: "Ojales horizontales",
    inSeam: "en la costura",
    closed: "cerrada",
    open: (pct: number) => `abierta ${pct} %`,
    close: "Cerrar un poco",
    opening: "Abrir un poco",
    other: (piece: string) => `la otra ${piece}`,
    remove: (what: string) => `Eliminar: ${what}`,
  },
  de: {
    closure: "Verschluss",
    closureWhat: "Knöpfe und Knopflöcher, Druckknöpfe oder ein Reißverschluss entlang einer Öffnung.",
    kinds: { button: "Knöpfe", snap: "Druckknöpfe", zip: "Reißverschluss" },
    kindWhat: {
      button: "Eine Knopfreihe, die Knopflöcher auf der übertretenden Seite.",
      snap: "Eine Reihe Druckknöpfe, verdeckt unter der übertretenden Seite.",
      zip: "In einer Naht (Rock, Hose) oder zwischen zwei Kanten (Jacke).",
    },
    first: { button: "das erste Knopfloch anklicken, auf der übertretenden Seite", snap: "den ersten Druckknopf anklicken, auf der übertretenden Seite", zip: "den Anfang des Reißverschlusses anklicken, an einer Kante" },
    last: { button: "dann das letzte, auf demselben Teil (Alt: die andere Seite wählen)", snap: "dann den letzten, auf demselben Teil (Alt: die andere Seite wählen)", zip: "dann sein Ende, an derselben Kante (Alt: die andere Seite wählen)" },
    under: { button: "Unterseite: den ersten Knopf anklicken", snap: "Unterseite: den ersten Druckknopf anklicken", zip: "andere Seite: den Anfang anklicken, an einer Kante" },
    underLast: { button: "dann den letzten Knopf", snap: "dann den letzten Druckknopf", zip: "dann das Ende, an derselben Kante" },
    count: (kind: FastenerKind, n: number) => (kind === "button" ? `${n} ${plural(n, "Knopf", "Knöpfe")}` : `${n} ${plural(n, "Druckknopf", "Druckknöpfe")}`),
    fewer: "Einer weniger",
    more: "Einer mehr",
    smaller: "Kleiner",
    larger: "Größer",
    vertical: "Senkrechte Knopflöcher (eine Hemdleiste)",
    horizontal: "Waagerechte Knopflöcher",
    inSeam: "in der Naht",
    closed: "geschlossen",
    open: (pct: number) => `${pct} % offen`,
    close: "Etwas schließen",
    opening: "Etwas öffnen",
    other: (piece: string) => `das andere ${piece}`,
    remove: (what: string) => `Löschen: ${what}`,
  },
});

/** The words of the tool, for the editor's toolbar and its line of help. */
export const useFastenerWords = () => useT(M);

/** A closure being put on: its kind, and the points clicked so far on the side that laps over (`a`) and the side under it (`b`). */
interface Placing {
  kind: FastenerKind;
  a: PiecePoint[];
  b: PiecePoint[];
}

/**
 * The tool's state and its clicks. `click` takes the piece clicked (within reach of it), where
 * on it (piece coordinates, cm), how close to an edge or a corner a click is taken there (cm),
 * and Alt; it returns true once the closure is put on.
 */
export function useFastenerTool(pattern: Pattern, clasps: readonly Clasp[], onClasps: (clasps: readonly Clasp[]) => void) {
  const t = useT(M);
  const [placing, setPlacing] = useState<Placing | null>(null);

  /** Where a click puts a fastening: a zip's on the edge (the first one's edge for its bottom), a button's or a snap's in from the edge, as its extension asks. */
  const pointAt = (kind: FastenerKind, piece: Piece, pos: P2, snap: number, first?: PiecePoint): PiecePoint => {
    if (kind === "zip") return first ? pointOnEdge(piece, first.edge, pos, snap) : { ...piecePointAt(piece, pos, snap), offset: [0, 0] };
    const p = piecePointAt(piece, pos, snap);
    return p.offset[0] === 0 && p.offset[1] === 0 ? { ...p, offset: [0, FASTENERS[kind].inset(FASTENERS[kind].size)] } : p;
  };

  const click = (piece: Piece, pos: P2, snap: number, alt: boolean): boolean => {
    if (!placing) return false;
    const { kind } = placing;
    const side = placing.a.length < 2 ? "a" : "b";
    const first = placing[side][0];
    if (first && first.piece !== piece.id) return false; // a side lies on one piece
    const p = pointAt(kind, piece, pos, snap, first);
    const at = piecePointPosition(pattern, p), was = first && piecePointPosition(pattern, first);
    if (!at || (was && Math.hypot(at[0] - was[0], at[1] - was[1]) < 0.5)) return false;
    const points = [...placing[side], p];
    if (points.length < 2) {
      setPlacing({ ...placing, [side]: points });
      return false;
    }
    let under = side === "b" ? points : null;
    if (side === "a") {
      // The other side, when it is told by this one: across the seam a zip is put in, or the same places on the other piece of a pair.
      const across = kind === "zip" ? points.map((q) => acrossSeam(pattern, q)) : [null, null];
      const twin = !alt && twinPiece(pattern, piece.id) ? points.map((q) => twinPoint(pattern, q)) : [null, null];
      under = across[0] && across[1] ? (across as PiecePoint[]) : twin[0] && twin[1] ? (twin as PiecePoint[]) : null;
      if (!under) {
        setPlacing({ ...placing, a: points });
        return false;
      }
    }
    const [top, bottom] = side === "a" ? points : placing.a;
    const row: Row = {
      a: top,
      b: under![0],
      row: { kind, to: { a: bottom, b: under![1] }, count: rowCount(kind, rowLength(pattern, top, bottom)), size: FASTENERS[kind].size, ...(kind === "zip" && { open: 0 }) },
    };
    if (!validClasps(pattern, [row]).length) return false;
    onClasps([...clasps, row]);
    setPlacing(null);
    return true;
  };

  const help = placing && (placing.a.length === 0 ? t.first : placing.a.length === 1 ? t.last : placing.b.length === 0 ? t.under : t.underLast)[placing.kind];
  return {
    kind: placing?.kind ?? null,
    start: (kind: FastenerKind) => setPlacing({ kind, a: [], b: [] }),
    stop: () => setPlacing(null),
    click,
    /** What the tool waits for: its name and the next click. */
    status: placing ? { name: t.kinds[placing.kind], help: help! } : null,
    /** The points clicked so far. */
    pending: placing ? [...placing.a, ...placing.b] : [],
  };
}

/** Where the editor draws each piece: its id and its offset on the sheet (sheet x = piece x + ox, sheet y = oy − piece y). */
type Slot = { id: string; ox: number; oy: number };

/**
 * The closures on the drawing, each where it goes on the pieces drawn (fastener.ts
 * fastenerMarks): buttonholes as short bars, buttons and snaps as circles of their size, a zip
 * as its tape, and the points of one being put on. `px`: screen pixels in cm.
 */
export function FastenerLayer({ pattern, clasps, slots, px, hot, selected, pending, busy, onHot, onSelect }: {
  pattern: Pattern;
  clasps: readonly Clasp[];
  slots: readonly Slot[];
  px: (v: number) => number;
  hot: number | null;
  selected: number | null;
  pending: PiecePoint[];
  /** A tool is on: the marks do not take clicks. */
  busy: boolean;
  onHot: (i: number | null) => void;
  onSelect: (i: number) => void;
}) {
  const toSheet = (slot: Slot, [x, y]: P2) => [x + slot.ox, slot.oy - y] as const;
  return (
    <>
      {clasps.map((c, i) => {
        if (!isRow(c)) return null;
        const lit = hot === i || selected === i;
        const color = FASTENER_COLOR[c.row.kind];
        return (
          <g
            key={`row${i}`}
            // While a tool is on, a click goes through to the piece under the marks.
            style={{ cursor: "pointer", pointerEvents: busy ? "none" : undefined }}
            onPointerDown={(e) => {
              e.stopPropagation();
              onSelect(i);
            }}
            onPointerEnter={() => onHot(i)}
            onPointerLeave={() => onHot(null)}
          >
            {slots.map((slot) => {
              const marks = fastenerMarks({ ...pattern, clasps: [c] }, slot.id);
              if (!marks.lines.length && !marks.dots.length) return null;
              const zip = c.row.kind === "zip";
              return (
                <g key={slot.id}>
                  {marks.lines.map(([p, q], k) => {
                    const [x1, y1] = toSheet(slot, p), [x2, y2] = toSheet(slot, q);
                    return (
                      <g key={k}>
                        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={px(12)} strokeLinecap="round" />
                        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={px(zip ? (lit ? 5 : 4) : lit ? 3 : 2)} strokeLinecap={zip ? "butt" : "round"} strokeDasharray={zip ? `${px(1.5)} ${px(1.5)}` : undefined} />
                      </g>
                    );
                  })}
                  {marks.dots.map(({ at, size }, k) => {
                    const [cx, cy] = toSheet(slot, at);
                    return (
                      <g key={`d${k}`}>
                        <circle cx={cx} cy={cy} r={Math.max(size / 2, px(10))} fill="transparent" />
                        <circle cx={cx} cy={cy} r={Math.max(size / 2, px(4))} fill="white" fillOpacity={0.6} stroke={color} strokeWidth={px(lit ? 2.5 : 1.6)} />
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>
        );
      })}
      {pending.map((p, k) => {
        let point: PiecePoint | null = p, slot = slots.find((s) => s.id === p.piece);
        if (!slot) {
          point = twinPoint(pattern, p);
          slot = point ? slots.find((s) => s.id === point!.piece) : undefined;
        }
        const pos = point && slot && piecePointPosition(pattern, point);
        if (!pos || !slot) return null;
        const [cx, cy] = toSheet(slot, pos);
        return <circle key={`p${k}`} cx={cx} cy={cy} r={px(5)} fill="#1f2328" stroke="white" strokeWidth={px(1.5)} pointerEvents="none" />;
      })}
    </>
  );
}

/** The menu of the tool: the three kinds of closures. */
export function FastenerMenu({ onPick }: { onPick: (kind: FastenerKind) => void }) {
  const t = useT(M);
  return (
    <div className="absolute right-0 top-full z-20 mt-2 w-64 rounded-xl border border-line bg-panel p-2 shadow-lg" role="menu" aria-label={t.closure}>
      {(Object.keys(FASTENERS) as FastenerKind[]).map((kind) => (
        <button
          key={kind}
          type="button"
          role="menuitem"
          onClick={() => onPick(kind)}
          className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-white"
        >
          <span className="mt-1 size-2 shrink-0 rounded-full" style={{ background: FASTENER_COLOR[kind] }} aria-hidden />
          <span>
            <span className="font-medium">{t.kinds[kind]}</span>
            <span className="block text-[11px] leading-snug text-muted">{t.kindWhat[kind]}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

/** A small round button with a line icon (20 × 20), as the editor's list has them. */
function Step({ label, onClick, disabled, active, children }: { label: string; onClick: () => void; disabled?: boolean; active?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      disabled={disabled}
      className={`grid size-6 shrink-0 place-items-center rounded-full transition-colors hover:bg-white hover:text-ink disabled:opacity-35 disabled:hover:bg-transparent ${active ? "bg-white text-ink" : "text-muted"}`}
    >
      <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}

const MINUS = <path d="M4.5 10h11" />;
const PLUS = <path d="M10 4.5v11M4.5 10h11" />;

/** A closure in the list of accessories: what it is, its two sides, and what can be set on it. */
export function FastenerItem({ pattern, row, lit, onHot, onChange, onRemove }: {
  pattern: Pattern;
  row: Row;
  lit: boolean;
  onHot: (on: boolean) => void;
  onChange: (row: Row) => void;
  onRemove: () => void;
}) {
  const t = useT(M);
  const u = useUnits();
  const { kind, count, size } = row.row;
  const sides = rowSides(pattern, row);
  const told = `${term(sides.a)} ↔ ${sides.same ? t.other(term(sides.b).toLowerCase()) : term(sides.b)}`;
  const name = kind === "zip" ? `${t.kinds.zip} ${u.length(rowLength(pattern, row.a, row.row.to.a), 0)}` : t.count(kind, rowPoints(pattern, row).length);
  const f = FASTENERS[kind];
  const inSeam = kind === "zip" && !!zipSeam(pattern, row);
  const open = Math.round((row.row.open ?? 0) * 100);
  return (
    <li className={`-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 ${lit ? "bg-white" : ""}`} onPointerEnter={() => onHot(true)} onPointerLeave={() => onHot(false)}>
      <span className="grid w-4 shrink-0 place-items-center" aria-hidden>
        <span className={kind === "zip" ? "h-1 w-4 rounded-full" : "size-2 rounded-full"} style={{ background: FASTENER_COLOR[kind] }} />
      </span>
      <span className="min-w-0 flex-1 truncate">
        <span className="font-medium">{name}</span> · {told}
      </span>
      {kind === "zip" ? (
        inSeam ? (
          <span className="shrink-0 text-muted">{t.inSeam}</span>
        ) : (
          <span className="flex shrink-0 items-center rounded-full border border-line bg-white">
            <Step label={t.close} disabled={open <= 0} onClick={() => onChange(withRow(row, { open: Math.max(0, (row.row.open ?? 0) - ZIP_STEP) }))}>
              {MINUS}
            </Step>
            <span className="w-24 text-center tabular-nums">{open ? t.open(open) : t.closed}</span>
            <Step label={t.opening} disabled={open >= 100} onClick={() => onChange(withRow(row, { open: Math.min(1, (row.row.open ?? 0) + ZIP_STEP) }))}>
              {PLUS}
            </Step>
          </span>
        )
      ) : (
        <>
          <span className="flex shrink-0 items-center rounded-full border border-line bg-white">
            <Step label={t.fewer} disabled={count <= ROW_COUNT.min} onClick={() => onChange(withRow(row, { count: count - 1 }))}>
              {MINUS}
            </Step>
            <span className="w-6 text-center tabular-nums">{count}</span>
            <Step label={t.more} disabled={count >= ROW_COUNT.max} onClick={() => onChange(withRow(row, { count: count + 1 }))}>
              {PLUS}
            </Step>
          </span>
          <span className="flex shrink-0 items-center rounded-full border border-line bg-white">
            <Step label={t.smaller} disabled={size <= f.min} onClick={() => onChange(withRow(row, { size: clampSize(kind, size - f.step) }))}>
              {MINUS}
            </Step>
            <span className="w-16 text-center tabular-nums">Ø {u.length(size)}</span>
            <Step label={t.larger} disabled={size >= f.max} onClick={() => onChange(withRow(row, { size: clampSize(kind, size + f.step) }))}>
              {PLUS}
            </Step>
          </span>
          {kind === "button" && (
            <Step label={row.row.vertical ? t.horizontal : t.vertical} active={!!row.row.vertical} onClick={() => onChange(withRow(row, { vertical: !row.row.vertical }))}>
              <path d={row.row.vertical ? "M10 5v10" : "M5 10h10"} strokeWidth="2.4" />
            </Step>
          )}
        </>
      )}
      <Step label={t.remove(name)} onClick={onRemove}>
        <path d="M5 5l10 10M15 5L5 15" />
      </Step>
    </li>
  );
}
