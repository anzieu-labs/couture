"use client";

import { useSyncExternalStore } from "react";
import { accountDocument, onAccount, saveDocument } from "@/lib/account/client";
import type { ThreadColor } from "@/lib/embroidery/threads";
import type { EmbroideryPlacement } from "@/lib/viewer/EmbroideryDecal";
import type { ProjectEmbroidery } from "./useMyProjects";

/**
 * The signed-in person's embroideries: each image they embroider is kept on their account —
 * the picture in the object storage (app/api/embroidery: Cloudflare R2), what was made of it
 * here (its settings, its threads, where it sits on the garment) with the account's other parts
 * (key "embroideries"). The workshop names the one on the garment (key "embroidery"), so that
 * the embroidered garment is found again as it was left. Nobody signed in has any.
 */
export interface MyEmbroidery {
  id: string;
  name: string;
  /** The digitizing settings (EmbroideryPanel.tsx Settings), as left. */
  settings: Record<string, unknown>;
  /** Threads chosen by hand, by colour index. */
  chosen: Record<number, ThreadColor>;
  /** Where it sits on the garment; none: where the view's middle falls. */
  placement: EmbroideryPlacement | null;
  onGarment: boolean;
  updatedAt: number;
}

const KEPT = 60;
const NONE: readonly MyEmbroidery[] = [];

const readOne = (v: unknown): MyEmbroidery | null => {
  const x = v as Partial<MyEmbroidery> | null;
  if (!x || typeof x.id !== "string" || !/^[0-9a-f-]{36}$/i.test(x.id)) return null;
  return {
    id: x.id,
    name: typeof x.name === "string" ? x.name.slice(0, 120) : "",
    settings: x.settings && typeof x.settings === "object" ? x.settings : {},
    chosen: x.chosen && typeof x.chosen === "object" ? x.chosen : {},
    placement: x.placement && typeof x.placement === "object" ? x.placement : null,
    onGarment: x.onGarment !== false,
    updatedAt: typeof x.updatedAt === "number" ? x.updatedAt : 0,
  };
};

const store = (() => {
  let list: readonly MyEmbroidery[] | null = null;
  const listeners = new Set<() => void>();
  const read = (): readonly MyEmbroidery[] => {
    if (list) return list;
    const stored = accountDocument("embroideries");
    return (list = Array.isArray(stored) ? stored.map(readOne).filter((e): e is MyEmbroidery => !!e) : []);
  };
  const write = (next: readonly MyEmbroidery[]) => {
    const sorted = [...next].sort((a, b) => b.updatedAt - a.updatedAt);
    // Past the most kept, the oldest go — their images with them.
    for (const gone of sorted.slice(KEPT)) void fetch(`/api/embroidery/${gone.id}`, { method: "DELETE" }).catch(() => {});
    list = sorted.slice(0, KEPT);
    saveDocument("embroideries", list);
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
    /** An image kept on the account (app/api/embroidery); resolves with its entry. */
    async add(file: Blob, name: string, from: Omit<MyEmbroidery, "id" | "name" | "updatedAt">): Promise<MyEmbroidery> {
      const r = await fetch("/api/embroidery", { method: "POST", headers: { "content-type": file.type || "image/png" }, body: file });
      const answer = (await r.json().catch(() => null)) as { id?: string; error?: string } | null;
      if (!r.ok || !answer?.id) throw new Error(answer?.error ?? "unreachable");
      const entry: MyEmbroidery = { ...from, id: answer.id, name, updatedAt: Date.now() };
      write([entry, ...read()]);
      return entry;
    },
    /** What was made of an image, brought up to date. */
    update(id: string, change: Partial<Omit<MyEmbroidery, "id">>) {
      if (!read().some((e) => e.id === id)) return;
      write(read().map((e) => (e.id === id ? { ...e, ...change, updatedAt: Date.now() } : e)));
    },
    remove(id: string) {
      write(read().filter((e) => e.id !== id));
      void fetch(`/api/embroidery/${id}`, { method: "DELETE" }).catch(() => {});
    },
  };
})();

/**
 * An embroidery asked to be taken up again from elsewhere than its tab: one of the account's, as kept
 * (Ma bibliothèque: its id), as a project has it (its id, settings and place), or none (a project
 * without embroidery). The embroidery tab takes it.
 */
export type EmbroideryRequest = string | ProjectEmbroidery | null;
const asked = { pending: undefined as EmbroideryRequest | undefined, listeners: new Set<(asked: EmbroideryRequest) => void>() };
export function requestEmbroidery(request: EmbroideryRequest) {
  if (!asked.listeners.size) asked.pending = request;
  for (const l of asked.listeners) l(request);
}
/** Listens for an embroidery asked for (EmbroideryPanel.tsx); one asked before it listened is handed at once. */
export function onEmbroideryRequest(listener: (asked: EmbroideryRequest) => void): () => void {
  asked.listeners.add(listener);
  if (asked.pending !== undefined) {
    listener(asked.pending);
    asked.pending = undefined;
  }
  return () => void asked.listeners.delete(listener);
}

/** The image of an embroidery of the account, to show or to embroider again. */
export const embroideryImageUrl = (id: string) => `/api/embroidery/${id}`;

/** The embroideries kept, the latest first, and how to change them. */
export function useMyEmbroideries() {
  const embroideries = useSyncExternalStore(store.subscribe, store.read, () => NONE);
  return { embroideries, add: store.add, update: store.update, remove: store.remove, read: store.read };
}
