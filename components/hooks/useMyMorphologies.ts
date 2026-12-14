"use client";

import { useSyncExternalStore } from "react";
import { accountDocument, onAccount, saveDocument } from "@/lib/account/client";
import type { GirthTargets } from "@/lib/avatar/fit";
import type { Morphology } from "@/lib/avatar/morphology";

/**
 * The signed-in person's morphologies: bodies they saved (the mannequin's morphology and the
 * girths pinned on it), on their account (key "morphologies"), to dress again. Ma bibliothèque
 * lists, renames and deletes them; the morphology tab saves the one shown.
 */
export interface MyMorphology {
  id: string;
  name: string;
  morph: Morphology;
  targets: GirthTargets;
  updatedAt: number;
}

const KEPT = 40;
const NONE: readonly MyMorphology[] = [];
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `m${Date.now()}${Math.random().toString(36).slice(2)}`);
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const readOne = (v: unknown): MyMorphology | null => {
  const x = v as Partial<MyMorphology> | null;
  const m = x?.morph as Partial<Morphology> | undefined;
  if (!x || typeof x.id !== "string" || typeof x.name !== "string" || !m) return null;
  if (![m.gender, m.ageYears, m.statureCm, m.weight, m.muscle, m.proportions, m.cupsize, m.firmness].every(isNumber) || !m.local || typeof m.local !== "object") return null;
  return { id: x.id, name: x.name.slice(0, 80), morph: m as Morphology, targets: x.targets && typeof x.targets === "object" ? x.targets : {}, updatedAt: isNumber(x.updatedAt) ? x.updatedAt : 0 };
};

const store = (() => {
  let list: readonly MyMorphology[] | null = null;
  /** The saved morphology the mannequin was last dressed in or saved as: saving again changes that one. */
  let current: string | null = null;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  const read = (): readonly MyMorphology[] => {
    if (list) return list;
    const stored = accountDocument("morphologies");
    return (list = Array.isArray(stored) ? stored.map(readOne).filter((m): m is MyMorphology => !!m) : []);
  };
  const write = (next: readonly MyMorphology[]) => {
    list = [...next].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, KEPT);
    saveDocument("morphologies", list);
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
    current: () => current,
    setCurrent(id: string | null) {
      current = id && read().some((m) => m.id === id) ? id : null;
      notify();
    },
    /** The body shown, saved under a name (`id`: over that one, keeping its name when none is given). Returns its id. */
    save(name: string, morph: Morphology, targets: GirthTargets, id?: string): string {
      const was = id ? read().find((m) => m.id === id) : undefined;
      const kept = was?.id ?? newId();
      write([{ id: kept, name: name.trim().slice(0, 80) || was?.name || "—", morph, targets, updatedAt: Date.now() }, ...read().filter((m) => m.id !== kept)]);
      current = kept;
      notify();
      return kept;
    },
    rename(id: string, name: string) {
      const n = name.trim().slice(0, 80);
      if (!n) return;
      write(read().map((m) => (m.id === id ? { ...m, name: n, updatedAt: Date.now() } : m)));
    },
    remove(id: string) {
      if (current === id) current = null;
      write(read().filter((m) => m.id !== id));
    },
  };
})();

/** The saved morphologies, the latest first, and how to change them. */
export function useMyMorphologies() {
  const morphologies = useSyncExternalStore(store.subscribe, store.read, () => NONE);
  const current = useSyncExternalStore(store.subscribe, store.current, () => null);
  return { morphologies, current, setCurrent: store.setCurrent, save: store.save, rename: store.rename, remove: store.remove };
}

/** The saved morphology the mannequin is now dressed in (Ma bibliothèque opens one). */
export const setCurrentMorphology = (id: string | null) => store.setCurrent(id);
/** The saved morphology the mannequin is dressed in, if any: kept with the workshop (Studio.tsx), to be updated again after a reload. */
export const currentMorphology = () => store.current();
