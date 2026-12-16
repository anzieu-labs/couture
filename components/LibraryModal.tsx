"use client";

import { useEffect, useState } from "react";
import type { GirthTargets } from "@/lib/avatar/fit";
import type { Morphology } from "@/lib/avatar/morphology";
import { LOCALE, messages } from "@/lib/i18n";
import { term } from "@/lib/i18n/terms";
import { thumbOf, type PatternThumb } from "@/lib/pattern/thumb";
import { useLibrary } from "./hooks/useLibrary";
import { embroideryImageUrl, useMyEmbroideries } from "./hooks/useMyEmbroideries";
import { useMyMorphologies, type MyMorphology } from "./hooks/useMyMorphologies";
import { useMyTextiles, type MyTextile } from "./hooks/useMyTextiles";
import { useMyProjects, type MyProject } from "./hooks/useMyProjects";
import { GARMENTS } from "@/lib/pattern/garments";
import { useLanguage } from "./hooks/useT";
import { Swatch } from "./Swatch";
import { textileSummary } from "./TextilePicker";

type Tab = "projects" | "patterns" | "textiles" | "morphologies" | "embroideries";
const TABS: Tab[] = ["projects", "patterns", "textiles", "morphologies", "embroideries"];

const T = messages({
  fr: {
    title: "Ma bibliothèque",
    close: "Fermer",
    tabs: { projects: "Projets", patterns: "Patrons", textiles: "Tissus", morphologies: "Morphologies", embroideries: "Broderies" } as Record<Tab, string>,
    empty: {
      projects: "Aucun projet : le bouton Enregistrer de l'île garde celui en cours, avec son patron, son tissu, sa broderie et son corps.",
      patterns: "Aucun patron : ceux que vous dessinez, retouchez ou enregistrez arrivent ici.",
      textiles: "Aucun tissu : dans l'onglet Tissu, le tissu sur mesure s'enregistre dans vos tissus.",
      morphologies: "Aucune morphologie : enregistrez celle du mannequin, ci-dessus ou dans l'onglet Morphologie.",
      embroideries: "Aucune broderie : chaque image brodée dans l'onglet Broderie arrive ici.",
    } as Record<Tab, string>,
    open: "Charger",
    rename: "Renommer",
    save: "Valider",
    cancel: "Annuler",
    remove: "Supprimer",
    confirm: (name: string) => `Supprimer « ${name} » ? Ce n'est pas réversible.`,
    saveMorph: "Enregistrer la morphologie actuelle",
    saveAsNew: "Enregistrer comme nouvelle",
    updateMorph: (name: string) => `Mettre à jour « ${name} »`,
    morphName: "Nom de la morphologie",
    defaultMorph: "Ma morphologie",
    updated: (date: string) => `modifié le ${date}`,
    pieces: (n: number) => `${n} pièce${n > 1 ? "s" : ""}`,
    body: (cm: number, gender: string) => `${gender} · ${cm} cm`,
    genders: { man: "homme", woman: "femme" },
  },
  en: {
    title: "My library",
    close: "Close",
    tabs: { projects: "Projects", patterns: "Patterns", textiles: "Fabrics", morphologies: "Bodies", embroideries: "Embroideries" },
    empty: {
      projects: "No project: the island's Save button keeps the one in progress, with its pattern, fabric, embroidery and body.",
      patterns: "No pattern: the ones you draw, alter or save come here.",
      textiles: "No fabric: in the Fabric tab, the custom fabric can be saved to your fabrics.",
      morphologies: "No body: save the mannequin's, above or in the Body tab.",
      embroideries: "No embroidery: each image embroidered in the Embroidery tab comes here.",
    },
    open: "Load",
    rename: "Rename",
    save: "Save",
    cancel: "Cancel",
    remove: "Delete",
    confirm: (name: string) => `Delete “${name}”? This cannot be undone.`,
    saveMorph: "Save the current body",
    saveAsNew: "Save as new",
    updateMorph: (name: string) => `Update “${name}”`,
    morphName: "Name of the body",
    defaultMorph: "My body",
    updated: (date: string) => `changed on ${date}`,
    pieces: (n: number) => `${n} piece${n > 1 ? "s" : ""}`,
    body: (cm: number, gender: string) => `${gender} · ${cm} cm`,
    genders: { man: "man", woman: "woman" },
  },
  es: {
    title: "Mi biblioteca",
    close: "Cerrar",
    tabs: { projects: "Proyectos", patterns: "Patrones", textiles: "Telas", morphologies: "Morfologías", embroideries: "Bordados" },
    empty: {
      projects: "Ningún proyecto: el botón Guardar de la isla guarda el que está en curso, con su patrón, su tela, su bordado y su cuerpo.",
      patterns: "Ningún patrón: los que dibujas, retocas o guardas llegan aquí.",
      textiles: "Ninguna tela: en la pestaña Tela, la tela a medida se guarda en tus telas.",
      morphologies: "Ninguna morfología: guarda la del maniquí, arriba o en la pestaña Morfología.",
      embroideries: "Ningún bordado: cada imagen bordada en la pestaña Bordado llega aquí.",
    },
    open: "Cargar",
    rename: "Renombrar",
    save: "Aceptar",
    cancel: "Cancelar",
    remove: "Eliminar",
    confirm: (name: string) => `¿Eliminar «${name}»? No se puede deshacer.`,
    saveMorph: "Guardar la morfología actual",
    saveAsNew: "Guardar como nueva",
    updateMorph: (name: string) => `Actualizar «${name}»`,
    morphName: "Nombre de la morfología",
    defaultMorph: "Mi morfología",
    updated: (date: string) => `modificado el ${date}`,
    pieces: (n: number) => `${n} pieza${n > 1 ? "s" : ""}`,
    body: (cm: number, gender: string) => `${gender} · ${cm} cm`,
    genders: { man: "hombre", woman: "mujer" },
  },
  de: {
    title: "Meine Bibliothek",
    close: "Schließen",
    tabs: { projects: "Projekte", patterns: "Schnittmuster", textiles: "Stoffe", morphologies: "Figuren", embroideries: "Stickereien" },
    empty: {
      projects: "Kein Projekt: Die Schaltfläche Speichern der Insel bewahrt das laufende auf, mit Schnittmuster, Stoff, Stickerei und Figur.",
      patterns: "Kein Schnittmuster: Die, die Sie zeichnen, ändern oder speichern, landen hier.",
      textiles: "Kein Stoff: Im Tab Stoff kann der eigene Stoff in Ihren Stoffen gespeichert werden.",
      morphologies: "Keine Figur: Speichern Sie die der Puppe, oben oder im Tab Figur.",
      embroideries: "Keine Stickerei: Jedes im Tab Stickerei gestickte Bild landet hier.",
    },
    open: "Laden",
    rename: "Umbenennen",
    save: "Speichern",
    cancel: "Abbrechen",
    remove: "Löschen",
    confirm: (name: string) => `„${name}“ löschen? Das kann nicht rückgängig gemacht werden.`,
    saveMorph: "Aktuelle Figur speichern",
    saveAsNew: "Als neu speichern",
    updateMorph: (name: string) => `Aktualisieren: „${name}“`,
    morphName: "Name der Figur",
    defaultMorph: "Meine Figur",
    updated: (date: string) => `geändert am ${date}`,
    pieces: (n: number) => `${n} Teil${n === 1 ? "" : "e"}`,
    body: (cm: number, gender: string) => `${gender} · ${cm} cm`,
    genders: { man: "Mann", woman: "Frau" },
  },
});

