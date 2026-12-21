"use client";

import { messages } from "@/lib/i18n";
import { term } from "@/lib/i18n/terms";
import type { P2 } from "@/lib/pattern/curves";
import type { Piece } from "@/lib/pattern/types";
import { outline } from "@/lib/pattern/validate";
import { useT } from "./hooks/useT";

const T = messages({
  fr: { pieces: "Pièces du patron", all: "Toutes" },
  en: { pieces: "Pattern pieces", all: "All" },
  es: { pieces: "Piezas del patrón", all: "Todas" },
  de: { pieces: "Schnittteile", all: "Alle" },
});

/** A piece in the strip; `added`: the finish of an edge adds it (a facing, a rib band). */
export interface StripPiece {
  piece: Piece;
  added: boolean;
}

/** The room a piece's picture has (its own units), and what is left round it. */
const PICTURE = { width: 100, height: 72, added: 34, margin: 5 };

function Picture({ pieces, height, lit, marks }: { pieces: { piece: Piece; dx: number }[]; height: number; lit: boolean; marks?: ReadonlySet<string> }) {
  const all = pieces.flatMap(({ piece, dx }) => outline(piece).map(([x, y]): P2 => [x + dx, y]));
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const k = Math.min((PICTURE.width - 2 * PICTURE.margin) / (maxX - minX || 1), (height - 2 * PICTURE.margin) / (maxY - minY || 1));
  const at = ([x, y]: P2, dx: number) => `${(PICTURE.width / 2 + (x + dx - (minX + maxX) / 2) * k).toFixed(1)},${(height / 2 - (y - (minY + maxY) / 2) * k).toFixed(1)}`;
  return (
    <svg viewBox={`0 0 ${PICTURE.width} ${height}`} className="w-11 max-w-full md:w-full" aria-hidden>
      {pieces.map(({ piece, dx }) => (
        <g key={piece.id}>
          <polygon points={outline(piece).map((p) => at(p, dx)).join(" ")} fill={lit ? "#ecd1c5" : "white"} stroke="var(--color-ink)" strokeWidth={1.2} strokeLinejoin="round" />
          {marks && piece.edges.map((e) => marks.has(`${piece.id}/${e.id}`) && <polyline key={e.id} points={e.pts.map((p) => at(p, dx)).join(" ")} fill="none" stroke="#c0643e" strokeWidth={3.5} strokeLinecap="round" />)}
        </g>
      ))}
    </svg>
  );
}

/**
 * The pieces of the pattern, one under the other beside what the 2D editor shows (side by side
 * above it on a phone): the one chosen is the one drawn, or found on the fabric. `current`: its
 * id, null for all of them together; `lit`: the name of the piece pointed at on the garment,
 * `marks`: the edges shown (`piece/edge`: a seam pointed at in the list), whichever piece is drawn.
 */
export function PieceStrip({ pieces, current, lit, marks, onPick, children }: {
  pieces: readonly StripPiece[];
  current: string | null;
  lit: string | null;
  marks: ReadonlySet<string>;
  onPick: (id: string | null) => void;
  children?: React.ReactNode;
}) {
  const t = useT(T);
  const own = pieces.filter((p) => !p.added);
  // All of them: their outlines side by side, at one scale.
  const together: { piece: Piece; dx: number }[] = [];
  let x = 0;
  for (const { piece } of own) {
    const xs = outline(piece).map((p) => p[0]), left = Math.min(...xs), right = Math.max(...xs);
    together.push({ piece, dx: x - left });
    x += right - left + 6;
  }
  const button = "flex shrink-0 flex-col items-center gap-0.5 rounded-xl border px-1.5 pb-1.5 pt-1 text-center text-[11px] font-medium leading-tight transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-white border-transparent md:w-full";
  return (
    <div className="flex shrink-0 items-stretch gap-1.5 overflow-x-auto border-b border-line bg-panel px-2 py-1 [scrollbar-width:thin] md:w-28 md:flex-col md:py-2 md:overflow-y-auto md:overflow-x-hidden md:border-b-0 md:border-r" role="group" aria-label={t.pieces}>
      {own.length > 1 && (
        <button type="button" aria-pressed={current === null} onClick={() => onPick(null)} className={button}>
          <Picture pieces={together} height={PICTURE.added} lit={false} />
          {t.all}
        </button>
      )}
      {pieces.map(({ piece, added }) => {
        const [first, ...rest] = term(piece.name).split(" · ");
        return (
          <button key={piece.id} type="button" aria-pressed={current === piece.id} onClick={() => onPick(piece.id)} className={button}>
            <Picture pieces={[{ piece, dx: 0 }]} height={added ? PICTURE.added : PICTURE.height} lit={lit === piece.name} marks={marks} />
            <span className="max-w-24 break-words">
              {first}
              {piece.quantity > 1 && ` ×${piece.quantity}`}
              {rest.length > 0 && <span className="block font-normal text-muted">{rest.join(" · ")}</span>}
            </span>
          </button>
        );
      })}
      {children}
    </div>
  );
}
