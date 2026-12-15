"use client";

import { GIRTH_LOCAL_CHANGE, type Girth, type GirthTargets } from "@/lib/avatar/fit";
import { LOCAL_TAPES, localChangeCm, type LocalSpan } from "@/lib/avatar/localMeasures";
import type { Measurements } from "@/lib/avatar/measure";
import { LOCAL_CHANGE_LABELS, MORPHOLOGY_SLIDERS, type Morphology, type SliderDef } from "@/lib/avatar/morphology";
import { messages } from "@/lib/i18n";
import { term } from "@/lib/i18n/terms";
import { useUnits } from "./hooks/useSettings";
import { useT } from "./hooks/useT";
import type { LocalTape } from "./hooks/useLocalSpans";
import { MeasurementsCard } from "./MeasurementsCard";
import { RangeField } from "./RangeField";
import { Section } from "./Section";
import { Gloss } from "./Term";

interface Props {
  value: Morphology;
  onChange: (m: Morphology) => void;
  measurements: Measurements | null;
  presets: Record<string, Morphology>;
  onPreset: (m: Morphology) => void;
  targets: GirthTargets;
  onTargets: (t: GirthTargets) => void;
  saturated: Girth[];
  fitting: boolean;
  /** The local changes ("ajustements de couture") are shown. */
  showLocal: boolean;
  onShowLocal: (show: boolean) => void;
  /** The tape measure of each local change on the body, and what the change adds to it (useLocalSpans); missing while being measured. */
  localTapes: Record<string, LocalTape>;
  localSpans: Record<string, LocalSpan>;
}

const T = messages({
  fr: {
    measurements: "Mensurations",
    silhouette: "Silhouette",
    morphotype: "Morphotype",
    mine: "Mes morphologies",
    local: "Ajustements de couture",
    hide: "Masquer",
    show: "Afficher",
    localHelp: (symbol: string) => `Mesures du corps en ${symbol} (survolez une valeur pour savoir où elle est prise). La stature reste la même : allonger une partie du corps raccourcit un peu les autres.`,
    driven: " · piloté par la mensuration",
    reset: "Réinitialiser les ajustements",
  },
  en: {
    measurements: "Measurements",
    silhouette: "Silhouette",
    morphotype: "Body type",
    mine: "My bodies",
    local: "Fitting adjustments",
    hide: "Hide",
    show: "Show",
    localHelp: (symbol: string) => `Body measurements in ${symbol} (hover a value to see where it is taken). The height stays the same: lengthening one part of the body shortens the others a little.`,
    driven: " · driven by the measurement",
    reset: "Reset the adjustments",
  },
  es: {
    measurements: "Medidas",
    silhouette: "Silueta",
    morphotype: "Morfotipo",
    mine: "Mis morfologías",
    local: "Ajustes de costura",
    hide: "Ocultar",
    show: "Mostrar",
    localHelp: (symbol: string) => `Medidas del cuerpo en ${symbol} (pasa el cursor sobre un valor para saber dónde se toma). La estatura no cambia: alargar una parte del cuerpo acorta un poco las demás.`,
    driven: " · controlado por la medida",
    reset: "Restablecer los ajustes",
  },
  de: {
    measurements: "Maße",
    silhouette: "Silhouette",
    morphotype: "Figurtyp",
    mine: "Meine Figuren",
    local: "Feinanpassungen",
    hide: "Ausblenden",
    show: "Anzeigen",
    localHelp: (symbol: string) => `Körpermaße in ${symbol} (zeigen Sie auf einen Wert, um zu sehen, wo er gemessen wird). Die Körpergröße bleibt gleich: Wird ein Körperteil verlängert, werden die anderen etwas kürzer.`,
    driven: " · vom Maß gesteuert",
    reset: "Anpassungen zurücksetzen",
  },
});

/** Sliders shown for a woman only. */
const FEMALE_ONLY = new Set(["cupsize", "firmness"]);

function sliderDisplay(s: SliderDef, v: number): string {
  if (s.format) return s.format(v);
  if (s.ends) return v < 0.35 ? s.ends[0] : v > 0.65 ? s.ends[2] : s.ends[1];
  return String(v);
}

/**
 * The measure a local change is named after, with the change at `v` (cm): as taken on the
 * body, moved by what the change has added since — the body is measured again once the
 * sliders rest. Null while it is being measured.
 */
