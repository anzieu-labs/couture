"use client";

import { useSyncExternalStore } from "react";
import { accountDocument, onAccount, saveDocument } from "@/lib/account/client";
import { CUSTOM_TEXTILE, TEXTILES, withLook, type Textile } from "@/lib/textiles/catalog";
import type { TextileColors } from "@/lib/textiles/generate";

/**
 * The signed-in person's own textiles: custom textiles (lib/textiles/catalog.ts customTextile)
 * they saved, with their colours, on their account (lib/account/client.ts, key "textiles").
 * They are offered at the top of the textile picker; choosing one makes it the custom textile
 * again, to wear and to change. Nobody signed in has any.
 */
export interface MyTextile {
  id: string;
  textile: Textile & { look: string };
  colors: TextileColors;
  savedAt: number;
}

const KEPT = 40;
const NONE: readonly MyTextile[] = [];
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `t${Date.now()}${Math.random().toString(36).slice(2)}`);
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** A saved textile read back: its mechanics checked, its look taken from the library (the look's own fields are not trusted). */
function readOne(v: unknown): MyTextile | null {
  const x = v as Partial<MyTextile> | null;
  const t = x?.textile as (Textile & { look: string }) | undefined;
  if (!x || typeof x.id !== "string" || !t || typeof t.name !== "string") return null;
  if (![t.weight, t.bending, t.thickness, t.friction, t.stretch?.warp, t.stretch?.weft].every(isNumber)) return null;
  const look = TEXTILES.some((l) => l.id === t.look) ? t.look : TEXTILES[0].id;
  const hex = (c: unknown) => (typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c) ? c : undefined);
  const primary = hex(x.colors?.primary) ?? TEXTILES.find((l) => l.id === look)!.defaultColor;
  return {
    id: x.id,
    textile: { ...withLook({ ...t, id: CUSTOM_TEXTILE }, look) },
    colors: { primary, secondary: hex(x.colors?.secondary) },
    savedAt: isNumber(x.savedAt) ? x.savedAt : 0,
  };
}

const store = (() => {
  let list: readonly MyTextile[] | null = null;
  const listeners = new Set<() => void>();
  const read = (): readonly MyTextile[] => {
    if (list) return list;
    const stored = accountDocument("textiles");
    return (list = Array.isArray(stored) ? stored.map(readOne).filter((t): t is MyTextile => !!t) : []);
  };
  const write = (next: readonly MyTextile[]) => {
    list = [...next].sort((a, b) => b.savedAt - a.savedAt).slice(0, KEPT);
    saveDocument("textiles", list);
    for (const listener of listeners) listener();
  };
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      const off = onAccount(() => {
        list = null;
        listener();
      });
      return () => {
        listeners.delete(listener);
        off();
      };
    },
    read,
    /**
     * The custom textile saved: under `id` (the one it was saved as: renaming it changes that
     * textile), or as a new one when it has none or that one is gone. Returns its id.
     */
    save(textile: Textile & { look: string }, colors: TextileColors, id?: string): string {
      const kept = id && read().some((t) => t.id === id) ? id : newId();
      const { savedId: _, ...plain } = textile as Textile & { look: string; savedId?: string };
      void _;
      write([{ id: kept, textile: { ...plain, id: CUSTOM_TEXTILE }, colors, savedAt: Date.now() }, ...read().filter((t) => t.id !== kept)]);
      return kept;
    },
    /** A textile under another name (Ma bibliothèque). */
    rename(id: string, name: string) {
      const n = name.trim().slice(0, 60);
      if (!n) return;
      write(read().map((t) => (t.id === id ? { ...t, textile: { ...t.textile, name: n }, savedAt: Date.now() } : t)));
    },
    remove(id: string) {
      write(read().filter((t) => t.id !== id));
    },
  };
})();

/** The saved textiles, the latest first, and how to change them. */
export function useMyTextiles() {
  const textiles = useSyncExternalStore(store.subscribe, store.read, () => NONE);
  return { textiles, save: store.save, rename: store.rename, remove: store.remove };
}
