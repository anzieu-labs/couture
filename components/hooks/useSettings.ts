"use client";

import { useMemo, useSyncExternalStore } from "react";
import { accountDocument, onAccount, saveDocument } from "@/lib/account/client";
import { browserLanguage, isLanguage, type Language } from "@/lib/i18n/languages";
import { DEFAULT_PAPER, isPaper, type PaperId } from "@/lib/pattern/export";
import { formatFabricLength, formatLength, fromCm, isUnits, lengthNumber, toCm, UNIT_SYMBOL, type Units } from "@/lib/units";

/**
 * The visitor's settings, shared by every component that reads them: one store for the page,
 * kept on the signed-in person's account (lib/account/client.ts) — for someone not signed in,
 * for the visit only. Apart from the workshop's memory (Studio.tsx): the settings are how the
 * app is used, not what is being made in it.
 */
export interface Settings {
  /** The unit lengths are shown and typed in (lib/units.ts). */
  units: Units;
  /** The paper the pattern is printed on (the tiled PDF). */
  paper: PaperId;
  /** The language of the app (lib/i18n): the browser's, until one is chosen. */
  language: Language;
  /** The sewing words underlined and explained on hover (components/Term.tsx): on unless turned off. */
  glossary: boolean;
}

export const DEFAULT_SETTINGS: Settings = { units: "cm", paper: DEFAULT_PAPER, language: "fr", glossary: true };

/** Where office paper is Letter rather than A4: the paper a visitor from there starts with. */
const LETTER_REGIONS = new Set(["US", "CA", "MX", "PH", "CL", "CO", "VE", "GT", "CR", "PA", "DO", "PR"]);

function localPaper(): PaperId {
  try {
    const region = new Intl.Locale(navigator.language).maximize().region;
    return region && LETTER_REGIONS.has(region) ? "letter" : DEFAULT_PAPER;
  } catch {
    return DEFAULT_PAPER;
  }
}

/** Settings read back from the account: what is missing or unreadable is as the app starts in this browser. */
function parse(kept: unknown): Settings {
  const k = (kept && typeof kept === "object" ? kept : {}) as Record<string, unknown>;
  return {
    units: isUnits(k.units) ? k.units : DEFAULT_SETTINGS.units,
    paper: isPaper(k.paper) ? k.paper : localPaper(),
    language: isLanguage(k.language) ? k.language : browserLanguage(),
    glossary: typeof k.glossary === "boolean" ? k.glossary : DEFAULT_SETTINGS.glossary,
  };
}

// The snapshot is the same object until the settings change (useSyncExternalStore compares them).
let current: Settings | null = null;
const listeners = new Set<() => void>();

function read(): Settings {
  return (current ??= parse(accountDocument("settings")));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // The account read: its settings replace the browser's.
  const off = onAccount(() => {
    current = null;
    listener();
  });
  return () => {
    listeners.delete(listener);
    off();
  };
}

export function setSettings(change: Partial<Settings>) {
  current = { ...read(), ...change };
  saveDocument("settings", current);
  for (const listener of listeners) listener();
}

/** The settings: as the app starts on the server and while the page hydrates, then the visitor's own. */
export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_SETTINGS);
}

/**
 * Lengths in the unit of the settings. Everything stays in cm underneath: `length` writes a
 * length in cm with its symbol (`digits`: the decimals it would have in cm), `number` without,
 * `fabric` as fabric is bought (metres, or inches), and `toCm` reads back a number typed in the unit.
 */
export function useUnits() {
  const { units } = useSettings();
  return useMemo(
    () => ({
      units,
      symbol: UNIT_SYMBOL[units],
      length: (cm: number, digits = 1) => formatLength(cm, units, digits),
      number: (cm: number, digits = 1) => lengthNumber(cm, units, digits),
      fabric: (cm: number) => formatFabricLength(cm, units),
      fromCm: (cm: number) => fromCm(cm, units),
      toCm: (v: number) => toCm(v, units),
    }),
    [units],
  );
}
