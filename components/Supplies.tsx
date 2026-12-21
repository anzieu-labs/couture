"use client";

import { useMemo } from "react";
import { miniAllowances, miniature, type ExportOptions } from "@/lib/pattern/export";
import { suppliesOf, suppliesTitle, type Supply } from "@/lib/pattern/supplies";
import type { Pattern } from "@/lib/pattern/types";
import type { Textile } from "@/lib/textiles/catalog";
import type { Filling } from "@/lib/textiles/fillings";
import { useUnits } from "./hooks/useSettings";
import { useMarker, type FabricChoice } from "./MarkerSection";
import { Section } from "./Section";
import { Gloss } from "./Term";
import { textileName } from "./TextilePicker";

/** What the supplies are worked out from. */
export interface SuppliesInput {
  /** Null while it is drafted, or when it cannot be cut. */
  pattern: Pattern | null;
  cutting: ExportOptions;
  /** By how much the exports divide the pattern's dimensions (1: full size): what is told is for what is exported. */
  reduce: number;
  textile: Textile;
  fabric: FabricChoice;
  /** What it is filled with (null: it is not), and how many colours its embroidery has (0: none). */
  filling: Filling | null;
  embroidery: number;
}

/** What to buy for the pattern as it is exported (lib/pattern/supplies.ts); empty while there is no pattern to cut. */
export function useSupplies({ pattern, cutting, reduce, textile, fabric, filling, embroidery }: SuppliesInput): Supply[] {
  const u = useUnits();
  const mini = useMemo(() => pattern && miniature(pattern, reduce), [pattern, reduce]);
  // A miniature's allowances are narrowed with it.
  const cutAs = useMemo(() => ({ ...cutting, allowances: miniAllowances(cutting.allowances, reduce) }), [cutting, reduce]);
  const { complete, bought } = useMarker(mini, cutAs, textile, fabric);
  if (!mini) return [];
  return suppliesOf(mini, { allowances: cutAs.allowances, units: u.units, fabric: { name: textileName(textile), width: fabric.width, length: complete ? bought : null, knit: textile.family === "Maille" }, filling, embroidery, reduce });
}

/** The supplies in the panel, on a screen too narrow for the sheet beside the mannequin (WorkshopSheet.tsx), which lists them otherwise. */
export function SuppliesSection(input: SuppliesInput) {
  const supplies = useSupplies(input);
  if (!supplies.length) return null;
  return (
    <div className="min-[56rem]:hidden">
      <Section title={suppliesTitle()} aside={input.reduce > 1 ? `÷ ${input.reduce}` : undefined}>
        <ul className="grid gap-px overflow-hidden rounded-lg border border-line bg-line text-xs">
          {supplies.map((s, i) => (
            <li key={i} className="bg-white px-3 py-2">
              <span className="flex justify-between gap-3">
                <span className="font-medium">
                  <Gloss>{s.label}</Gloss>
                </span>
                <span className="shrink-0 text-right font-medium tabular-nums">{s.quantity}</span>
              </span>
              {(s.detail || s.note) && (
                <span className="mt-0.5 block text-[11px] leading-snug text-muted">
                  <Gloss>{[s.detail, s.note].filter(Boolean).join(". ")}</Gloss>
                </span>
              )}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
