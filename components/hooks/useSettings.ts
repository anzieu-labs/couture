"use client";

import { useMemo, useSyncExternalStore } from "react";
import { DEFAULT_PAPER, isPaper, type PaperId } from "@/lib/pattern/export";
import { formatFabricLength, formatLength, fromCm, isUnits, lengthNumber, toCm, UNIT_SYMBOL, type Units } from "@/lib/units";

/**
 * The visitor's settings, kept in this browser's local storage (no account) and shared by every
 * component that reads them: one store for the page, also told of a change made in another tab.
 * Apart from the workshop's memory (Studio.tsx): the settings are how the app is used, not what
 * is being made in it.
 */
export interface Settings {
  /** The unit lengths are shown and typed in (lib/units.ts). */
  units: Units;
  /** The paper the pattern is printed on (the tiled PDF). */
  paper: PaperId;
}

export const DEFAULT_SETTINGS: Settings = { units: "cm", paper: DEFAULT_PAPER };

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

const KEY = "couture.settings.v1";

/** Settings read back from storage: what is missing or unreadable is as the app starts. */
function parse(raw: string | null): Settings {
  try {
    const kept = JSON.parse(raw ?? "null") as Record<string, unknown> | null;
    if (!kept || typeof kept !== "object") return { ...DEFAULT_SETTINGS, paper: localPaper() };
    return { units: isUnits(kept.units) ? kept.units : DEFAULT_SETTINGS.units, paper: isPaper(kept.paper) ? kept.paper : localPaper() };
  } catch {
    return { ...DEFAULT_SETTINGS, paper: localPaper() };
  }
}

// The snapshot is the same object until the settings change (useSyncExternalStore compares them).
let current: Settings | null = null;
const listeners = new Set<() => void>();

function read(): Settings {
  if (current) return current;
  try {
    current = parse(localStorage.getItem(KEY));
  } catch {
    // Storage refused (private browsing, a sandboxed frame): the settings last for the visit.
    current = DEFAULT_SETTINGS;
  }
  return current;
}

function subscribe(listener: () => void) {
  const other = (e: StorageEvent) => {
    if (e.key !== KEY && e.key !== null) return;
    current = null;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", other);
  };
}

export function setSettings(change: Partial<Settings>) {
  current = { ...read(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage full or refused: kept for the visit only.
  }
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
