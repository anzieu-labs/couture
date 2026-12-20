"use client";

import { useState } from "react";
import { GIRTH_LOCAL_CHANGE, type Girth, type GirthTargets } from "@/lib/avatar/fit";
import { LOCAL_TAPES, localChangeCm, localValueFor, type LocalSpan } from "@/lib/avatar/localMeasures";
import type { Measurements } from "@/lib/avatar/measure";
import { ADULT_AGE, canBePregnant, childSize, followStature, PREGNANCY_MONTHS, statureRange } from "@/lib/avatar/growth";
import { LETTER_SIZES, letterSizeOf, sizeBody, sizeInterval, sizeTargets, type LetterSize } from "@/lib/avatar/sizes";
import { AGE_STOPS, ageStop, LOCAL_CHANGE_LABELS, MORPHOLOGY_SLIDERS, type Morphology, type SliderDef } from "@/lib/avatar/morphology";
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
    localHelp: (symbol: string) => `Mesures du corps en ${symbol} (survolez une valeur pour savoir où elle est prise, tapez-en une pour la fixer). La stature reste la même : allonger une partie du corps raccourcit un peu les autres.`,
    driven: " · piloté par la mensuration",
    reset: "Réinitialiser les ajustements",
    ages: { baby: "Bébé", child: "Enfant", teen: "Ado", adult: "Adulte" },
    ageGroup: "Âge",
    boy: "Garçon",
    girl: "Fille",
    size: (n: number) => `T. ${n}`,
    sizeHelp: "Taille de vêtement enfant (stature en cm, norme EN 13402) ; les tours suivent les tableaux de mensurations par taille.",
    letterSize: "Taille standard",
    letterHelp: (size: string, lo: number, hi: number, women: boolean) => `${size} : tour de ${women ? "poitrine" : "thorax"} de ${lo} à ${hi} cm (EN 13402-3). Pose la stature, la corpulence et les tours de poitrine, taille et hanches du tableau de mensurations.`,
    pregnancy: "Grossesse",
    notPregnant: "Non",
    months: (n: number) => `${String(n).replace(".", ",")} mois`,
  },
  en: {
    measurements: "Measurements",
    silhouette: "Silhouette",
    morphotype: "Body type",
    mine: "My bodies",
    local: "Fitting adjustments",
    hide: "Hide",
    show: "Show",
    localHelp: (symbol: string) => `Body measurements in ${symbol} (hover a value to see where it is taken, type one to set it). The height stays the same: lengthening one part of the body shortens the others a little.`,
    driven: " · driven by the measurement",
    reset: "Reset the adjustments",
    ages: { baby: "Baby", child: "Child", teen: "Teen", adult: "Adult" },
    ageGroup: "Age",
    boy: "Boy",
    girl: "Girl",
    size: (n: number) => `Size ${n}`,
    sizeHelp: "Children's clothing size (height in cm, EN 13402); the girths follow the body measurement charts for that size.",
    letterSize: "Standard size",
    letterHelp: (size: string, lo: number, hi: number, women: boolean) => `${size}: ${women ? "bust" : "chest"} girth ${lo} to ${hi} cm (EN 13402-3). Sets the height, the build and the bust, waist and hip girths of the size chart.`,
    pregnancy: "Pregnancy",
    notPregnant: "No",
    months: (n: number) => `${n} month${n > 1 ? "s" : ""}`,
  },
  es: {
    measurements: "Medidas",
    silhouette: "Silueta",
    morphotype: "Morfotipo",
    mine: "Mis morfologías",
    local: "Ajustes de costura",
    hide: "Ocultar",
    show: "Mostrar",
    localHelp: (symbol: string) => `Medidas del cuerpo en ${symbol} (pasa el cursor sobre un valor para saber dónde se toma, escribe uno para fijarlo). La estatura no cambia: alargar una parte del cuerpo acorta un poco las demás.`,
    driven: " · controlado por la medida",
    reset: "Restablecer los ajustes",
    ages: { baby: "Bebé", child: "Niño", teen: "Adolescente", adult: "Adulto" },
    ageGroup: "Edad",
    boy: "Niño",
    girl: "Niña",
    size: (n: number) => `T. ${n}`,
    sizeHelp: "Talla infantil (estatura en cm, norma EN 13402); los contornos siguen las tablas de medidas de esa talla.",
    letterSize: "Talla estándar",
    letterHelp: (size: string, lo: number, hi: number, women: boolean) => `${size}: contorno de ${women ? "pecho" : "tórax"} de ${lo} a ${hi} cm (EN 13402-3). Fija la estatura, la complexión y los contornos de pecho, cintura y cadera de la tabla de medidas.`,
    pregnancy: "Embarazo",
    notPregnant: "No",
    months: (n: number) => `${String(n).replace(".", ",")} mes${n > 1 ? "es" : ""}`,
  },
  de: {
    measurements: "Maße",
    silhouette: "Silhouette",
    morphotype: "Figurtyp",
    mine: "Meine Figuren",
    local: "Feinanpassungen",
    hide: "Ausblenden",
    show: "Anzeigen",
    localHelp: (symbol: string) => `Körpermaße in ${symbol} (zeigen Sie auf einen Wert, um zu sehen, wo er gemessen wird, oder tippen Sie einen ein, um ihn festzulegen). Die Körpergröße bleibt gleich: Wird ein Körperteil verlängert, werden die anderen etwas kürzer.`,
    driven: " · vom Maß gesteuert",
    reset: "Anpassungen zurücksetzen",
    ages: { baby: "Baby", child: "Kind", teen: "Teenager", adult: "Erwachsen" },
    ageGroup: "Alter",
    boy: "Junge",
    girl: "Mädchen",
    size: (n: number) => `Gr. ${n}`,
    sizeHelp: "Kindergröße (Körpergröße in cm, EN 13402); die Umfänge folgen den Maßtabellen dieser Größe.",
    letterSize: "Standardgröße",
    letterHelp: (size: string, lo: number, hi: number) => `${size}: Brustumfang ${lo} bis ${hi} cm (EN 13402-3). Setzt Körpergröße, Statur sowie Brust-, Taillen- und Hüftumfang der Maßtabelle.`,
    pregnancy: "Schwangerschaft",
    notPregnant: "Nein",
    months: (n: number) => `${String(n).replace(".", ",")} Monat${n > 1 ? "e" : ""}`,
  },
});