function tapeCm(tape: LocalTape | undefined, span: LocalSpan | undefined, v: number): number | null {
  if (!tape) return null;
  return tape.cm + (span ? localChangeCm(span, v) - localChangeCm(span, tape.at) : 0);
}

export function MorphologyPanel(props: Props) {
  const { value, onChange, measurements, presets, onPreset, targets, onTargets, saturated, fitting, showLocal, onShowLocal, localTapes, localSpans } = props;
  const u = useUnits();
  const t = useT(T);
  const driven = new Set(
    (Object.keys(targets) as Girth[]).filter((k) => targets[k] !== undefined).map((k) => GIRTH_LOCAL_CHANGE[k]),
  );
  const localCount = Object.values(value.local).filter((v) => v !== 0).length;
  const setLocal = (key: string, v: number) => onChange({ ...value, local: { ...value.local, [key]: v } });

  return (
    <>
      <Section title={t.measurements}>
        <MeasurementsCard
          measurements={measurements}
          statureCm={value.statureCm}
          onStature={(cm) => onChange({ ...value, statureCm: cm })}
          targets={targets}
          onTargets={onTargets}
          saturated={saturated}
          fitting={fitting}
        />
      </Section>

      {/* Saved bodies are chosen, renamed and deleted in Ma bibliothèque (LibraryModal.tsx); the island saves the one shown. */}
      <Section title={t.silhouette}>
        <div className="mb-4 inline-flex gap-1 rounded-full border border-line bg-white/60 p-1" role="group" aria-label={t.morphotype}>
          {Object.entries(presets).map(([name, preset]) => (
            <button
              key={name}
              type="button"
              onClick={() => preset.gender !== value.gender && onPreset(preset)}
              aria-pressed={preset.gender === value.gender}
              className="rounded-full px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-white"
            >
              {term(name)}
            </button>
          ))}
        </div>
        <div className="space-y-4">
          {MORPHOLOGY_SLIDERS.filter((s) => !(value.gender < 0.5 && FEMALE_ONLY.has(s.key))).map((s) => (
            <RangeField
              key={s.key}
              label={s.label}
              min={s.min}
              max={s.max}
              step={s.step}
              value={value[s.key]}
              display={s.key === "statureCm" ? u.length(value.statureCm, 0) : sliderDisplay(s, value[s.key])}
              ends={s.ends && [s.ends[0], s.ends[2]]}
              onChange={(v) => onChange({ ...value, [s.key]: v })}
            />
          ))}
        </div>
      </Section>

      <section>
        <button
          type="button"
          onClick={() => onShowLocal(!showLocal)}
          aria-expanded={showLocal}
          className="flex w-full items-baseline justify-between text-left"
        >
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            {t.local}
            {localCount ? ` · ${localCount}` : ""}
          </h2>
          <span className="text-xs text-muted">{showLocal ? t.hide : t.show}</span>
        </button>
        {showLocal && (
          <div className="mt-3 space-y-3.5">
            <p className="text-[11px] leading-relaxed text-muted">
{t.localHelp(u.symbol)}
            </p>
            {Object.entries(LOCAL_CHANGE_LABELS).map(([key, label]) => {
              const v = value.local[key] ?? 0;
              const isDriven = driven.has(key);
              const tape = tapeCm(localTapes[key], localSpans[key], v);
              return (
                <RangeField
                  key={key}
                  label={
                    <span className="font-normal">
                      <Gloss>{label}</Gloss>
                      {isDriven && <span className="text-muted">{t.driven}</span>}
                    </span>
                  }
                  min={-1}
                  max={1}
                  step={0.02}
                  value={v}
                  display={<span title={LOCAL_TAPES[key]?.what}>{tape === null ? "…" : u.length(tape)}</span>}
                  disabled={isDriven}
                  onChange={(x) => setLocal(key, x)}
                  onDoubleClick={() => setLocal(key, 0)}
                />
              );
            })}
            {localCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onTargets({});
                  onChange({ ...value, local: {} });
                }}
                className="text-xs font-medium text-muted underline underline-offset-2 hover:text-ink"
              >
                {t.reset}
              </button>
            )}
          </div>
        )}
      </section>
    </>
  );
}
