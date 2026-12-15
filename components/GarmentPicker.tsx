"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "@/lib/account/client";
import { thumbOf, type PatternThumb as Thumb } from "@/lib/pattern/thumb";
import { CUT_LABELS, garmentDef, garmentId, garmentsOf, OBJECTS, filedOn, filingOf, SHELF_LABELS, SHELVES, type Filing, type GarmentDef, type Shelf } from "@/lib/pattern/garments";
import { messages, plural } from "@/lib/i18n";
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
  /** The visitor's own patterns (hooks/useLibrary.ts: their variants and retouches, on their account), the pattern being worn, and how to wear or forget one of theirs. */
  saved: readonly SavedPattern[];
  savedId: string | null;
  onWearSaved: (id: string) => void;
  onForgetSaved: (id: string) => void;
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
 * each garment of the catalogue, or what is not worn), a pattern of one's own to start, then a list — the
 * person's own patterns, then the catalogue (meant to grow to dozens of
 * garments), each a row with a picture, its name and what it is. Escape goes back.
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
    back: "Revenir à l'atelier",
    backShort: "Retour",
    models: "Modèles",
    cut: "Coupe",
    otherTitle: "Ce qui ne se porte pas : cousu pour lui-même, sans mannequin",
    search: "Rechercher un vêtement…",
    searchLabel: "Rechercher un vêtement",
    unitsLabel: "Unités du fichier DXF",
    unitsTitle: "Unités du fichier : devinées, ou imposées si les pièces arrivent à la mauvaise taille",
    restart: "Un nouveau départ remplace le patron déjà dessiné.",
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
    back: "Back to the workshop",
    backShort: "Back",
    models: "Models",
    cut: "Cut",
    otherTitle: "What is not worn: sewn for itself, without the mannequin",
    search: "Search for a garment…",
    searchLabel: "Search for a garment",
    unitsLabel: "Units of the DXF file",
    unitsTitle: "Units of the file: guessed, or forced if the pieces come in at the wrong size",
    restart: "A fresh start replaces the pattern already drawn.",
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
    back: "Volver al taller",
    backShort: "Volver",
    models: "Modelos",
    cut: "Corte",
    otherTitle: "Lo que no se lleva puesto: cosido por sí mismo, sin maniquí",
    search: "Buscar una prenda…",
    searchLabel: "Buscar una prenda",
    unitsLabel: "Unidades del archivo DXF",
    unitsTitle: "Unidades del archivo: adivinadas, o impuestas si las piezas llegan con un tamaño equivocado",
    restart: "Empezar de nuevo sustituye el patrón ya dibujado.",
    pieces: (n: number) => `${n} ${plural(n, "pieza", "piezas")}`,
    mine: "Mis patrones",
    mineNote: "· variantes y retoques, guardados en tu cuenta",
    mineGuest: "· variantes y retoques de esta visita (inicia sesión para guardarlos)",
    catalogue: "Catálogo",
    none: (q: string) => `Ninguna prenda corresponde a «${q}». Pídesela al asistente: la dibujará y se guardará aquí.`,
  },
  de: {
    current: "Aktuell",
    currentIn: (cut: string) => `Aktuell in ${cut}`,
    remove: (name: string) => `Schnittmuster löschen: „${name}“`,
    removeTitle: "Dieses Schnittmuster aus Ihren Schnittmustern löschen",
    back: "Zurück zum Atelier",
    backShort: "Zurück",
    models: "Modelle",
    cut: "Schnitt",
    otherTitle: "Was nicht getragen wird: für sich genäht, ohne die Puppe",
    search: "Kleidungsstück suchen…",
    searchLabel: "Kleidungsstück suchen",
    unitsLabel: "Einheiten der DXF-Datei",
    unitsTitle: "Einheiten der Datei: geschätzt, oder erzwungen, wenn die Teile in falscher Größe ankommen",
    restart: "Ein Neuanfang ersetzt das bereits gezeichnete Schnittmuster.",
    pieces: (n: number) => `${n} ${plural(n, "Teil", "Teile")}`,
    mine: "Meine Schnittmuster",
    mineNote: "· Varianten und Änderungen, in Ihrem Konto gespeichert",
    mineGuest: "· Varianten und Änderungen dieses Besuchs (melden Sie sich an, um sie zu behalten)",
    catalogue: "Katalog",
    none: (q: string) => `Kein Kleidungsstück passt zu „${q}“. Fragen Sie den Assistenten: Er zeichnet es, und es wird hier aufbewahrt.`,
  },
});

/** A row of the list: its picture, then what it is. */
const ROW =
  "group flex w-full items-center gap-3 rounded-xl border border-line bg-panel py-2 pl-2 text-left transition hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink aria-pressed:border-ink aria-pressed:ring-1 aria-pressed:ring-ink";
