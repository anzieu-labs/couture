"use client";

import { useEffect, useRef, useState } from "react";
import { messages } from "@/lib/i18n";
import { CUSTOM_TEXTILE, customTextile, textileWord, type Textile } from "@/lib/textiles/catalog";
import type { TextileColors } from "@/lib/textiles/generate";
import { searchable } from "./hooks/useLibrary";
import { useMyTextiles, type MyTextile } from "./hooks/useMyTextiles";
import { useT } from "./hooks/useT";
import { Swatch } from "./Swatch";
import { Gloss } from "./Term";

interface Props {
  open: boolean;
  /** The textiles offered: the library's, then the user's own. */
  textiles: readonly Textile[];
  /** Id of the textile the garment is made of (lib/textiles/catalog.ts). */
  current: string;
  /** The colours each textile is shown in: the user's own, kept per textile. */
  colorsById: Record<string, TextileColors>;
  onSelect: (id: string) => void;
  /** One of the person's own textiles chosen (hooks/useMyTextiles.ts): it becomes the custom textile. */
  onSelectMine: (textile: MyTextile) => void;
  /** The one of the person's own textiles worn now, if any. */
  wornMine?: string;
  onClose: () => void;
}

/** One line under a textile's name: what it is, how heavy, how it hangs. */
export const textileSummary = (t: Textile) => `${textileWord(t.family)} · ${t.weight} g/m² · ${textileWord(t.drape)}`;
/** A textile's name: the custom one's, as long as the user left it, in the language of the page. */
export const textileName = (t: Textile) => textileWord(t.name);

/** A row of the list: its sample, then what it is. */
const ROW = "group flex w-full items-center gap-3 rounded-xl border border-line bg-panel py-2 pl-2 text-left transition hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

const T = messages({
  fr: {
    back: "Revenir à l'atelier",
    backShort: "Retour",
    title: "Choisir un tissu",
    search: "Rechercher un tissu…",
    searchLabel: "Rechercher un tissu",
    intro: "Son aspect, et sa mécanique : grammage, rigidité, élasticité. Le vêtement est recousu dedans.",
    none: (q: string) => `Aucun tissu de la bibliothèque ne correspond à « ${q} ».`,
    own: "Définissez-le vous-même : grammage, épaisseur, rigidité, élasticité.",
    current: "Actuel",
    addCustom: "Ajouter un tissu sur mesure",
    mine: "Mes tissus",
    library: "Bibliothèque",
    forget: (name: string) => `Supprimer « ${name} » de mes tissus`,
  },
  en: {
    back: "Back to the workshop",
    backShort: "Back",
    title: "Choose a fabric",
    search: "Search for a fabric…",
    searchLabel: "Search for a fabric",
    intro: "Its look, and its mechanics: weight, stiffness, stretch. The garment is sewn again in it.",
    none: (q: string) => `No fabric of the library matches “${q}”.`,
    own: "Set it yourself: weight, thickness, stiffness, stretch.",
    current: "Current",
    addCustom: "Add a custom fabric",
    mine: "My fabrics",
    library: "Library",
    forget: (name: string) => `Delete “${name}” from my fabrics`,
  },
  es: {
    back: "Volver al taller",
    backShort: "Volver",
    title: "Elegir una tela",
    search: "Buscar una tela…",
    searchLabel: "Buscar una tela",
    intro: "Su aspecto y su mecánica: gramaje, rigidez, elasticidad. La prenda se vuelve a coser con ella.",
    none: (q: string) => `Ninguna tela de la biblioteca corresponde a «${q}».`,
    own: "Defínela tú: gramaje, grosor, rigidez, elasticidad.",
    current: "Actual",
    addCustom: "Añadir un tejido a medida",
    mine: "Mis telas",
    library: "Biblioteca",
    forget: (name: string) => `Eliminar «${name}» de mis telas`,
  },
  de: {
    back: "Zurück zum Atelier",
    backShort: "Zurück",
    title: "Stoff wählen",
    search: "Stoff suchen…",
    searchLabel: "Stoff suchen",
    intro: "Sein Aussehen und seine Mechanik: Gewicht, Steifigkeit, Dehnung. Das Kleidungsstück wird darin neu genäht.",
    none: (q: string) => `Kein Stoff der Bibliothek passt zu „${q}“.`,
    own: "Selbst einstellen: Gewicht, Dicke, Steifigkeit, Dehnung.",
    current: "Aktuell",
    addCustom: "Eigenen Stoff hinzufügen",
    mine: "Meine Stoffe",
    library: "Bibliothek",
    forget: (name: string) => `„${name}“ aus meinen Stoffen löschen`,
  },
});

/**
 * The textile picker, the garment picker's twin (GarmentPicker.tsx): it takes the place of the
 * workshop's side panel while a textile is chosen (Studio.tsx). A search, then small cards,
 * each with a swatch of the textile in its colours, its name and what it is. Escape goes back.
 */
