"use client";

import { useState } from "react";
import type { Girth, GirthTargets } from "@/lib/avatar/fit";
import type { Measurements } from "@/lib/avatar/measure";
import { messages } from "@/lib/i18n";
import { useUnits } from "./hooks/useSettings";
import { useT } from "./hooks/useT";
import { Gloss } from "./Term";

interface Props {
  measurements: Measurements | null;
  statureCm: number;
  onStature: (cm: number) => void;
  targets: GirthTargets;
  onTargets: (t: GirthTargets) => void;
  saturated: Girth[];
  fitting: boolean;
}

/** The measurements and the range each can be set in (cm). */
const FIELDS: { key: "stature" | Girth; min: number; max: number }[] = [
  // From a newborn's (growth.ts) to a tall adult's.
  { key: "stature", min: 45, max: 200 },
  { key: "bust", min: 30, max: 160 },
  { key: "waist", min: 30, max: 150 },
  { key: "hips", min: 30, max: 160 },
];

const T = messages({
  fr: {
    labels: { stature: "Stature", bust: "Poitrine", waist: "Taille", hips: "Hanches" } as Record<"stature" | Girth, string>,
    fitting: "Ajustement du corps…",
    saturated: "Valeur hors de portée des ajustements : modifiez aussi la corpulence ou la musculature.",
    help: (symbol: string) => `En ${symbol}. Saisissez une valeur pour la fixer ; le corps s'y adapte, même quand vous changez la silhouette.`,
    pinned: "Valeur fixée — cliquer pour libérer",
    release: (what: string) => `Libérer ${what}`,
  },
  en: {
    labels: { stature: "Height", bust: "Bust", waist: "Waist", hips: "Hips" },
    fitting: "Fitting the body…",
    saturated: "Value out of the adjustments' reach: change the build or the muscle too.",
    help: (symbol: string) => `In ${symbol}. Type a value to pin it; the body adapts to it, even when you change the silhouette.`,
    pinned: "Pinned value — click to release",
    release: (what: string) => `Release ${what}`,
  },
  es: {
    labels: { stature: "Estatura", bust: "Pecho", waist: "Cintura", hips: "Cadera" },
    fitting: "Ajustando el cuerpo…",
    saturated: "Valor fuera del alcance de los ajustes: cambia también la complexión o la musculatura.",
    help: (symbol: string) => `En ${symbol}. Escribe un valor para fijarlo; el cuerpo se adapta, aunque cambies la silueta.`,
    pinned: "Valor fijado — haz clic para liberarlo",
    release: (what: string) => `Liberar ${what}`,
  },
  de: {
    labels: { stature: "Körpergröße", bust: "Brust", waist: "Taille", hips: "Hüfte" },
    fitting: "Figur wird angepasst…",
    saturated: "Wert außerhalb der Reichweite der Anpassungen: Ändern Sie auch Statur oder Muskeln.",
    help: (symbol: string) => `In ${symbol}. Geben Sie einen Wert ein, um ihn zu fixieren; der Körper passt sich an, auch wenn Sie die Silhouette ändern.`,
    pinned: "Fixierter Wert — klicken zum Lösen",
    release: (what: string) => `Lösen: ${what}`,
  },
});

/** Measurements, readable and editable: typing a girth pins it and the body is fitted to it. */
export function MeasurementsCard({ measurements, statureCm, onStature, targets, onTargets, saturated, fitting }: Props) {
  const { symbol } = useUnits();
  const t = useT(T);
  return (
    <div>
      <div className="grid grid-cols-4 divide-x divide-line rounded-lg border border-line bg-white/60 text-center">
        {FIELDS.map((f) => {
          const pinned = f.key !== "stature" && targets[f.key] !== undefined;
          const measured = f.key === "stature" ? statureCm : measurements?.[f.key];
          return (
            <Field
              key={f.key}
              label={t.labels[f.key]}
              min={f.min}
              max={f.max}
              value={measured}
              pinned={pinned}
              warn={f.key !== "stature" && saturated.includes(f.key)}
              onCommit={(v) => (f.key === "stature" ? onStature(v) : onTargets({ ...targets, [f.key]: v }))}
              onUnpin={() => {
                const next = { ...targets };
                delete next[f.key as Girth];
                onTargets(next);
              }}
            />
          );
        })}
      </div>
      <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
        {fitting ? t.fitting : saturated.length ? t.saturated : t.help(symbol)}
      </p>
    </div>
  );
}

function Field(props: {
  label: string;
  min: number;
  max: number;
  value: number | undefined;
  pinned: boolean;
  warn: boolean;
  onCommit: (v: number) => void;
  onUnpin: () => void;
}) {
  const { label, min, max, value, pinned, warn, onCommit, onUnpin } = props;
  const u = useUnits();
  const t = useT(T);
  const [draft, setDraft] = useState<string | null>(null);
  // Shown and typed in the unit of the settings (whole cm, tenths of an inch); kept in cm.
  const shown = draft ?? (value ? u.number(value, 0) : "");

  const commit = () => {
    if (draft === null) return;
    const v = Number(draft.replace(",", "."));
    setDraft(null);
    if (Number.isFinite(v) && v > 0) onCommit(Math.min(max, Math.max(min, u.toCm(v))));
  };

  return (
    <div className="relative px-1 py-2">
      <label className="block">
        <span className="text-[10px] uppercase tracking-wider text-muted">
          <Gloss>{label}</Gloss>
        </span>
        <input
          inputMode="decimal"
          value={shown}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") setDraft(null);
          }}
          className={`mt-0.5 w-full rounded bg-transparent text-center text-sm font-semibold tabular-nums outline-none focus:bg-white focus:ring-1 focus:ring-ink ${warn ? "text-amber-700" : ""}`}
          aria-label={`${label} en ${u.symbol}`}
        />
      </label>
      {pinned && (
        <button
          type="button"
          onClick={onUnpin}
          title={t.pinned}
          aria-label={t.release(label.toLowerCase())}
          className="absolute right-1 top-1 text-ink hover:text-muted"
        >
          <svg viewBox="0 0 16 16" className="size-3" fill="currentColor" aria-hidden>
            <path d="M5 7V5a3 3 0 1 1 6 0v2h.5A1.5 1.5 0 0 1 13 8.5v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 13.5v-5A1.5 1.5 0 0 1 4.5 7H5Zm1.5 0h3V5a1.5 1.5 0 0 0-3 0v2Z" />
          </svg>
        </button>
      )}
    </div>
  );
}
