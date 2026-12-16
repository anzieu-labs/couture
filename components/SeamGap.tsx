"use client";

import { messages } from "@/lib/i18n";
import { seamGapTone, type SeamGapTone } from "@/lib/pattern/free";
import { useUnits } from "./hooks/useSettings";
import { useT } from "./hooks/useT";

const T = messages({
  fr: { same: "même longueur", ease: "embu", off: "écart" },
  en: { same: "same length", ease: "ease", off: "gap" },
  es: { same: "misma longitud", ease: "embebido", off: "diferencia" },
  de: { same: "gleiche Länge", ease: "Einhalten", off: "Unterschied" },
});

/** Colours of a gap between two edges to be sewn: green, orange (eased in), red. */
export const GAP_COLORS: Record<SeamGapTone, { ink: string; bg: string }> = {
  same: { ink: "#2f7a3e", bg: "#e5f3e8" },
  ease: { ink: "#a8621b", bg: "#fbeedc" },
  off: { ink: "#b2442f", bg: "#fdecea" },
};

/**
 * Next to the pointer while the "Couture" tool's second edge is pointed at (in the 2D editor
 * or on the garment): the two edges' lengths and how they compare (lib/pattern/free.ts
 * seamGapTone). `a`: the first edge's length (null: none yet, `b` is told alone), `b`: the second's (cm); `x`, `y`: the pointer (px, in the window).
 */
export function SeamGap({ a, b, x, y }: { a: number | null; b: number; x: number; y: number }) {
  const t = useT(T);
  const u = useUnits();
  // No first edge yet (a stretch of the first being chosen): its length alone.
  if (a === null)
    return (
      <div className="pointer-events-none fixed z-40 whitespace-nowrap rounded-md border border-line bg-white px-2 py-1 text-[11px] font-semibold tabular-nums leading-tight shadow-sm" style={{ left: x + 16, top: y + 16 }} role="status">
        {u.length(b)}
      </div>
    );
  const diff = b - a;
  const tone = seamGapTone(diff);
  const color = GAP_COLORS[tone];
  const signed = `${diff > 0 ? "+" : diff < 0 ? "−" : "±"}${u.length(Math.abs(diff))}`;
  return (
    <div
      className="pointer-events-none fixed z-40 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] leading-tight shadow-sm"
      style={{ left: x + 16, top: y + 16, color: color.ink, background: color.bg, borderColor: color.ink + "40" }}
      role="status"
    >
      <span className="tabular-nums">
        {u.number(a)} / {u.length(b)}
      </span>
      <span className="font-semibold">
        {" · "}
        {tone === "same" ? t.same : `${t[tone]} ${signed}`}
      </span>
    </div>
  );
}
