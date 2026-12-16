"use client";

import { useSyncExternalStore } from "react";
import { accountDocument, onAccount, saveDocument } from "@/lib/account/client";
import type { GirthTargets } from "@/lib/avatar/fit";
import type { Morphology } from "@/lib/avatar/morphology";
import type { ThreadColor } from "@/lib/embroidery/threads";
import { FINISH_KINDS, type Finish } from "@/lib/pattern/finish";
import type { FreePattern } from "@/lib/pattern/free";
import type { Filing, GarmentParams } from "@/lib/pattern/garments";
import type { Belt, Clasp, PatternEdits, Pocket, Shaping } from "@/lib/pattern/types";
import type { Textile } from "@/lib/textiles/catalog";
import type { TextileColors } from "@/lib/textiles/generate";
import type { EmbroideryPlacement } from "@/lib/viewer/EmbroideryDecal";

/**
 * The signed-in person's projects: what they make for someone, under a name — the pattern (a
 * garment of the catalogue as set, or a drawing), the fabric and its colours, the embroidery and
 * where it sits, the filling, the fabric's width and the body it is made for. Each project keeps
 * its own copy of every part: changing one never changes another, nor the shelves of Ma
 * bibliothèque (Mes patrons, tissus, broderies, morphologies) it may have been taken from.
 * Kept on the account (key "projects"); the island's save button saves the one worn (Studio.tsx).
 */
export interface ProjectPattern {
  /** The garment of the catalogue (lib/pattern/garments.ts), or "free" for a drawing. */
  kind: string;
  /** The garment's cut settings (none for a drawing). */
  params?: GarmentParams;
  edits: PatternEdits;
  clasps: readonly Clasp[];
  belts: readonly Belt[];
  pockets: readonly Pocket[];
  /** Darts, pleats and gathers (lib/pattern/shaping.ts); none in a project kept before there were any. */
  shaping?: readonly Shaping[];
  /** The drawing, its name, note and shelf, when the pattern is one. */
  free?: FreePattern;
  name?: string;
  note?: string;
  shelf?: Filing;
}

export interface ProjectFabric {
  /** The textile of the library, or the custom one (lib/textiles/catalog.ts CUSTOM_TEXTILE). */
  id: string;
  /** The custom textile as set, when it is the one. */
  custom?: Textile & { look: string; savedId?: string };
  colors: TextileColors;
}

export interface ProjectEmbroidery {
  /** The image, one of the account's embroideries (hooks/useMyEmbroideries.ts). */
  id: string;
  name: string;
  settings: Record<string, unknown>;
  chosen: Record<number, ThreadColor>;
  placement: EmbroideryPlacement | null;
  onGarment: boolean;
  /** Where its image is read when it is not one of the account's: a project shared (app/api/share). */
  imageUrl?: string;
}

/**
 * How the pattern is cut (the pattern tab's Découpe and Export steps): the allowances, the free
 * edges' finishes (lib/pattern/finish.ts), the fold, the miniature and how the fabric is laid.
 */
export interface ProjectCutting {
  /** Seam and hem allowances (cm). */
  seam: number;
  hem: number;
  /** The finishes chosen, edge by edge (the others are each edge's default). */
  finishes: Finish[];
  /** Front and back cut on the fold. */
  fold: boolean;
  /** A miniature: every dimension divided by this (1: full size). */
  reduce: number;
  /** Laid one way only (knits, pile); null: as the textile asks. */
  oneWay: boolean | null;
}

export const DEFAULT_CUTTING: ProjectCutting = { seam: 1, hem: 2.5, finishes: [], fold: true, reduce: 1, oneWay: null };

/** A project's cutting read back: what is missing or unreadable (a project saved before it was kept) is the default. */
export function readCutting(v: unknown): ProjectCutting {
  const x = isObject(v) ? v : {};
  const num = (n: unknown, min: number, max: number, d: number) => (typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d);
  const finishes = Array.isArray(x.finishes)
    ? x.finishes.filter((f): f is Finish => isObject(f) && typeof f.piece === "string" && typeof f.edge === "string" && FINISH_KINDS.includes(f.kind as Finish["kind"])).map(({ piece, edge, kind }) => ({ piece, edge, kind }))
    : [];
  return {
    seam: num(x.seam, 0, 2, DEFAULT_CUTTING.seam),
    hem: num(x.hem, 0, 5, DEFAULT_CUTTING.hem),
    finishes,
    fold: typeof x.fold === "boolean" ? x.fold : DEFAULT_CUTTING.fold,
    reduce: num(x.reduce, 1, 10, DEFAULT_CUTTING.reduce),
    oneWay: typeof x.oneWay === "boolean" ? x.oneWay : null,
  };
}

