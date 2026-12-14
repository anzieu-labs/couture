"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "@/lib/account/client";
import type { SharedPattern } from "@/lib/library/store";
import { thumbOf, type PatternThumb as Thumb } from "@/lib/pattern/thumb";
import { CUT_LABELS, garmentDef, garmentId, garmentsOf, isWorn, OBJECTS, filedOn, filingOf, SHELF_LABELS, SHELVES, type Filing, type GarmentDef, type Shelf } from "@/lib/pattern/garments";
import type { DxfUnits } from "@/lib/pattern/import/dxf";
import { messages, plural, tr } from "@/lib/i18n";
import { GarmentGlyph } from "./GarmentCard";
import { useT } from "./hooks/useT";
import { searchable, type SavedPattern } from "./hooks/useLibrary";
import { Gloss } from "./Term";

/** Thumbnail size (tools/thumbnails captures them at this ratio). */
const THUMB = { w: 480, h: 640 };

interface Props {
  open: boolean;
  /** Id of the garment worn (lib/pattern/garments.ts). */
  current: string;
  onSelect: (id: string) => void;
  /** A pattern of the user's own is started: from simple shapes, or as a copy of the garment worn. */
  onDraw: (source: "simple" | "copy") => void;
  /** A pattern of the user's own is read from a DXF file (AAMA / ASTM); throws, with a message for the user, when it cannot be. */
  onImport: (text: string, units: DxfUnits) => void;
  /** The shared library (lib/library/store.ts: what the assistant drew, for everyone) and how to wear one of its patterns. */
  shared: readonly SharedPattern[];
  onWearShared: (id: string) => void;
  /** The visitor's own patterns (hooks/useLibrary.ts: their variants and retouches, on their account), the pattern being worn (of either library), and how to wear or forget one of theirs. */
  saved: readonly SavedPattern[];
  savedId: string | null;
  onWearSaved: (id: string) => void;
  onForgetSaved: (id: string) => void;
  /** There is a drawing already (it can be taken up again); the garment worn can be copied into one. */
  hasDrawing: boolean;
  canCopy: boolean;
  onClose: () => void;
}

/**
 * The shelves of the catalogue, one shown at a time: the men's cut, the women's, and "Autre"
 * — what is not worn (lib/pattern/garments.ts OBJECTS: a cushion), which has no cut.
 */
const OTHER = "autre" satisfies Shelf;

/** Id of the user's own drawing among the garments (components/hooks/useGarment.ts FREE). */
const DRAWING = "free";

/**
 * The garment picker: it takes the place of the workshop's side panel while a garment is
 * chosen (Studio.tsx). A search, the shelf (the men's or the women's cut of
 * each garment of the catalogue, or what is not worn), a pattern of one's own to start, then small cards — the
 * shared library, the visitor's own patterns, the catalogue (meant to grow to dozens of
 * garments), each with a picture and its name. Escape goes back.
 */
/** A pattern as its card shows it: its pieces side by side, as they are drawn. */
function PatternThumb({ thumb }: { thumb: Thumb }) {
  return (
    <svg viewBox={`-4 -4 ${thumb.width + 8} ${thumb.height + 8}`} className="size-full p-3" preserveAspectRatio="xMidYMid meet" aria-hidden>
      {thumb.pieces.map((piece) => (
        <polygon key={piece.id} points={piece.points} fill="white" stroke="var(--color-ink)" strokeWidth={Math.max(thumb.width, thumb.height) / 160} strokeLinejoin="round" />
      ))}
    </svg>
  );
}