/** Sliders shown for a woman only, from the age a bust develops. */
const FEMALE_ONLY = new Set(["cupsize", "firmness"]);
const BUST_FROM = 10;

/** Quick ages, as an avatar library offers them: a baby, a child, a teenager, an adult (CLO 3D's kid and adult avatars). */
const AGE_GROUPS = [
  { id: "baby", age: 0.5, upTo: 2 },
  { id: "child", age: 6, upTo: 12 },
  { id: "teen", age: 14, upTo: ADULT_AGE },
  { id: "adult", age: 30, upTo: Infinity },
] as const;

/**
 * The morphology at another age or sex: the stature keeps its place among its age group
 * (growth.ts followStature) and a pregnancy ends where it cannot be.
 */
function moved(m: Morphology, to: { gender?: number; ageYears?: number }): Morphology {
  const next = { gender: to.gender ?? m.gender, ageYears: to.ageYears ?? m.ageYears };
  const out: Morphology = { ...m, ...next, statureCm: followStature(m, next) };
  if (!canBePregnant(next.gender, next.ageYears)) delete out.pregnancy;
  return out;
}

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

/**
 * A local change's measure, written in the unit of the settings and typed over: the change is
 * set to what adds the difference (localValueFor), the nearest it reaches beyond its range. The
 * body is measured again afterwards, a few millimetres off at most (the span is interpolated).
 */
function TapeInput({ cm, label, title, disabled, onCommit }: { cm: number | null; label: string; title?: string; disabled?: boolean; onCommit: (cm: number) => void }) {
  const u = useUnits();
  const [draft, setDraft] = useState<string | null>(null);
  if (cm === null) return <span>…</span>;
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft.replace(",", "."));
    setDraft(null);
    if (Number.isFinite(v) && v > 0) onCommit(u.toCm(v));
  };
  return (
    <span className="inline-flex items-baseline gap-1" title={title}>
      <input
        inputMode="decimal"
        value={draft ?? u.number(cm)}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setDraft(null);
        }}
        className="w-12 rounded border border-transparent bg-transparent px-1 text-right tabular-nums outline-none hover:border-line focus:border-ink focus:bg-white focus:text-ink"
        aria-label={`${label} (${u.symbol})`}
      />
      <span>{u.symbol}</span>
    </span>
  );
}

