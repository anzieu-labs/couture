"use client";

import Image from "next/image";
import { type ReactNode, useEffect, useState } from "react";
import { useAccount } from "@/lib/account/client";
import { LOCALE, messages } from "@/lib/i18n";
import { garmentDef } from "@/lib/pattern/garments";
import { thumbOf } from "@/lib/pattern/thumb";
import { CUSTOM_TEXTILE, TEXTILES } from "@/lib/textiles/catalog";
import { GarmentGlyph } from "./GarmentCard";
import type { MyProject } from "./hooks/useMyProjects";
import { useLanguage } from "./hooks/useT";
import { SettingsPanel } from "./SettingsPanel";
import { textileName } from "./TextilePicker";

const T = messages({
  fr: {
    close: "Fermer",
    settings: "Réglages",
    fromFile: "En important un fichier de patron",
    fileFormats: "DXF (AAMA / ASTM)",
    unreadable: "Ce fichier ne peut pas être lu.",
    rename: "Renommer",
    share: "Partager",
    shared: "Lien copié",
    copyLink: "Copiez ce lien :",
    shareFailed: "Le lien n'a pas pu être créé.",
    shareTitle: "Copier un lien : la personne qui l'ouvre reçoit une copie de ce projet, l'original reste le vôtre.",
    remove: "Supprimer",
    confirm: (name: string) => `Supprimer le projet « ${name} » ? Ce n'est pas réversible.`,
    title: "Mes projets",
    worn: "En cours",
    updated: (d: string) => `Modifié le ${d}`,
    drawn: "Patron dessiné",
    start: "Commencer",
    startNote: "Un projet réunit le corps, le patron, le tissu et la broderie de ce que vous cousez, sous un nom.",
    fromCatalogue: "Depuis un vêtement du catalogue",
    fromAssistant: "En le décrivant à l'assistant",
    empty: "Aucun projet pour l'instant.",
    guest: "Connectez-vous pour garder vos projets d'une visite à l'autre.",
  },
  en: {
    close: "Close",
    settings: "Settings",
    fromFile: "By importing a pattern file",
    fileFormats: "DXF (AAMA / ASTM)",
    unreadable: "This file cannot be read.",
    rename: "Rename",
    share: "Share",
    shared: "Link copied",
    copyLink: "Copy this link:",
    shareFailed: "The link could not be made.",
    shareTitle: "Copy a link: whoever opens it gets a copy of this project; the original stays yours.",
    remove: "Delete",
    confirm: (name: string) => `Delete the project “${name}”? This cannot be undone.`,
    title: "My projects",
    worn: "In progress",
    updated: (d: string) => `Changed ${d}`,
    drawn: "Drawn pattern",
    start: "Start",
    startNote: "A project brings together the body, the pattern, the fabric and the embroidery of what you sew, under a name.",
    fromCatalogue: "From a garment of the catalogue",
    fromAssistant: "By describing it to the assistant",
    empty: "No project yet.",
    guest: "Sign in to keep your projects from one visit to the next.",
  },
  es: {
    close: "Cerrar",
    settings: "Ajustes",
    fromFile: "Importando un archivo de patrón",
    fileFormats: "DXF (AAMA / ASTM)",
    unreadable: "No se puede leer este archivo.",
    rename: "Renombrar",
    share: "Compartir",
    shared: "Enlace copiado",
    copyLink: "Copia este enlace:",
    shareFailed: "No se ha podido crear el enlace.",
    shareTitle: "Copiar un enlace: quien lo abra recibe una copia de este proyecto; el original sigue siendo tuyo.",
    remove: "Eliminar",
    confirm: (name: string) => `¿Eliminar el proyecto «${name}»? No se puede deshacer.`,
    title: "Mis proyectos",
    worn: "En curso",
    updated: (d: string) => `Modificado el ${d}`,
    drawn: "Patrón dibujado",
    start: "Empezar",
    startNote: "Un proyecto reúne el cuerpo, el patrón, la tela y el bordado de lo que coses, bajo un nombre.",
    fromCatalogue: "Desde una prenda del catálogo",
    fromAssistant: "Describiéndolo al asistente",
    empty: "Ningún proyecto por ahora.",
    guest: "Inicia sesión para guardar tus proyectos de una visita a otra.",
  },
  de: {
    close: "Schließen",
    settings: "Einstellungen",
    fromFile: "Durch Import einer Schnittmusterdatei",
    fileFormats: "DXF (AAMA / ASTM)",
    unreadable: "Diese Datei kann nicht gelesen werden.",
    rename: "Umbenennen",
    share: "Teilen",
    shared: "Link kopiert",
    copyLink: "Kopieren Sie diesen Link:",
    shareFailed: "Der Link konnte nicht erstellt werden.",
    shareTitle: "Einen Link kopieren: Wer ihn öffnet, erhält eine Kopie dieses Projekts; das Original bleibt Ihres.",
    remove: "Löschen",
    confirm: (name: string) => `Projekt „${name}“ löschen? Das kann nicht rückgängig gemacht werden.`,
    title: "Meine Projekte",
    worn: "In Arbeit",
    updated: (d: string) => `Geändert am ${d}`,
    drawn: "Gezeichnetes Schnittmuster",
    start: "Beginnen",
    startNote: "Ein Projekt vereint Figur, Schnittmuster, Stoff und Stickerei dessen, was Sie nähen, unter einem Namen.",
    fromCatalogue: "Aus einem Kleidungsstück des Katalogs",
    fromAssistant: "Durch Beschreibung für den Assistenten",
    empty: "Noch kein Projekt.",
    guest: "Melden Sie sich an, um Ihre Projekte von einem Besuch zum nächsten zu behalten.",
  },
});