interface Props {
  open: boolean;
  onClose: () => void;
  /** The workshop's body as shown: what "save the current body" keeps. */
  morph: Morphology;
  targets: GirthTargets;
  /** Each item taken into the workshop (the modal closes after). */
  onOpenPattern: (id: string) => void;
  onOpenTextile: (textile: MyTextile) => void;
  onOpenMorphology: (morphology: MyMorphology) => void;
  onOpenEmbroidery: (id: string) => void;
  onOpenProject: (project: MyProject) => void;
}

/**
 * Ma bibliothèque: everything the signed-in person keeps on their account, gathered in one
 * place — their patterns, fabrics, bodies and embroideries, a tab each — to open in the
 * workshop, rename or delete. Opened from the account's menu (AccountButton.tsx).
 */
export function LibraryModal({ open, onClose, morph, targets, onOpenPattern, onOpenTextile, onOpenMorphology, onOpenEmbroidery, onOpenProject }: Props) {
  const language = useLanguage();
  const t = T[language];
  const [tab, setTab] = useState<Tab>("projects");
  const projects = useMyProjects();
  const library = useLibrary();
  const textiles = useMyTextiles();
  const morphologies = useMyMorphologies();
  const embroideries = useMyEmbroideries();
  const date = (ms: number) => new Date(ms).toLocaleDateString(LOCALE[language], { day: "numeric", month: "short", year: "numeric" });

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, onClose]);
  if (!open) return null;

  const take = (run: () => void) => {
    run();
    onClose();
  };
  const items: Item[] =
    tab === "projects"
      ? projects.projects.map((p) => ({
          id: p.id,
          name: p.name,
          meta: `${p.pattern.kind === "free" ? (p.pattern.name ?? "") : (GARMENTS.find((g) => g.id === p.pattern.kind)?.name ?? "")} · ${t.updated(date(p.updatedAt))}`,
          visual: <span className="size-full" style={{ background: p.fabric.colors?.primary }} />,
          onOpen: () => take(() => onOpenProject(p)),
          onRename: (name) => projects.rename(p.id, name),
          onRemove: () => projects.remove(p.id),
        }))
      : tab === "patterns"
      ? library.patterns.map((p) => ({
          id: p.id,
          name: p.name,
          meta: `${t.pieces(p.free.pieces.length)} · ${t.updated(date(p.updatedAt))}`,
          // eslint-disable-next-line @next/next/no-img-element -- a data URL
          visual: p.preview ? <img src={p.preview} alt="" className="size-full object-cover" /> : <PatternVisual thumb={thumbOf(p.free)} />,
          onOpen: () => take(() => onOpenPattern(p.id)),
          onRename: (name) => library.rename(p.id, name),
          onRemove: () => library.remove(p.id),
        }))
      : tab === "textiles"
        ? textiles.textiles.map((m) => ({
            id: m.id,
            name: m.textile.name,
            meta: textileSummary(m.textile),
            visual: <Swatch textile={m.textile} colors={m.colors} className="size-full" />,
            onOpen: () => take(() => onOpenTextile(m)),
            onRename: (name) => textiles.rename(m.id, name),
            onRemove: () => textiles.remove(m.id),
          }))
        : tab === "morphologies"
          ? morphologies.morphologies.map((m) => ({
              id: m.id,
              name: m.name,
              meta: `${t.body(Math.round(m.morph.statureCm), m.morph.gender >= 0.5 ? t.genders.woman : t.genders.man)} · ${t.updated(date(m.updatedAt))}`,
              visual: <BodyVisual morph={m.morph} />,
              onOpen: () => take(() => onOpenMorphology(m)),
              onRename: (name) => morphologies.rename(m.id, name),
              onRemove: () => morphologies.remove(m.id),
            }))
          : embroideries.embroideries.map((e) => ({
              id: e.id,
              name: e.name,
              meta: t.updated(date(e.updatedAt)),
              // eslint-disable-next-line @next/next/no-img-element
              visual: <img src={embroideryImageUrl(e.id)} alt="" loading="lazy" className="size-full object-contain p-1" />,
              onOpen: () => take(() => onOpenEmbroidery(e.id)),
              onRename: (name) => embroideries.update(e.id, { name: name.trim().slice(0, 120) }),
              onRemove: () => embroideries.remove(e.id),
            }));

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="library-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[min(720px,calc(100dvh-2rem))] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-line bg-panel shadow-2xl"
      >
        <header className="flex items-center gap-3 px-6 pt-5">
          <h2 id="library-title" className="min-w-0 flex-1 font-serif text-3xl leading-tight">
            {t.title}
          </h2>
          <button type="button" onClick={onClose} aria-label={t.close} title={t.close} className="grid size-8 place-items-center rounded-full border border-line text-muted transition-colors hover:border-ink hover:text-ink">
            <svg viewBox="0 0 20 20" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </header>
        <div role="tablist" className="mt-3 flex gap-5 border-b border-line px-6">
          {TABS.map((id) => {
            const count = { projects: projects.projects.length, patterns: library.patterns.length, textiles: textiles.textiles.length, morphologies: morphologies.morphologies.length, embroideries: embroideries.embroideries.length }[id];
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className="-mb-px flex items-center gap-1.5 border-b-2 border-transparent pb-2.5 text-sm font-medium text-muted transition-colors hover:text-ink aria-selected:border-ink aria-selected:text-ink"
              >
                {t.tabs[id]}
                <span className="rounded-full bg-canvas px-1.5 py-px text-[10px] tabular-nums text-muted">{count}</span>
              </button>
            );
          })}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4" role="tabpanel">
          {tab === "morphologies" && <SaveMorphology morph={morph} targets={targets} />}
          {items.length === 0 ? (
            <p className="rounded-xl border border-line bg-white/50 p-4 text-xs text-muted">{t.empty[tab]}</p>
          ) : (
            <ul className="divide-y divide-line">
              {items.map((item) => (
                <Row key={item.id} item={item} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

interface Item {
  id: string;
  name: string;
  meta: string;
  visual: React.ReactNode;
  onOpen: () => void;
  onRename: (name: string) => void;
  onRemove: () => void;
}

/** One thing kept: its picture, its name (renamed in place), and what can be done with it. */
function Row({ item }: { item: Item }) {
  const t = T[useLanguage()];
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft.trim() && draft.trim() !== item.name) item.onRename(draft);
    setDraft(null);
  };
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-white">{item.visual}</span>
      <div className="min-w-0 flex-1">
        {draft === null ? (
          <p className="truncate text-sm font-semibold">{term(item.name)}</p>
        ) : (
          <input
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            value={draft}
            maxLength={80}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit();
              if (e.key === "Escape") {
                e.stopPropagation();
                setDraft(null);
              }
            }}
            aria-label={t.rename}
            className="w-full rounded-md border border-ink bg-white px-2 py-1 text-sm outline-none"
          />
        )}
        <p className="truncate text-[11px] text-muted">{item.meta}</p>
      </div>
      {draft === null ? (
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={item.onOpen} className="rounded-full bg-ink px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90">
            {t.open}
          </button>
          <button type="button" onClick={() => setDraft(item.name)} className="rounded-full border border-line px-3 py-1.5 text-xs font-medium transition-colors hover:border-ink">
            {t.rename}
          </button>
          <button
            type="button"
            onClick={() => window.confirm(t.confirm(item.name)) && item.onRemove()}
            className="rounded-full border border-line px-3 py-1.5 text-xs font-medium text-[#b2442f] transition-colors hover:border-[#b2442f]"
          >
            {t.remove}
          </button>
        </div>
      ) : (
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={commit} className="rounded-full bg-ink px-3 py-1.5 text-xs font-medium text-white">
            {t.save}
          </button>
          <button type="button" onClick={() => setDraft(null)} className="rounded-full border border-line px-3 py-1.5 text-xs font-medium">
            {t.cancel}
          </button>
        </div>
      )}
    </li>
  );
}

