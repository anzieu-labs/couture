"use client";

import { LOCALE, messages } from "@/lib/i18n";
import type { GarmentDef, GarmentParams } from "@/lib/pattern/garments";
import type { Pattern } from "@/lib/pattern/types";
import { FILLINGS, type Filling } from "@/lib/textiles/fillings";
import { RangeField } from "./RangeField";
import { useLanguage } from "./hooks/useT";
import { Section } from "./Section";

const T = messages({
  fr: {
    filling: "Garniture",
    amount: "Quantité",
    note: "À 100 %, les faces sont pleines sans que le tissu s'étire ; au-delà il se tend (carte « Tension » sur la vue 3D). Le poids est celui de la garniture à acheter.",
  },
  en: {
    filling: "Filling",
    amount: "Amount",
    note: "At 100 %, the faces are full without the fabric stretching; beyond, it gets taut (the “Tension” map on the 3D view). The weight is that of the filling to buy.",
  },
  es: {
    filling: "Relleno",
    amount: "Cantidad",
    note: "Al 100 %, las caras están llenas sin que la tela se estire; por encima, se tensa (mapa «Tensión» en la vista 3D). El peso es el del relleno que hay que comprar.",
  },
  de: {
    filling: "Füllung",
    amount: "Menge",
    note: "Bei 100 % sind die Flächen voll, ohne dass sich der Stoff dehnt; darüber wird er straff (die Karte „Spannung“ in der 3D-Ansicht). Das Gewicht ist das der zu kaufenden Füllung.",
  },
});

interface Props {
  /** The thing being sewn (lib/pattern/garments.ts OBJECTS) and its settings: those of the filling's tab are set here. */
  garment: GarmentDef;
  params: GarmentParams;
  onParams: (p: GarmentParams) => void;
  pattern: Pattern | null;
  filling: Filling;
  onFilling: (id: string) => void;
}



/**
 * The filling's tab, for a thing that is sewn shut and filled (a cushion): what it is filled
 * with — which weighs, and gives it its shape as much as the cloth does — and how much of it.
 * It takes the place of the morphology's tab, which is the body's.
 */
export function StuffingPanel({ garment, params, onParams, pattern, filling, onFilling }: Props) {
  const language = useLanguage();
  const t = T[language];
  const fr = (x: number, digits: number) => x.toLocaleString(LOCALE[language], { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const specs = garment.params.filter((s) => s.tab === "stuffing");
  // What to buy: the volume the pattern asks for, and what that much of this filling weighs.
  const litres = (pattern?.sim?.stuffing ?? 0) * 1000;
  const grams = litres * filling.density;
  return (
    <>
      <Section title={t.filling}>
        <ul className="space-y-2" role="radiogroup" aria-label={t.filling}>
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

      <Section title={t.amount} aside={litres > 0 ? `${fr(litres, 1)} L · ${grams >= 1000 ? `${fr(grams / 1000, 2)} kg` : `${Math.round(grams / 10) * 10} g`}` : undefined}>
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
          {t.note}
        </p>
      </Section>
    </>
  );
}