export type ProjectStart = "catalogue" | "assistant";

interface Props {
  /** The account button (sign in, or the person and their menu), as at the top right of the workshop. */
  account?: ReactNode;
  open: boolean;
  projects: readonly MyProject[];
  /** The project worn in the workshop behind (null: none saved). */
  current: string | null;
  onOpen: (project: MyProject) => void;
  onStart: (from: ProjectStart) => void;
  /** A new project from a pattern file: throws, with a message, when it cannot be read. */
  onImport: (text: string) => void;
  onRename: (id: string, name: string) => void;
  onRemove: (id: string) => void;
  /** A copy of the project kept to be shared: answers its link (Studio.tsx). */
  onShare: (project: MyProject) => Promise<string>;
  /** Back to the workshop as it is (its close button, Escape, a click beside it). */
  onResume: () => void;
}

/**
 * The modal one arrives on, over the workshop: the projects of the account, the latest first, to take one up — or a
 * new one to start, from the catalogue, a drawing or the assistant. The workshop opens on a
 * project; its "Mes projets" button in the island comes back here (Studio.tsx).
 */
/** A round icon button on a project card. */
const ICON = "grid size-8 place-items-center rounded-full bg-white/95 shadow-sm transition-colors hover:bg-ink hover:text-white disabled:opacity-60";