export function TextilePicker({ open, textiles, current, colorsById, onSelect, onSelectMine, wornMine, onClose }: Props) {
  const mine = useMyTextiles();
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    search.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onClose]);
  // The swatches are drawn the first time the picker opens, not with the panel.
  const [seen, setSeen] = useState(open);
  if (open && !seen) setSeen(true);
  // Search: the textiles whose name or description (family, weave, composition, drape) has every word typed.
  const [query, setQuery] = useState("");
  const t = useT(T);
  const words = searchable(query).split(/\s+/).filter(Boolean);
  // The library's textiles (one's own is offered apart, at the foot of Mes tissus).
  const found = textiles.filter((x) => x.id !== CUSTOM_TEXTILE).filter((x) => {
    const text = searchable(`${textileName(x)} ${x.name} ${textileSummary(x)} ${x.family} ${x.structure} ${x.composition} ${x.drape} ${x.weight} g`);
    return words.every((w) => text.includes(w));
  });
  // Nothing of the library answers the search: the user's own textile, to be set to what they were looking for.
  const none = words.length > 0 && !found.length;
  // The library's textiles; one's own is added at the foot of Mes tissus (always, or when the search finds nothing).
  const shown = found;
  const addOwn = !words.length || none;
  // The person's own textiles, first (an empty list for someone not signed in), searched like the library.
  const owned = mine.textiles.filter((m) => {
    const text = searchable(`${m.textile.name} ${textileSummary(m.textile)} ${m.textile.structure} ${m.textile.composition} ${m.textile.weight} g`);
    return words.every((w) => text.includes(w));
  });

  return (
    <div className="flex h-full min-h-0 flex-col bg-panel" role="region" aria-labelledby="textile-picker-title">
      <header className="border-b border-line px-5 pb-3 pt-3 md:pt-4">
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
          <h2 id="textile-picker-title" className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight">
            {t.title}
          </h2>
        </div>
        <input
          ref={search}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.search}
          aria-label={t.searchLabel}
          className="mt-2.5 w-full rounded-full border border-line bg-white/80 px-3.5 py-1.5 text-xs outline-none placeholder:text-muted focus:border-ink"
        />
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <p className="mb-3 text-[11px] leading-snug text-muted"><Gloss>{t.intro}</Gloss></p>
        {seen && none && (
          <p className="mb-3 rounded-xl border border-line bg-white/50 p-3 text-xs text-muted">
            {t.none(query.trim())} <Gloss>{t.own}</Gloss>
          </p>
        )}
        {seen && (owned.length > 0 || addOwn) && (
          <section className="mb-5" aria-labelledby="textile-picker-mine">
            <h3 id="textile-picker-mine" className="mb-2 text-sm font-semibold">
              {t.mine}
            </h3>
            <ul className="flex flex-col gap-1.5">
              {owned.map((m) => (
                <li key={m.id} className="relative">
                  <button
                    type="button"
                    onClick={() => onSelectMine(m)}
                    aria-pressed={m.id === wornMine}
                    className={`${ROW} pr-10 aria-pressed:border-ink aria-pressed:ring-1 aria-pressed:ring-ink`}
                  >
                    <Swatch textile={m.textile} colors={m.colors} className="size-14 shrink-0 overflow-hidden rounded-lg ring-1 ring-line" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-[13px] font-semibold leading-tight">
                        <span className="truncate">{m.textile.name}</span>
                        {m.id === wornMine && <span className="shrink-0 rounded-full bg-ink px-2 py-0.5 text-[10px] font-medium text-white">{t.current}</span>}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] leading-snug text-muted">
                        <Gloss passive>{textileSummary(m.textile)}</Gloss>
                      </p>
                      <p className="mt-0.5 truncate text-[10.5px] leading-snug text-muted">{[m.textile.structure, m.textile.composition].filter(Boolean).join(" · ")}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => mine.remove(m.id)}
                    aria-label={t.forget(m.textile.name)}
                    title={t.forget(m.textile.name)}
                    className="absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full border border-line bg-white/90 text-xs text-muted transition-colors hover:border-[#b2442f] hover:text-[#b2442f]"
                  >
                    ×
                  </button>
                </li>
              ))}
              {/* At the foot of Mes tissus: a textile of one's own, started anew — an empty sample, to be made and named. */}
              {addOwn && (
                <li>
                  <button type="button" onClick={() => onSelect(CUSTOM_TEXTILE)} className={`${ROW} pr-3`}>
                    <span className="grid size-14 shrink-0 place-items-center rounded-lg border border-dashed border-line bg-canvas text-xl leading-none text-muted transition-colors group-hover:border-ink group-hover:text-ink" aria-hidden>
                      +
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold leading-tight">{textileName(customTextile())}</p>
                      <p className="mt-0.5 truncate text-[11px] leading-snug text-muted">{t.addCustom}</p>
                    </div>
                  </button>
                </li>
              )}
            </ul>
          </section>
        )}
        {seen && shown.length > 0 && <h3 className="mb-2 text-sm font-semibold">{t.library}</h3>}
        {seen && (
          <ul className="flex flex-col gap-1.5">
            {shown.map((x) => {
              const selected = x.id === current;
              return (
                <li key={x.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(x.id)}
                    aria-pressed={selected}
                    className={`${ROW} pr-3 aria-pressed:border-ink aria-pressed:ring-1 aria-pressed:ring-ink`}
                  >
                    <Swatch textile={x} colors={colorsById[x.id]} className="size-14 shrink-0 overflow-hidden rounded-lg ring-1 ring-line" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-[13px] font-semibold leading-tight">
                        <span className="truncate">{textileName(x)}</span>
                        {selected && <span className="shrink-0 rounded-full bg-ink px-2 py-0.5 text-[10px] font-medium text-white">{t.current}</span>}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] leading-snug text-muted">
                        <Gloss passive>{textileSummary(x)}</Gloss>
                      </p>
                      <p className="mt-0.5 truncate text-[10.5px] leading-snug text-muted">{[x.structure, x.composition].filter(Boolean).join(" · ")}</p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