const T = messages({
  fr: {
    current: "Actuel",
    currentIn: (cut: string) => `Actuel en ${cut}`,
    remove: (name: string) => `Supprimer le patron « ${name} »`,
    removeTitle: "Supprimer ce patron de vos patrons",
    units: { auto: "Unités : auto", mm: "mm", cm: "cm", in: "pouces" } as Record<DxfUnits, string>,
    unreadable: "Ce fichier n'a pas pu être lu.",
    back: "Revenir à l'atelier",
    backShort: "Retour",
    models: "Modèles",
    cut: "Coupe",
    otherTitle: "Ce qui ne se porte pas : cousu pour lui-même, sans mannequin",
    search: "Rechercher un vêtement…",
    searchLabel: "Rechercher un vêtement",
    draw: "Dessiner son propre patron",
    drawHelp: "Des pièces faites de points à glisser : on en ajoute, on courbe les bords, on coud deux bords en deux clics. Chaque pièce se pose sur une zone du corps. Pour le faire dessiner d'après une description, demandez-le à l'assistant.",
    resume: "Reprendre mon patron",
    simple: "Partir de formes simples",
    copyOk: "Le vêtement porté devient un dessin : mêmes pièces, mêmes coutures, tout modifiable",
    copyObject: "Un objet ne se copie pas en dessin : les pièces d'un dessin se posent sur le corps",
    copyDrawn: "Le vêtement porté est déjà un dessin",
    copy: "Copier le vêtement porté",
    importTitle: "Lire les pièces d'un patron au format DXF AAMA ou ASTM (Gerber, Lectra, Optitex, CLO…) : elles arrivent non cousues",
    import: "Importer un DXF…",
    unitsLabel: "Unités du fichier DXF",
    unitsTitle: "Unités du fichier : devinées, ou imposées si les pièces arrivent à la mauvaise taille",
    restart: "Un nouveau départ remplace le patron déjà dessiné.",
    shared: "Bibliothèque commune",
    sharedNote: "· dessinés par l'assistant, disponibles pour tous",
    pieces: (n: number) => `${n} ${plural(n, "pièce", "pièces")}`,
    mine: "Mes patrons",
    mineNote: "· variantes et retouches, enregistrées sur votre compte",
    mineGuest: "· variantes et retouches de cette visite (connectez-vous pour les garder)",
    catalogue: "Catalogue",
    none: (q: string) => `Aucun vêtement ne correspond à « ${q} ». Demandez-le à l'assistant : il le dessinera et il sera gardé ici.`,
  },
  en: {
    current: "Current",
    currentIn: (cut: string) => `Current in ${cut}`,
    remove: (name: string) => `Delete the pattern “${name}”`,
    removeTitle: "Delete this pattern from your patterns",
    units: { auto: "Units: auto", mm: "mm", cm: "cm", in: "inches" },
    unreadable: "This file could not be read.",
    back: "Back to the workshop",
    backShort: "Back",
    models: "Models",
    cut: "Cut",
    otherTitle: "What is not worn: sewn for itself, without the mannequin",
    search: "Search for a garment…",
    searchLabel: "Search for a garment",
    draw: "Draw your own pattern",
    drawHelp: "Pieces made of points to drag: add some, curve the edges, sew two edges in two clicks. Each piece sits on a zone of the body. To have one drawn from a description, ask the assistant.",
    resume: "Resume my pattern",
    simple: "Start from simple shapes",
    copyOk: "The garment worn becomes a drawing: same pieces, same seams, all editable",
    copyObject: "An object cannot be copied as a drawing: the pieces of a drawing sit on the body",
    copyDrawn: "The garment worn is already a drawing",
    copy: "Copy the garment worn",
    importTitle: "Read the pieces of a pattern in AAMA or ASTM DXF (Gerber, Lectra, Optitex, CLO…): they arrive unsewn",
    import: "Import a DXF…",
    unitsLabel: "Units of the DXF file",
    unitsTitle: "Units of the file: guessed, or forced if the pieces come in at the wrong size",
    restart: "A fresh start replaces the pattern already drawn.",
    shared: "Shared library",
    sharedNote: "· drawn by the assistant, available to everyone",
    pieces: (n: number) => `${n} ${plural(n, "piece", "pieces")}`,
    mine: "My patterns",
    mineNote: "· variants and alterations, saved to your account",
    mineGuest: "· variants and alterations from this visit (sign in to keep them)",
    catalogue: "Catalogue",
    none: (q: string) => `No garment matches “${q}”. Ask the assistant: it will draw it and it will be kept here.`,
  },
  es: {
    current: "Actual",
    currentIn: (cut: string) => `Actual en ${cut}`,
    remove: (name: string) => `Eliminar el patrón «${name}»`,
    removeTitle: "Eliminar este patrón de tus patrones",
    units: { auto: "Unidades: auto", mm: "mm", cm: "cm", in: "pulgadas" },
    unreadable: "No se pudo leer este archivo.",
    back: "Volver al taller",
    backShort: "Volver",
    models: "Modelos",
    cut: "Corte",
    otherTitle: "Lo que no se lleva puesto: cosido por sí mismo, sin maniquí",
    search: "Buscar una prenda…",
    searchLabel: "Buscar una prenda",
    draw: "Dibujar tu propio patrón",
    drawHelp: "Piezas hechas de puntos que se arrastran: se añaden, se curvan los bordes, se cosen dos bordes en dos clics. Cada pieza se coloca en una zona del cuerpo. Para que te lo dibuje a partir de una descripción, pídeselo al asistente.",
    resume: "Retomar mi patrón",
    simple: "Partir de formas simples",
    copyOk: "La prenda puesta se convierte en un dibujo: mismas piezas, mismas costuras, todo modificable",
    copyObject: "Un objeto no se copia como dibujo: las piezas de un dibujo se colocan en el cuerpo",
    copyDrawn: "La prenda puesta ya es un dibujo",
    copy: "Copiar la prenda puesta",
    importTitle: "Leer las piezas de un patrón en formato DXF AAMA o ASTM (Gerber, Lectra, Optitex, CLO…): llegan sin coser",
    import: "Importar un DXF…",
    unitsLabel: "Unidades del archivo DXF",
    unitsTitle: "Unidades del archivo: adivinadas, o impuestas si las piezas llegan con un tamaño equivocado",
    restart: "Empezar de nuevo sustituye el patrón ya dibujado.",
    shared: "Biblioteca común",
    sharedNote: "· dibujados por el asistente, disponibles para todos",
    pieces: (n: number) => `${n} ${plural(n, "pieza", "piezas")}`,
    mine: "Mis patrones",
    mineNote: "· variantes y retoques, guardados en tu cuenta",
    mineGuest: "· variantes y retoques de esta visita (inicia sesión para guardarlos)",
    catalogue: "Catálogo",
    none: (q: string) => `Ninguna prenda corresponde a «${q}». Pídesela al asistente: la dibujará y se guardará aquí.`,
  },
});