/** Everything of a project but its name: what the workshop shows, and is compared with what was saved. */
export interface ProjectParts {
  pattern: ProjectPattern;
  fabric: ProjectFabric;
  /** What a thing that is not worn is filled with (lib/textiles/fillings.ts). */
  filling: string;
  /** The fabric's width (cm). */
  laize: number;
  /** How it is cut: allowances, finishes, fold, miniature, the fabric laid one way. */
  cutting: ProjectCutting;
  body: { morph: Morphology; targets: GirthTargets };
  embroidery: ProjectEmbroidery | null;
}

export interface MyProject extends ProjectParts {
  id: string;
  name: string;
  updatedAt: number;
  /** A picture of it as it was saved (the 3D view, a small JPEG data URL), for its card. */
  preview?: string;
  /** Shared by its owner: its link (/workshop?project=<id>) opens it for anyone, to read (app/api/share/[id]). */
  shared?: boolean;
}

const KEPT = 60;
const NONE: readonly MyProject[] = [];
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `r${Date.now()}${Math.random().toString(36).slice(2)}`);
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";

/** A project read back: its shape checked; each part is checked again as it is put on (Studio.tsx). */
const readOne = (v: unknown): MyProject | null => {
  const x = v as Partial<MyProject> | null;
  if (!x || typeof x.id !== "string" || typeof x.name !== "string") return null;
  if (!isObject(x.pattern) || typeof x.pattern.kind !== "string" || !isObject(x.fabric) || typeof x.fabric.id !== "string" || !isObject(x.body) || !isObject(x.body.morph)) return null;
  return {
    id: x.id,
    name: x.name.slice(0, 80),
    updatedAt: typeof x.updatedAt === "number" ? x.updatedAt : 0,
    pattern: { ...x.pattern, edits: isObject(x.pattern.edits) ? x.pattern.edits : {}, clasps: Array.isArray(x.pattern.clasps) ? x.pattern.clasps : [], belts: Array.isArray(x.pattern.belts) ? x.pattern.belts : [], pockets: Array.isArray(x.pattern.pockets) ? x.pattern.pockets : [] } as ProjectPattern,
    fabric: x.fabric as ProjectFabric,
    filling: typeof x.filling === "string" ? x.filling : "",
    laize: typeof x.laize === "number" ? x.laize : 0,
    cutting: readCutting(x.cutting),
    body: { morph: x.body.morph as Morphology, targets: isObject(x.body.targets) ? (x.body.targets as GirthTargets) : {} },
    embroidery: isObject(x.embroidery) && typeof x.embroidery.id === "string" ? (x.embroidery as ProjectEmbroidery) : null,
    ...(typeof x.preview === "string" && x.preview.startsWith("data:image/jpeg;base64,") && x.preview.length < 80_000 && { preview: x.preview }),
    ...(x.shared === true && { shared: true }),
  };
};

const store = (() => {
  let list: readonly MyProject[] | null = null;
  /** The project worn: saving again changes that one. */
  let current: string | null = null;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  const read = (): readonly MyProject[] => {
    if (list) return list;
    const stored = accountDocument("projects");
    return (list = Array.isArray(stored) ? stored.map(readOne).filter((p): p is MyProject => !!p) : []);
  };
  const write = (next: readonly MyProject[]) => {
    list = [...next].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, KEPT);
    saveDocument("projects", list);
    notify();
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
      current = id;
      notify();
    },
    /** The project worn saved: over `id` (keeping its name when none is given), or as a new one. Returns its id; it is the project worn from then on. */
    save(parts: ProjectParts, name: string, id?: string, preview?: string | null): string {
      const was = id ? read().find((p) => p.id === id) : undefined;
      const kept = was?.id ?? newId();
      const picture = preview ?? was?.preview;
      write([{ ...parts, id: kept, name: name.trim().slice(0, 80) || was?.name || "Projet", updatedAt: Date.now(), ...(picture && { preview: picture }), ...(was?.shared && { shared: true }) }, ...read().filter((p) => p.id !== kept)]);
      current = kept;
      notify();
      return kept;
    },
    rename(id: string, name: string) {
      const n = name.trim().slice(0, 80);
      if (!n) return;
      write(read().map((p) => (p.id === id ? { ...p, name: n, updatedAt: Date.now() } : p)));
    },
    /** Its link opened to anyone (to read): saved on the account at once, so that the link works when it is sent. */
    share(id: string) {
      if (read().some((p) => p.id === id && !p.shared)) write(read().map((p) => (p.id === id ? { ...p, shared: true } : p)));
    },
    remove(id: string) {
      if (current === id) current = null;
      write(read().filter((p) => p.id !== id));
    },
  };
})();

/** The projects, the latest first, the one worn, and how to change them. */
export function useMyProjects() {
  const projects = useSyncExternalStore(store.subscribe, store.read, () => NONE);
  const current = useSyncExternalStore(store.subscribe, store.current, () => null);
  return { projects, current, setCurrent: store.setCurrent, save: store.save, rename: store.rename, share: store.share, remove: store.remove };
}

/** A project of the account, read as it is now (not as the last render saw it): what the workshop takes up once the account is read. */
export const findProject = (id: string): MyProject | undefined => store.read().find((p) => p.id === id);
