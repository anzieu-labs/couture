"use client";

import type { GarmentDef, GarmentParams } from "@/lib/pattern/garments";
import type { Pattern } from "@/lib/pattern/types";
import { FILLINGS, type Filling } from "@/lib/textiles/fillings";
import { RangeField } from "./RangeField";
import { Section } from "./Section";

interface Props {
  /** The thing being sewn (lib/pattern/garments.ts OBJECTS) and its settings: those of the filling's tab are set here. */
  garment: GarmentDef;
  params: GarmentParams;
  onParams: (p: GarmentParams) => void;
  pattern: Pattern | null;
  filling: Filling;
  onFilling: (id: string) => void;
}

const fr = (x: number, digits: number) => x.toFixed(digits).replace(".", ",");

/**
 * The filling's tab, for a thing that is sewn shut and filled (a cushion): what it is filled
 * with — which weighs, and gives it its shape as much as the cloth does — and how much of it.
 * It takes the place of the morphology's tab, which is the body's.
 */
export function StuffingPanel({ garment, params, onParams, pattern, filling, onFilling }: Props) {
  const specs = garment.params.filter((s) => s.tab === "stuffing");
  // What to buy: the volume the pattern asks for, and what that much of this filling weighs.
  const litres = (pattern?.sim?.stuffing ?? 0) * 1000;
  const grams = litres * filling.density;
  return (
    <>
      <Section title="Garniture">
        <ul className="space-y-2" role="radiogroup" aria-label="Garniture">
          {FILLINGS.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                role="radio"
                aria-checked={f.id === filling.id}
                onClick={() => onFilling(f.id)}
                className="w-full rounded-xl border border-line bg-white/60 px-3 py-2.5 text-left transition-colors hover:border-ink aria-checked:border-ink aria-checked:ring-1 aria-checked:ring-ink"
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-[13px] font-semibold">{f.name}</span>
                  <span className="shrink-0 text-[11px] tabular-nums text-muted">{f.density} g/L</span>
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-muted">{f.description}</span>
              </button>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Quantité" aside={litres > 0 ? `${fr(litres, 1)} L · ${grams >= 1000 ? `${fr(grams / 1000, 2)} kg` : `${Math.round(grams / 10) * 10} g`}` : undefined}>
        <div className="space-y-4">
          {specs.map((s) => {
            const v = params[s.key] ?? garment.defaults[s.key];
            return (
              <RangeField
                key={s.key}
                label={s.label}
                min={s.min}
                max={s.max}
                step={s.step}
                value={v}
                display={`${v} ${s.unit ?? ""}`.trim()}
                ends={s.ends}
                onChange={(x) => onParams({ ...params, [s.key]: x })}
                onDoubleClick={() => onParams({ ...params, [s.key]: garment.defaults[s.key] })}
              />
            );
          })}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          À 100 %, les faces sont pleines sans que le tissu s&apos;étire ; au-delà il se tend (carte « Tension » sur la vue 3D). Le poids est celui de la garniture à acheter.
        </p>
      </Section>
    </>
  );
}