export function ProjectsHome({ account, open, projects, current, onOpen, onStart, onImport, onRename, onRemove, onShare, onResume }: Props) {
  const language = useLanguage();
  const t = T[language];
  const { saving, status } = useAccount();
  // The settings' menu, under its button, as in the workshop.
  const [settingsOpen, setSettingsOpen] = useState(false);
  // What a pattern file that could not be read was told.
  const [importError, setImportError] = useState<string | null>(null);
  // The project being renamed, and its name as typed.
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const commitRename = () => {
    if (renaming && renaming.name.trim()) onRename(renaming.id, renaming.name);
    setRenaming(null);
  };
  // A project shared: its link being made, then copied (or not made), told on its button a moment.
  const [sharing, setSharing] = useState<{ id: string; state: "busy" | "done" | "failed"; url?: string } | null>(null);
  const share = async (p: MyProject) => {
    setSharing({ id: p.id, state: "busy" });
    try {
      const url = await onShare(p);
      await navigator.clipboard.writeText(url).catch(() => window.prompt(t.copyLink, url));
      setSharing({ id: p.id, state: "done", url });
    } catch {
      setSharing({ id: p.id, state: "failed" });
    }
    setTimeout(() => setSharing((s) => (s?.id === p.id && s.state !== "busy" ? null : s)), 2500);
  };
  const date = (ms: number) => new Date(ms).toLocaleDateString(LOCALE[language], { day: "numeric", month: "long" });

  // No project yet, signed in or not: one is started before the workshop opens — the modal does not close until then.
  const locked = projects.length === 0;
  useEffect(() => {
    if (!open || locked) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && !settingsOpen && onResume();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open, locked, onResume, settingsOpen]);
  if (!open) return null;

  // No project yet: the start takes the whole width, its three ways side by side.
  const empty = projects.length === 0;
  const start = (from: ProjectStart, label: string, n: string) => (
    <button
      type="button"
      onClick={() => onStart(from)}
      className={`group flex items-center gap-3 rounded-2xl border border-line bg-white/70 px-4 py-3 text-left text-sm transition hover:border-ink ${empty ? "sm:flex-col sm:items-start sm:gap-6 sm:px-5 sm:py-5" : ""}`}
    >
      <span className="font-serif text-2xl leading-none text-muted transition-colors group-hover:text-ink">{n}</span>
      {label}
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" onClick={locked ? undefined : onResume}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="projects-home-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-5xl flex-col gap-7 overflow-y-auto rounded-3xl border border-line bg-panel p-6 shadow-2xl md:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 id="projects-home-title" className="font-serif text-5xl leading-[0.9] tracking-tight md:text-6xl">
            {t.title}
          </h1>
          <div className="flex items-center gap-2">
            {/* The settings and the account, as at the top right of the workshop: reachable before a project is open. */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSettingsOpen(!settingsOpen)}
                aria-expanded={settingsOpen}
                aria-haspopup="dialog"
                className="h-11 rounded-full px-4 text-[13px] font-medium text-[#4a443d] transition-colors hover:text-ink aria-expanded:text-ink aria-expanded:underline aria-expanded:underline-offset-4"
              >
                {t.settings}
              </button>
              {settingsOpen && <div className="fixed inset-0 z-30" onClick={() => setSettingsOpen(false)} aria-hidden />}
              {settingsOpen && (
                // Fixed, over the modal (whose scroll would clip it), at the top right of the window.
                <div className="fixed right-4 top-20 z-40 max-h-[calc(100dvh-6rem)] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-line bg-white shadow-lg">
                  <SettingsPanel open onClose={() => setSettingsOpen(false)} />
                </div>
              )}
            </div>
            {account}
            {!locked && (
              <button type="button" onClick={onResume} aria-label={t.close} title={t.close} className="grid size-9 place-items-center rounded-full border border-line text-muted transition-colors hover:border-ink hover:text-ink">
                <svg viewBox="0 0 20 20" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
                  <path d="M5 5l10 10M15 5L5 15" />
                </svg>
              </button>
            )}
          </div>
        </div>

        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Always first: a new project to start. */}
          <li className={`flex flex-col gap-3 rounded-3xl border border-dashed border-line p-5 ${empty ? "col-span-full items-center gap-5 px-6 py-10 text-center md:py-14" : ""}`}>
            <span className={`font-serif leading-none ${empty ? "text-5xl" : "text-3xl"}`}>{t.start}</span>
            <p className={`text-xs leading-relaxed text-muted ${empty ? "max-w-md text-sm" : ""}`}>{empty ? `${t.empty} ${t.startNote}` : t.startNote}</p>
            <div className={empty ? "mt-3 grid w-full max-w-3xl grid-cols-1 gap-3 text-left sm:grid-cols-3" : "contents"}>
            {start("catalogue", t.fromCatalogue, "1")}
            {start("assistant", t.fromAssistant, "2")}
            {/* A pattern file (DXF, AAMA / ASTM): read, then shown in the 2D editor; what cannot be read is said here. */}
            <label className={`group flex cursor-pointer items-center gap-3 rounded-2xl border border-line bg-white/70 px-4 py-3 text-left text-sm transition hover:border-ink focus-within:border-ink ${empty ? "sm:flex-col sm:items-start sm:gap-6 sm:px-5 sm:py-5" : ""}`}>
              <span className="font-serif text-2xl leading-none text-muted transition-colors group-hover:text-ink">3</span>
              <span className="flex flex-col">
                {t.fromFile}
                <span className="text-[11px] text-muted">{t.fileFormats}</span>
              </span>
              <input
                type="file"
                accept=".dxf,application/dxf,image/vnd.dxf"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  void file.text().then((text) => {
                    try {
                      onImport(text);
                      setImportError(null);
                    } catch (err) {
                      setImportError(err instanceof Error ? err.message : t.unreadable);
                    }
                  });
                }}
              />
            </label>
            </div>
            {importError && (
              <p role="alert" className="text-[11px] leading-relaxed text-[#b2442f]">
                {importError}
              </p>
            )}
            {!saving && status !== "loading" && <p className="text-[11px] leading-relaxed text-muted">{t.guest}</p>}
          </li>
          {projects.map((p) => {
            const def = p.pattern.kind === "free" ? undefined : garmentDef(p.pattern.kind);
            const textile = p.fabric.id === CUSTOM_TEXTILE ? p.fabric.custom : TEXTILES.find((x) => x.id === p.fabric.id);
            const color = p.fabric.colors?.primary ?? "#cfc8bd";
            const thumb = !def && p.pattern.free?.pieces?.length ? thumbOf(p.pattern.free) : null;
            return (
              <li key={p.id} className="group/card relative">
                <button
                  type="button"
                  onClick={() => onOpen(p)}
                  className="group flex h-full w-full flex-col overflow-hidden rounded-3xl border border-line bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-ink hover:shadow-md"
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden bg-canvas">
                    {p.preview ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a picture kept with the project (a data URL)
                      <img src={p.preview} alt="" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                    ) : def?.image ? (
                      <Image src={def.image} alt="" fill sizes="(min-width: 1024px) 260px, 50vw" className="object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]" />
                    ) : def ? (
                      <GarmentGlyph garment={def} className="size-full p-12 text-muted" />
                    ) : thumb ? (
                      <svg viewBox={`-4 -4 ${thumb.width + 8} ${thumb.height + 8}`} className="size-full p-8" preserveAspectRatio="xMidYMid meet" aria-hidden>
                        {thumb.pieces.map((piece) => (
                          <polygon key={piece.id} points={piece.points} fill={color} fillOpacity={0.35} stroke="var(--color-ink)" strokeWidth={Math.max(thumb.width, thumb.height) / 90} strokeLinejoin="round" />
                        ))}
                      </svg>
                    ) : null}
                    <span className="absolute bottom-3 left-3 size-6 rounded-full border-2 border-white shadow-sm" style={{ background: color }} aria-hidden />
                    {p.id === current && <span className="absolute bottom-3.5 left-11 rounded-full bg-ink px-2 py-0.5 text-[10px] font-medium text-white">{t.worn}</span>}
                  </div>
                  <div className="flex flex-col gap-1 px-4 py-3.5">
                    <span className="line-clamp-2 font-serif text-2xl leading-[1.05]">{p.name}</span>
                    <span className="truncate text-xs text-muted">
                      {def?.name ?? p.pattern.name ?? t.drawn}
                      {textile ? ` · ${textileName(textile)}` : ""}
                    </span>
                    <span className="text-[11px] text-muted">{t.updated(date(p.updatedAt))}</span>
                  </div>
                </button>
                {/* Renamed in place, over its name (an input cannot sit in the card's button). */}
                {renaming?.id === p.id && (
                  <div className="absolute inset-x-0 bottom-0 rounded-b-3xl bg-white px-4 py-3.5">
                    <input
                      autoFocus
                      value={renaming.name}
                      maxLength={80}
                      aria-label={t.rename}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => setRenaming({ id: p.id, name: e.target.value })}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitRename();
                        if (e.key === "Escape") {
                          e.stopPropagation();
                          setRenaming(null);
                        }
                      }}
                      className="w-full rounded-lg border border-ink bg-white px-2 py-1 font-serif text-2xl leading-[1.05] outline-none"
                    />
                  </div>
                )}
                {/* On hover (or keyboard focus): rename it, or delete it, after asking. */}
                {renaming?.id !== p.id && (
                  <div className={`absolute right-3 top-3 flex gap-1 transition-opacity group-hover/card:opacity-100 group-focus-within/card:opacity-100 ${sharing?.id === p.id ? "opacity-100" : "opacity-0"}`}>
                    {sharing?.id === p.id && sharing.state !== "busy" && (
                      <span role="status" className={`self-center rounded-full bg-white/95 px-2.5 py-1 text-xs font-medium shadow-sm ${sharing.state === "failed" ? "text-[#b2442f]" : ""}`}>
                        {sharing.state === "done" ? t.shared : t.shareFailed}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void share(p)}
                      disabled={sharing?.id === p.id && sharing.state === "busy"}
                      title={t.shareTitle}
                      aria-label={t.share}
                      className={ICON}
                    >
                      <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M10 12.5V3M6.5 6.5 10 3l3.5 3.5M5 10H4v7h12v-7h-1" />
                      </svg>
                    </button>
                    <button type="button" onClick={() => setRenaming({ id: p.id, name: p.name })} title={t.rename} aria-label={t.rename} className={ICON}>
                      <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M13.5 3.5 16.5 6.5 7 16H4v-3z M11.5 5.5l3 3" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.confirm(t.confirm(p.name)) && onRemove(p.id)}
                      title={t.remove}
                      aria-label={t.remove}
                      className={`${ICON} text-[#b2442f] hover:!bg-[#b2442f]`}
                    >
                      <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M3.5 5.5h13M8 5.5V3.5h4v2M5.5 5.5l.8 11h7.4l.8-11M8.5 8.5v5.5M11.5 8.5v5.5" />
                      </svg>
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
