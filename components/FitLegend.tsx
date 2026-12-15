"use client";

import { LOCALE, messages } from "@/lib/i18n";
import { FIT_RAMP, FIT_SCALES, type FitMode } from "@/lib/viewer/fitMap";
import type { Ease, EaseLevel } from "@/lib/garment/ease";
import { useUnits } from "./hooks/useSettings";
import { useLanguage } from "./hooks/useT";

const T = messages({
  fr: { loose: "libre", tight: "serré", easy: "à l'aise", close: "près du corps", tooTight: "trop serré", ofFabric: "de ce que le tissu donne", ease: "Aisance", levels: { chest: "poitrine", waist: "taille", hips: "hanches" } as Record<EaseLevel, string>, easeHelp: "Tour du vêtement moins tour du corps, ruban tendu, debout" },
  en: { loose: "loose", tight: "tight", easy: "comfortable", close: "close-fitting", tooTight: "too tight", ofFabric: "of what the fabric gives", ease: "Ease", levels: { chest: "chest", waist: "waist", hips: "hips" } as Record<EaseLevel, string>, easeHelp: "Garment girth minus body girth, tape pulled straight, standing" },
  es: { loose: "holgado", tight: "ajustado", easy: "holgado", close: "ceñido", tooTight: "demasiado ajustado", ofFabric: "de lo que da la tela", ease: "Holgura", levels: { chest: "pecho", waist: "cintura", hips: "cadera" } as Record<EaseLevel, string>, easeHelp: "Contorno de la prenda menos contorno del cuerpo, cinta tensa, de pie" },
  de: { loose: "weit", tight: "eng", easy: "bequem", close: "körpernah", tooTight: "zu eng", ofFabric: "dessen, was der Stoff hergibt", ease: "Bewegungszugabe", levels: { chest: "Brust", waist: "Taille", hips: "Hüfte" } as Record<EaseLevel, string>, easeHelp: "Umfang des Kleidungsstücks minus Körperumfang, Maßband gestrafft, im Stehen" },
});

const format = (mode: FitMode, v: number, locale: string) =>
  mode === "stretch" || mode === "snug" ? `${(v * 100).toLocaleString(locale, { maximumFractionDigits: 1 })}` : String(v);

/** Colour scale of the fit map. */
export function FitLegend({ mode, ease }: { mode: FitMode; ease?: Ease[] | null }) {
  const language = useLanguage();
  const u = useUnits();
  const t = T[language];
  const scale = FIT_SCALES[mode];
  return (
    <div className="w-56 rounded-lg border border-line bg-white/85 px-3 py-2.5 text-[11px] text-muted shadow-sm backdrop-blur">
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="font-semibold text-ink">{scale.label}</span>
        <span>{mode === "snug" ? `${scale.unit} ${t.ofFabric}` : scale.unit}</span>
      </div>
      <div className="h-2 rounded-full" style={{ background: `linear-gradient(to right, ${FIT_RAMP.join(", ")})` }} />
      <div className="mt-1 flex justify-between tabular-nums">
        {scale.ticks.map((t, i) => (
          <span key={t}>
            {format(mode, t, LOCALE[language])}
            {i === scale.ticks.length - 1 ? "+" : ""}
          </span>
        ))}
      </div>
      {mode === "snug" ? (
        // Under half of what the fabric gives, at ease; up to all of it, close-fitting; past it, too tight for this fabric.
        <div className="mt-1 grid grid-cols-[2fr_2fr_1fr]">
          <span>{t.easy}</span>
          <span>{t.close}</span>
          <span className="text-right">{t.tooTight}</span>
        </div>
      ) : (
        <div className="mt-1 flex justify-between">
          <span>{t.loose}</span>
          <span>{t.tight}</span>
        </div>
      )}
      {ease && ease.length > 0 && (
        <div className="mt-2 border-t border-line pt-1.5" title={t.easeHelp}>
          <div className="mb-0.5 font-semibold text-ink">{t.ease}</div>
          {ease.map((e) => {
            const d = e.garment - e.body;
            return (
              <div key={e.level} className="flex justify-between tabular-nums">
                <span>{t.levels[e.level]}</span>
                <span className={d < 0 ? "text-ink" : undefined}>
                  {d >= 0 ? "+" : "−"}
                  {u.length(Math.abs(d))}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
