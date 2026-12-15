"use client";

import { useEffect } from "react";
import { testSquareLabel } from "@/lib/pattern/sheet";
import { useAccount } from "@/lib/account/client";
import { messages } from "@/lib/i18n";
import { formatLength, UNIT_NAME, UNITS } from "@/lib/units";
import { setSettings, useSettings } from "./hooks/useSettings";
import { useT } from "./hooks/useT";
import { LanguageSelect } from "./LanguageSelect";
import { Section } from "./Section";

const T = messages({
  fr: {
    tips: "Infobulles",
    tipsToggle: "Souligner les termes techniques",
    tipsNote: "Les mots de couture et de broderie sont soulignés en pointillés : survolez-les pour une explication, souvent illustrée.",
    title: "Réglages",
    close: "Fermer les réglages",
    closeShort: "Fermer",
    language: "Langue",
    languageNote: "La langue de l'atelier, de ses exports (instructions, ordre de montage) et des réponses de l'assistant.",
    unit: "Unité de longueur",
    unitNote: (cm: string, inch: string, square: string) =>
      `Mensurations, cotes du patron, marges et métrage s'affichent et se saisissent dans cette unité (${cm} = ${inch}). Les fichiers exportés restent à l'échelle 1 : ce qui y est écrit (taille, marges, carré test de ${square}) suit l'unité, le DXF reste tracé en millimètres ; l'assistant, lui, parle en centimètres.`,
    saved: "Les réglages et votre atelier sont enregistrés sur votre compte, automatiquement.",
    guest: "Vous n'êtes pas connecté : les réglages et votre atelier durent le temps de cette visite. Connectez-vous pour les retrouver la prochaine fois.",
    unsaved: "Connecté, mais l'enregistrement n'est pas disponible sur ce serveur : les réglages durent le temps de cette visite.",
  },
  en: {
    tips: "Tooltips",
    tipsToggle: "Underline technical terms",
    tipsNote: "Sewing and embroidery words are underlined with dots: hover them for an explanation, often with a drawing.",
    title: "Settings",
    close: "Close the settings",
    closeShort: "Close",
    language: "Language",
    languageNote: "The language of the workshop, of its exports (instructions, sewing order) and of the assistant's answers.",
    unit: "Length unit",
    unitNote: (cm: string, inch: string, square: string) =>
      `Measurements, pattern dimensions, seam allowances and yardage are shown and typed in this unit (${cm} = ${inch}). Exported files stay at full scale: what is written on them (size, allowances, ${square} test square) follows the unit, the DXF is still drawn in millimetres; the assistant speaks in centimetres.`,
    saved: "Your settings and your workshop are saved to your account automatically.",
    guest: "You are not signed in: your settings and your workshop last for this visit only. Sign in to find them again next time.",
    unsaved: "Signed in, but saving is not available on this server: your settings last for this visit only.",
  },
  es: {
    tips: "Información emergente",
    tipsToggle: "Subrayar los términos técnicos",
    tipsNote: "Las palabras de costura y bordado se subrayan con puntos: pasa el cursor por encima para ver una explicación, a menudo ilustrada.",
    title: "Ajustes",
    close: "Cerrar los ajustes",
    closeShort: "Cerrar",
    language: "Idioma",
    languageNote: "El idioma del taller, de sus exportaciones (instrucciones, orden de montaje) y de las respuestas del asistente.",
    unit: "Unidad de longitud",
    unitNote: (cm: string, inch: string, square: string) =>
      `Las medidas, cotas del patrón, márgenes y metraje se muestran y se escriben en esta unidad (${cm} = ${inch}). Los archivos exportados quedan a escala 1: lo que llevan escrito (talla, márgenes, cuadrado de prueba de ${square}) sigue la unidad, el DXF se sigue trazando en milímetros; el asistente habla en centímetros.`,
    saved: "Tus ajustes y tu taller se guardan automáticamente en tu cuenta.",
    guest: "No has iniciado sesión: tus ajustes y tu taller duran lo que dura esta visita. Inicia sesión para recuperarlos la próxima vez.",
    unsaved: "Sesión iniciada, pero el guardado no está disponible en este servidor: los ajustes duran lo que dura esta visita.",
  },
  de: {
    tips: "Tooltips",
    tipsToggle: "Fachbegriffe unterstreichen",
    tipsNote: "Näh- und Stickbegriffe sind gepunktet unterstrichen: Fahren Sie mit der Maus darüber für eine Erklärung, oft mit Zeichnung.",
    title: "Einstellungen",
    close: "Einstellungen schließen",
    closeShort: "Schließen",
    language: "Sprache",
    languageNote: "Die Sprache des Ateliers, seiner Exporte (Anleitungen, Nähreihenfolge) und der Antworten des Assistenten.",
    unit: "Längeneinheit",
    unitNote: (cm: string, inch: string, square: string) =>
      `Maße, Schnittmustermaße, Nahtzugaben und Stoffverbrauch werden in dieser Einheit angezeigt und eingegeben (${cm} = ${inch}). Exportierte Dateien bleiben in Originalgröße: Was darauf steht (Größe, Zugaben, ${square}-Testquadrat) folgt der Einheit, die DXF wird weiterhin in Millimetern gezeichnet; der Assistent spricht in Zentimetern.`,
    saved: "Ihre Einstellungen und Ihr Atelier werden automatisch in Ihrem Konto gespeichert.",
    guest: "Sie sind nicht angemeldet: Ihre Einstellungen und Ihr Atelier gelten nur für diesen Besuch. Melden Sie sich an, um sie beim nächsten Mal wiederzufinden.",
    unsaved: "Angemeldet, aber Speichern ist auf diesem Server nicht verfügbar: Ihre Einstellungen gelten nur für diesen Besuch.",
  },
});