export function MorphologyPanel(props: Props) {
  const { value, onChange, measurements, presets, onPreset, targets, onTargets, saturated, fitting, showLocal, onShowLocal, localTapes, localSpans } = props;
  const u = useUnits();
  const t = useT(T);
  const driven = new Set(
    (Object.keys(targets) as Girth[]).filter((k) => targets[k] !== undefined).map((k) => GIRTH_LOCAL_CHANGE[k]),
  );
  const localCount = Object.values(value.local).filter((v) => v !== 0).length;
  const child = value.ageYears < ADULT_AGE;
  /** The size the body wears by its chest or bust (EN 13402-3), once measured. */
  const currentSize = !child && measurements ? letterSizeOf(value.gender, measurements) : null;
  /**
   * A letter size, as an avatar's size presets: the chart's stature, build and musculature, and its chest or
   * bust, waist and hips pinned (fit.ts), so they hold while the other sliders move. The other
   * fitting adjustments are kept.
   */
  const applySize = (size: LetterSize) => {
    const b = sizeBody(value.gender, size);
    const local = { ...value.local };
    for (const key of Object.values(GIRTH_LOCAL_CHANGE)) delete local[key];
    onChange({ ...value, statureCm: b.statureCm, weight: b.weight, muscle: b.muscle, local });
    onTargets(sizeTargets(b));
  };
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
              // A child changes sex at its age (a girl of 6 becomes a boy of 6); an adult takes the preset.
              onClick={() => preset.gender !== value.gender && onPreset(child ? moved({ ...preset, ageYears: value.ageYears, statureCm: value.statureCm, gender: value.gender }, { gender: preset.gender }) : preset)}
              aria-pressed={preset.gender === value.gender}
              className="rounded-full px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-white"
            >
              {value.ageYears < 15 ? (preset.gender >= 0.5 ? t.girl : t.boy) : term(name)}
            </button>
          ))}
        </div>
        <div className="mb-4 ml-2 inline-flex gap-1 rounded-full border border-line bg-white/60 p-1" role="group" aria-label={t.ageGroup}>
          {AGE_GROUPS.map((g, i) => {
            const on = value.ageYears < g.upTo && (i === 0 || value.ageYears >= AGE_GROUPS[i - 1].upTo);
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => !on && onChange(moved(value, { ageYears: g.age }))}
                aria-pressed={on}
                className="rounded-full px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-white"
              >
                {t.ages[g.id]}
              </button>
            );
          })}
        </div>
        {!child && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">{t.letterSize}</span>
            <div className="inline-flex gap-1 rounded-full border border-line bg-white/60 p-1" role="group" aria-label={t.letterSize}>
              {LETTER_SIZES.map((size) => {
                const [lo, hi] = sizeInterval(value.gender, size);
                return (
                  <button
                    key={size}
                    type="button"
                    title={t.letterHelp(size, lo, hi, value.gender >= 0.5)}
                    onClick={() => applySize(size)}
                    aria-pressed={size === currentSize}
                    className="rounded-full px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-white"
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="space-y-4">
          {MORPHOLOGY_SLIDERS.filter((s) => !((value.gender < 0.5 || value.ageYears < BUST_FROM) && FEMALE_ONLY.has(s.key))).map((s) => {
            if (s.key === "ageYears") {
              // By stops: months for a baby, then years (AGE_STOPS); a child's stature follows its age.
              const size = childSize(value.ageYears, value.statureCm);
              return (
                <RangeField
                  key={s.key}
                  label={s.label}
                  min={0}
                  max={AGE_STOPS.length - 1}
                  step={1}
                  value={ageStop(value.ageYears)}
                  display={
                    <>
                      {sliderDisplay(s, value.ageYears)}
                      {size !== null && <span title={t.sizeHelp}> · {t.size(size)}</span>}
                    </>
                  }
                  onChange={(i) => onChange(moved(value, { ageYears: AGE_STOPS[i] }))}
                />
              );
            }
            const [min, max] = s.key === "statureCm" ? statureRange(value.gender, value.ageYears) : [s.min, s.max];
            return (
              <RangeField
                key={s.key}
                label={s.label}
                min={min}
                max={max}
                step={s.step}
                value={value[s.key]}
                display={s.key === "statureCm" ? u.length(value.statureCm, 0) : sliderDisplay(s, value[s.key])}
                ends={s.ends && [s.ends[0], s.ends[2]]}
                onChange={(v) => onChange({ ...value, [s.key]: v })}
              />
            );
          })}
          {canBePregnant(value.gender, value.ageYears) && (
            <RangeField
              label={t.pregnancy}
              min={0}
              max={PREGNANCY_MONTHS}
              step={0.5}
              value={value.pregnancy ?? 0}
              display={value.pregnancy ? t.months(value.pregnancy) : t.notPregnant}
              onChange={(v) => onChange({ ...value, pregnancy: v })}
              onDoubleClick={() => onChange({ ...value, pregnancy: 0 })}
            />
          )}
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
                  display={
                    <TapeInput
                      cm={tape}
                      label={term(label)}
                      title={LOCAL_TAPES[key]?.what}
                      disabled={isDriven || !localSpans[key]}
                      onCommit={(goal) => {
                        const span = localSpans[key], at = localTapes[key];
                        if (!span || !at) return;
                        // What the change adds at 0: the measure as taken, less what it added then.
                        setLocal(key, localValueFor(span, goal - (at.cm - localChangeCm(span, at.at))));
                      }}
                    />
                  }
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
