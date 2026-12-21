"use client";

import { useMemo } from "react";
import { FINISH_KINDS, finishesOf, finishLabel, freeRings, ringLabel, withFinish, type Finish, type FinishKind, type FreeRing } from "@/lib/pattern/finish";
import { messages } from "@/lib/i18n";
import type { Pattern } from "@/lib/pattern/types";
import { useUnits } from "./hooks/useSettings";
import { useT } from "./hooks/useT";

const T = messages({
  fr: { finishLength: (length: string) => `${length} de tour` },
  en: { finishLength: (length: string) => `${length} round` },
  es: { finishLength: (length: string) => `${length} de contorno` },
  de: { finishLength: (length: string) => `${length} Umfang` },
});

/** A pair of rings (the two sleeves' hems, the two legs'): told once, and a choice on one is made on both. */
export const ringPair = (r: FreeRing) => `${r.name}/${Math.round(r.length)}`;

/** How one free edge is finished, to choose: on both of a pair. */
export function FinishSelect({ pattern, finishes, ring, kind, onFinishes }: { pattern: Pattern; finishes: readonly Finish[] | undefined; ring: FreeRing; kind: FinishKind; onFinishes: (finishes: Finish[]) => void }) {
  const choose = (next: FinishKind) => {
    let out = [...(finishes ?? [])];
    for (const other of freeRings(pattern)) if (ringPair(other) === ringPair(ring)) out = withFinish(pattern, out, other, next);
    onFinishes(out);
  };
  return (
    <select value={kind} onChange={(e) => choose(e.target.value as FinishKind)} className="rounded-md border border-line bg-white/70 px-2 py-1 text-xs outline-none focus:border-ink">
      {FINISH_KINDS.map((k) => (
        <option key={k} value={k}>
          {finishLabel(k)}
        </option>
      ))}
    </select>
  );
}

/**
 * How each free edge of a pattern is finished (lib/pattern/finish.ts), one choice per ring: in
 * the cutting settings of the pattern tab, and in the 2D editor, where the pieces a finish adds
 * (a neckline's rib band, a bias strip, a facing) are drawn with the pattern's.
 * `active`: the ring pointed at (its key), `onHover`: the edges of the ring pointed at in the list.
 */
export function FinishList({
  pattern,
  finishes,
  onFinishes,
  active,
  onHover,
}: {
  pattern: Pattern;
  finishes: readonly Finish[] | undefined;
  onFinishes: (finishes: Finish[]) => void;
  active?: string | null;
  onHover?: (ring: FreeRing | null) => void;
}) {
  const u = useUnits();
  const t = useT(T);
  const rings = useMemo(() => finishesOf(pattern, finishes), [pattern, finishes]);
  const shown = rings.filter((r, i) => rings.findIndex((o) => ringPair(o.ring) === ringPair(r.ring)) === i);
  return (
    <div className="space-y-2">
      {shown.map(({ ring, kind }) => {
        const on = !!active && rings.some((r) => r.ring.key === active && ringPair(r.ring) === ringPair(ring));
        return (
          <label
            key={ring.key}
            className={`-mx-1 flex items-center justify-between gap-3 rounded-md px-1 text-xs ${on ? "bg-[#ecd1c5]/60" : ""}`}
            onPointerEnter={() => onHover?.(ring)}
            onPointerLeave={() => onHover?.(null)}
          >
            <span>
              <span className="font-medium">{ringLabel(ring)}</span>
              <span className="ml-1 text-muted">· {t.finishLength(u.length(ring.length))}</span>
            </span>
            <FinishSelect pattern={pattern} finishes={finishes} ring={ring} kind={kind} onFinishes={onFinishes} />
          </label>
        );
      })}
    </div>
  );
}
