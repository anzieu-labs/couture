"use client";

import { useEffect } from "react";
import { PAPER_IDS, PAPERS } from "@/lib/pattern/export";
import { testSquareLabel } from "@/lib/pattern/sheet";
import { formatLength, UNIT_NAME, UNITS } from "@/lib/units";
import { setSettings, useSettings } from "./hooks/useSettings";
import { Section } from "./Section";

/**
 * The settings, the pickers' twin (TextilePicker.tsx): they take the place of the workshop's
 * side panel while they are changed (Studio.tsx), asked for from the foot of the panel. Each
 * is kept in this browser as soon as it is changed (hooks/useSettings.ts). Escape goes back.
 */
export function SettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const settings = useSettings();
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onClose]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel" role="region" aria-labelledby="settings-title">
      <header className="border-b border-line px-5 pb-3 pt-3 md:pt-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Revenir à l'atelier"
            title="Retour"
            className="grid size-7 shrink-0 place-items-center rounded-full border border-line text-muted transition-colors hover:border-ink hover:text-ink"
          >
            <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <path d="M12 5l-5 5 5 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <h2 id="settings-title" className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight">
            Réglages
          </h2>
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-5 py-5">
        <Section title="Unité de longueur">
          <div className="inline-flex gap-1 rounded-full border border-line bg-white/60 p-1" role="group" aria-label="Unité de longueur">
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
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Mensurations, cotes du patron, marges et métrage s&apos;affichent et se saisissent dans cette unité ({formatLength(92, "cm", 0)} = {formatLength(92, "in", 0)}). Les fichiers
            exportés restent à l&apos;échelle 1 : ce qui y est écrit (taille, marges, carré test de {testSquareLabel(settings.units)}) suit l&apos;unité, le DXF reste tracé en
            millimètres ; l&apos;assistant, lui, parle en centimètres.
          </p>
        </Section>

        <Section title="Papier d'impression">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Papier d'impression">
            {PAPER_IDS.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setSettings({ paper: id })}
                aria-pressed={settings.paper === id}
                title={PAPERS[id].size}
                className="rounded-full border border-line bg-white/60 px-3 py-1 text-xs font-medium text-muted transition-colors hover:text-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
              >
                {PAPERS[id].label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Le PDF du patron est découpé en pages de ce papier ({PAPERS[settings.paper].size}), à imprimer à 100 %. Un PDF prévu pour un autre papier serait rogné ou réduit à
            l&apos;impression.
          </p>
        </Section>

        <p className="text-[11px] leading-relaxed text-muted">Les réglages sont gardés dans ce navigateur, sans compte.</p>
      </div>
    </div>
  );
}