/** A row's picture: as tall as a garment's. */
const PICTURE = "relative h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-canvas ring-1 ring-line";

/** The row of one of the person's own patterns. */
function PatternRow({ name, note, detail, thumb, preview, worn, onWear, onForget }: { name: string; note: string; detail: string; thumb: Thumb; preview?: string; worn: boolean; onWear: () => void; onForget: () => void }) {
  const t = useT(T);
  return (
    <li className="relative">
      <button type="button" onClick={onWear} aria-pressed={worn} title={note} className={`${ROW} pr-10`}>
        {/* The garment as it was when saved; the pieces drawn, for one kept before there were pictures. */}
        <span className={PICTURE}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URL */}
          {preview ? <img src={preview} alt="" className="size-full object-cover" /> : <PatternThumb thumb={thumb} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-[13px] font-semibold leading-tight">
            <span className="truncate">{name}</span>
            {worn && <span className="shrink-0 rounded-full bg-ink px-2 py-0.5 text-[10px] font-medium text-white">{t.current}</span>}
          </span>
          {note && (
            <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-muted">
              <Gloss passive>{note}</Gloss>
            </span>
          )}
          <span className="mt-0.5 block truncate text-[10.5px] leading-snug text-muted">{detail}</span>
        </span>
      </button>
      <button
        type="button"
        onClick={onForget}
        aria-label={t.remove(name)}
        title={t.removeTitle}
        className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full border border-line bg-white/90 text-xs text-muted transition-colors hover:border-[#b2442f] hover:text-[#b2442f]"
      >
        ×
      </button>
    </li>
  );
}

export function GarmentPicker({ open, current, onSelect, saved, savedId, onWearSaved, onForgetSaved, onClose }: Props) {
  const search = useRef<HTMLInputElement>(null);
  const t = useT(T);
  const account = useAccount();
  // The garment worn, when it is one of the catalogue's (not the user's own drawing).
  const worn = garmentDef(current) as ReturnType<typeof garmentDef> | undefined;
  // The shelf shown — a cut, or what is not worn: the worn garment's each time the picker opens, then as switched.
  const wornPattern = current === DRAWING && savedId ? saved.find((p) => p.id === savedId) : undefined;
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

  // Opened: the search is where one types; Escape goes back to the panel.
  useEffect(() => {
    if (!open) return;
    search.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onClose]);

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
        {/* The person's own: variants and retouches, kept on their account. */}
        {mine.length > 0 && (
          <section className="mb-5" aria-labelledby="garment-picker-saved">
            <h3 id="garment-picker-saved" className="mb-2 text-sm font-semibold">
              {t.mine} <span className="font-normal text-muted">{account.saving ? t.mineNote : t.mineGuest}</span>
            </h3>
            <ul className="flex flex-col gap-1.5">
              {mine.map((p) => (
                <PatternRow
                  key={p.id}
                  name={p.name}
                  note={p.note}
                  detail={t.pieces(p.free.pieces.length)}
                  thumb={thumbOf(p.free)}
                  preview={p.preview}
                  worn={p.id === savedId && current === DRAWING}
                  onWear={() => onWearSaved(p.id)}
                  onForget={() => onForgetSaved(p.id)}
                />
              ))}
            </ul>
          </section>
        )}

        {mine.length > 0 && catalogue.length > 0 && <h3 className="mb-2 text-sm font-semibold">{t.catalogue}</h3>}
        {words.length > 0 && !mine.length && !catalogue.length && (
          <p className="rounded-xl border border-line bg-panel p-4 text-xs text-muted">{t.none(query.trim())}</p>
        )}
        <ul className="flex flex-col gap-1.5">
          {catalogue.map((g: GarmentDef) => {
            const selected = g.id === current;
            // The same style in the other cut is worn: this row switches the cut.
            const twin = !selected && !!worn?.cut && shelf !== OTHER && g.id === garmentId(worn.style, shelf);
            return (
              <li key={g.id}>
                <button type="button" onClick={() => onSelect(g.id)} aria-pressed={selected} title={g.description} className={`${ROW} pr-3`}>
                  <span className={PICTURE}>
                    {g.image ? (
                      <Image src={g.image} alt="" width={THUMB.w} height={THUMB.h} sizes="48px" className="size-full object-cover" />
                    ) : (
                      <GarmentGlyph garment={g} className="size-full p-2 text-muted" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-[13px] font-semibold leading-tight">
                      <span className="truncate">{g.name}</span>
                      {(selected || twin) && (
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${selected ? "bg-ink text-white" : "border border-line text-ink"}`}>
                          {selected ? t.current : t.currentIn(CUT_LABELS[worn!.cut!].toLowerCase())}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-muted">
                      <Gloss passive>{g.description}</Gloss>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