/**
 * The body shown kept under a name: from the library, as from the morphology tab. Dressed in
 * one of the saved bodies (or just saved as one), it is that one that is updated — its id stays,
 * whatever its name; a copy is a new one.
 */
export function SaveMorphology({ morph, targets }: { morph: Morphology; targets: GirthTargets }) {
  const t = T[useLanguage()];
  const morphologies = useMyMorphologies();
  const [name, setName] = useState("");
  const worn = morphologies.morphologies.find((m) => m.id === morphologies.current);
  return (
    <form
      className="mb-4 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        morphologies.save(name || t.defaultMorph, morph, targets);
        setName("");
      }}
    >
      {worn && (
        <button
          type="button"
          onClick={() => morphologies.save(name, morph, targets, worn.id)}
          className="shrink-0 rounded-full bg-ink px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
        >
          {t.updateMorph(worn.name)}
        </button>
      )}
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={80}
        placeholder={t.defaultMorph}
        aria-label={t.morphName}
        className="min-w-0 flex-1 rounded-full border border-line bg-white/80 px-3.5 py-1.5 text-xs outline-none placeholder:text-muted focus:border-ink"
      />
      <button type="submit" className="shrink-0 rounded-full border border-ink px-3 py-1.5 text-xs font-medium transition-colors hover:bg-ink hover:text-white">
        {worn ? t.saveAsNew : t.saveMorph}
      </button>
    </form>
  );
}

function PatternVisual({ thumb }: { thumb: PatternThumb }) {
  return (
    <svg viewBox={`-4 -4 ${thumb.width + 8} ${thumb.height + 8}`} className="size-full p-1" preserveAspectRatio="xMidYMid meet" aria-hidden>
      {thumb.pieces.map((piece) => (
        <polygon key={piece.id} points={piece.points} fill="white" stroke="var(--color-ink)" strokeWidth={Math.max(thumb.width, thumb.height) / 60} strokeLinejoin="round" />
      ))}
    </svg>
  );
}

/** A body, drawn as a silhouette as tall and as broad as it is. */
function BodyVisual({ morph }: { morph: Morphology }) {
  const h = Math.max(8, 18 + ((morph.statureCm - 150) / 50) * 22), w = 7 + morph.weight * 6;
  return (
    <svg viewBox="0 0 48 48" className="size-full" aria-hidden>
      <circle cx="24" cy={46 - h - 3} r="3" fill="var(--color-ink)" />
      <rect x={24 - w / 2} y={46 - h} width={w} height={h} rx={w / 2.4} fill="var(--color-ink)" opacity={0.85} />
    </svg>
  );
}