/** The card of a pattern of a library — the shared one or the visitor's own. */
function PatternCard({ name, note, thumb, worn, onWear, onForget }: { name: string; note: string; thumb: Thumb; worn: boolean; onWear: () => void; onForget?: () => void }) {
  const t = useT(T);
  return (
    <li className="relative">
      <button
        type="button"
        onClick={onWear}
        aria-pressed={worn}
        title={note}
        className="group flex h-full w-full flex-col overflow-hidden rounded-xl border border-line bg-panel text-left shadow-sm transition hover:-translate-y-0.5 hover:border-ink hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-pressed:border-ink aria-pressed:ring-1 aria-pressed:ring-ink"
      >
        <div className="relative aspect-[3/4] w-full overflow-hidden bg-canvas">
          <PatternThumb thumb={thumb} />
          {worn && <span className="absolute left-2 top-2 rounded-full bg-ink px-2 py-0.5 text-[10px] font-medium text-white">{t.current}</span>}
        </div>
        <div className="px-2.5 py-2">
          <p className="truncate text-[13px] font-semibold leading-tight">{name}</p>
          <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-muted">
            <Gloss passive>{note}</Gloss>
          </p>
        </div>
      </button>
      {onForget && (
        <button
          type="button"
          onClick={onForget}
          aria-label={t.remove(name)}
          title={t.removeTitle}
          className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full border border-line bg-white/90 text-xs text-muted transition-colors hover:border-[#b2442f] hover:text-[#b2442f]"
        >
          ×
        </button>
      )}
    </li>
  );
}

const UNITS: DxfUnits[] = ["auto", "mm", "cm", "in"];

export function GarmentPicker({ open, current, onSelect, onDraw, onImport, shared, onWearShared, saved, savedId, onWearSaved, onForgetSaved, hasDrawing, canCopy, onClose }: Props) {
  const search = useRef<HTMLInputElement>(null);
  const t = useT(T);
  const account = useAccount();
  const [units, setUnits] = useState<DxfUnits>("auto");
  const [importError, setImportError] = useState<string | null>(null);
  const readFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      onImport(await file.text(), units);
      setImportError(null);
    } catch (e) {
      setImportError(e instanceof Error ? e.message : tr(T).unreadable);
    }
  };
  // The garment worn, when it is one of the catalogue's (not the user's own drawing).
  const worn = garmentDef(current) as ReturnType<typeof garmentDef> | undefined;
  // The shelf shown — a cut, or what is not worn: the worn garment's each time the picker opens, then as switched.
  const wornPattern = current === DRAWING && savedId ? (saved.find((p) => p.id === savedId) ?? shared.find((p) => p.id === savedId)) : undefined;
  // A pattern filed on both the men's shelf and the women's opens the one last shown.
  const wornFiling = wornPattern && filingOf(wornPattern.shelf);
  const wornShelf: Shelf | undefined = worn ? (worn.cut ?? OTHER) : wornFiling && wornFiling !== "tous" ? wornFiling : undefined;
  const [shown, setShown] = useState<{ shelf: Shelf; forOpen: boolean }>({ shelf: wornShelf ?? "homme", forOpen: open });
  if (shown.forOpen !== open) setShown({ shelf: wornShelf ?? (wornFiling === "tous" && shown.shelf === OTHER ? "homme" : shown.shelf), forOpen: open });
  const shelf = shown.shelf;
  // Search: the garments of the catalogue (in the cut shown) and the saved patterns whose name or description has every word typed.
  const [query, setQuery] = useState("");
  const words = searchable(query).split(/\s+/).filter(Boolean);
  const matches = (...texts: string[]) => words.every((w) => texts.some((t) => searchable(t).includes(w)));
  // A search also finds the things that are not worn, whatever the shelf shown.
  const onShelf = shelf === OTHER ? OBJECTS : words.length ? [...garmentsOf(shelf), ...OBJECTS] : garmentsOf(shelf);
  const catalogue = onShelf.filter((g) => matches(g.name, g.description, g.short));
  // Drawn patterns are on the shelves they were filed on — a garment on the men's, the women's or both, never with what is not worn (lib/pattern/garments.ts Filing); a search finds them on any.
  const shelved = (p: { shelf?: Filing }) => words.length > 0 || filedOn(filingOf(p.shelf), shelf);
  const mine = saved.filter((p) => shelved(p) && matches(p.name, p.note));
  const common = shared.filter((p) => shelved(p) && matches(p.name, p.note));

  // Opened: the search is where one types; Escape goes back to the panel.
  useEffect(() => {
    if (!open) return;
    search.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onClose]);

  const GRID = "grid grid-cols-2 gap-2.5 @xl:grid-cols-3 @3xl:grid-cols-4";
  return (
    <div className="@container flex h-full min-h-0 flex-col bg-panel" role="region" aria-labelledby="garment-picker-title">
      <header className="space-y-2.5 border-b border-line px-5 pb-3 pt-3 md:pt-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label={t.back}
            title={t.backShort}
            className="grid size-7 shrink-0 place-items-center rounded-full border border-line text-muted transition-colors hover:border-ink hover:text-ink"
          >
            <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <path d="M12 5l-5 5 5 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <h2 id="garment-picker-title" className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight">
            {t.models}
          </h2>
          <div className="inline-flex gap-1 rounded-full border border-line bg-white/60 p-0.5" role="group" aria-label={t.cut}>
            {SHELVES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setShown({ shelf: c, forOpen: open })}
                aria-pressed={c === shelf}
                title={c === OTHER ? t.otherTitle : undefined}
                className="rounded-full px-2.5 py-1 text-[11px] font-medium text-muted transition-colors hover:text-ink aria-pressed:bg-ink aria-pressed:text-white"
              >
                {SHELF_LABELS[c]}
              </button>
            ))}
          </div>
        </div>
        <input
          ref={search}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.search}
          aria-label={t.searchLabel}
          className="w-full rounded-full border border-line bg-white/80 px-3.5 py-1.5 text-xs outline-none placeholder:text-muted focus:border-ink"
        />
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {/* A pattern of one's own: drawn in the 2D editor, from simple shapes or from a garment of the catalogue — a garment: not on the shelf of what is not worn. */}
        {shelf !== OTHER && (
        <section className="mb-5 rounded-xl border border-line bg-white/50 p-3" aria-labelledby="garment-picker-drawing">
          <div className="flex flex-col gap-2.5">
            <div className="min-w-0 flex-1">
              <h3 id="garment-picker-drawing" className="text-sm font-semibold">
                {t.draw}
                {current === DRAWING && <span className="ml-2 rounded-full bg-ink px-2 py-0.5 text-[10px] font-medium text-white">{t.current}</span>}
              </h3>
              <p className="mt-0.5 text-[11px] leading-snug text-muted">
                {t.drawHelp}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {hasDrawing && current !== DRAWING && (
                <button type="button" onClick={() => onSelect(DRAWING)} className="rounded-full bg-ink px-3.5 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90">
                  {t.resume}
                </button>
              )}
              <button type="button" onClick={() => onDraw("simple")} className="rounded-full border border-ink px-3.5 py-1.5 text-xs font-medium transition-colors hover:bg-ink hover:text-white">
                {t.simple}
              </button>
              <button
                type="button"
                onClick={() => onDraw("copy")}
                disabled={!canCopy}
                title={canCopy ? t.copyOk : worn && !isWorn(worn) ? t.copyObject : t.copyDrawn}
                className="rounded-full border border-ink px-3.5 py-1.5 text-xs font-medium transition-colors hover:bg-ink hover:text-white disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-ink"
              >
                {t.copy}
                {worn ? ` (${worn.short.toLowerCase()})` : ""}
              </button>
              <span className="inline-flex items-stretch overflow-hidden rounded-full border border-ink text-xs font-medium">
                <label
                  title={t.importTitle}
                  className="cursor-pointer px-3.5 py-1.5 transition-colors hover:bg-ink hover:text-white focus-within:bg-ink focus-within:text-white"
                >
                  {t.import}
                  <input
                    type="file"
                    accept=".dxf,application/dxf,image/vnd.dxf"
                    className="sr-only"
                    onChange={(e) => {
                      void readFile(e.target.files?.[0]);
                      e.target.value = ""; // the same file can be chosen again
                    }}
                  />
                </label>
                <select value={units} onChange={(e) => setUnits(e.target.value as DxfUnits)} aria-label={t.unitsLabel} title={t.unitsTitle} className="border-l border-ink bg-transparent px-1.5 text-[11px] font-normal outline-none">
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {t.units[u]}
                    </option>
                  ))}
                </select>
              </span>
            </div>
          </div>
          {importError && (
            <p className="mt-2 text-[11px] text-[#b2442f]" role="alert">
              {importError}
            </p>
          )}
          {hasDrawing && <p className="mt-2 text-[10.5px] text-muted">{t.restart}</p>}
        </section>
        )}

        {/* The visitor's own: variants and retouches, kept on their account. */}
        {mine.length > 0 && (
          <section className="mb-5" aria-labelledby="garment-picker-saved">
            <h3 id="garment-picker-saved" className="mb-2 text-sm font-semibold">
              {t.mine} <span className="font-normal text-muted">{account.saving ? t.mineNote : t.mineGuest}</span>
            </h3>
            <ul className={GRID}>
              {mine.map((p) => (
                <PatternCard
                  key={p.id}
                  name={p.name}
                  note={p.note || t.pieces(p.free.pieces.length)}
                  thumb={thumbOf(p.free)}
                  worn={p.id === savedId && current === DRAWING}
                  onWear={() => onWearSaved(p.id)}
                  onForget={() => onForgetSaved(p.id)}
                />
              ))}
            </ul>
          </section>
        )}

        {(mine.length > 0 || common.length > 0) && catalogue.length > 0 && <h3 className="mb-2 text-sm font-semibold">{t.catalogue}</h3>}
        {words.length > 0 && !mine.length && !common.length && !catalogue.length && (
          <p className="rounded-xl border border-line bg-panel p-4 text-xs text-muted">{t.none(query.trim())}</p>
        )}
        <ul className={GRID}>
          {catalogue.map((g: GarmentDef) => {
            const selected = g.id === current;
            // The same style in the other cut is worn: this card switches the cut.
            const twin = !selected && !!worn?.cut && shelf !== OTHER && g.id === garmentId(worn.style, shelf);
            return (
              <li key={g.id}>
                <button
                  type="button"
                  onClick={() => onSelect(g.id)}
                  aria-pressed={selected}
                  title={g.description}
                  className="group flex h-full w-full flex-col overflow-hidden rounded-xl border border-line bg-panel text-left shadow-sm transition hover:-translate-y-0.5 hover:border-ink hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-pressed:border-ink aria-pressed:ring-1 aria-pressed:ring-ink"
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-canvas">
                    {g.image ? (
                      <Image
                        src={g.image}
                        alt=""
                        width={THUMB.w}
                        height={THUMB.h}
                        sizes="(min-width: 768px) 160px, 46vw"
                        className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <GarmentGlyph garment={g} className="size-full p-9 text-muted" />
                    )}
                    {(selected || twin) && (
                      <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-medium ${selected ? "bg-ink text-white" : "bg-white/90 text-ink"}`}>
                        {selected ? t.current : t.currentIn(CUT_LABELS[worn!.cut!].toLowerCase())}
                      </span>
                    )}
                  </div>
                  <div className="px-2.5 py-2">
                    <p className="truncate text-[13px] font-semibold leading-tight">{g.name}</p>
                    <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-muted">
                      <Gloss passive>{g.description}</Gloss>
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>

        {/* The shared library, below the catalogue: what the assistant drew, for every visitor. */}
        {common.length > 0 && (
          <section className="mt-5" aria-labelledby="garment-picker-shared">
            <h3 id="garment-picker-shared" className="mb-2 text-sm font-semibold">
              {t.shared} <span className="font-normal text-muted">{t.sharedNote}</span>
            </h3>
            <ul className={GRID}>
              {common.map((p) => (
                <PatternCard key={p.id} name={p.name} note={p.note || t.pieces(p.pieces)} thumb={p.thumb} worn={p.id === savedId && current === DRAWING} onWear={() => onWearShared(p.id)} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