/**
 * The settings (the language, the length unit; the paper of the PDF is chosen where it is exported, PatternPanel.tsx), in a menu that opens under « Réglages » at the top right of the workshop, as the
 * account's does (Studio.tsx). Each is saved on the signed-in person's account as soon as it is
 * changed, and lasts the visit for someone not signed in (hooks/useSettings.ts). Escape closes it.
 */
export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const settings = useSettings();
  const t = useT(T);
  const account = useAccount();
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onClose]);

  return (
    <div className="flex min-h-0 flex-col" role="region" aria-labelledby="settings-title">
      <header className="flex items-center gap-2 px-5 pt-4">
        <h2 id="settings-title" className="min-w-0 flex-1 truncate font-serif text-2xl leading-tight">
          {t.title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          title={t.closeShort}
          className="grid size-7 shrink-0 place-items-center rounded-full border border-line text-muted transition-colors hover:border-ink hover:text-ink"
        >
          <svg viewBox="0 0 20 20" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
            <path d="M5 5l10 10M15 5L5 15" />
          </svg>
        </button>
      </header>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 pb-5 pt-4">
        <Section title={t.language}>
          <LanguageSelect label={t.language} />
          <p className="mt-2 text-[11px] leading-relaxed text-muted">{t.languageNote}</p>
        </Section>

        <Section title={t.unit}>
          <div className="inline-flex gap-1 rounded-full border border-line bg-white/60 p-1" role="group" aria-label={t.unit}>
            {UNITS.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setSettings({ units: u })}
                aria-pressed={settings.units === u}
                className="rounded-full px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-white"
              >
                {UNIT_NAME[u]}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">{t.unitNote(formatLength(92, "cm", 0), formatLength(92, "in", 0), testSquareLabel(settings.units))}</p>
        </Section>

        <Section title={t.tips}>
          <label className="flex cursor-pointer items-center justify-between gap-3 text-xs font-medium">
            {t.tipsToggle}
            <input
              type="checkbox"
              role="switch"
              checked={settings.glossary}
              onChange={(e) => setSettings({ glossary: e.target.checked })}
              className="peer sr-only"
            />
            <span
              aria-hidden
              className="relative h-5 w-9 shrink-0 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-ink peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-ink peer-focus-visible:ring-offset-1"
            />
          </label>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">{t.tipsNote}</p>
        </Section>

        <p className="text-[11px] leading-relaxed text-muted">{account.status === "signed-in" ? (account.saving ? t.saved : t.unsaved) : t.guest}</p>
      </div>
    </div>
  );
}
