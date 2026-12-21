"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { accountDocument, flushDocument, saveDocument, useAccount } from "@/lib/account/client";
import { setLibraryOpen, useLibraryOpen } from "@/lib/account/library";
import { messages } from "@/lib/i18n";
import { useLanguage } from "./hooks/useT";
import type { AssistantState } from "@/lib/assistant/tools";
import { AGE_STOPS, ageStop, FEMALE, MALE, MORPHOLOGY_SLIDERS, pregnancyMonths, type Morphology } from "@/lib/avatar/morphology";
import { followStature, PREGNANCY_MONTHS } from "@/lib/avatar/growth";
import { gradeOf } from "@/lib/pattern/grade";
import { GIRTH_LOCAL_CHANGE, type Girth, type GirthTargets } from "@/lib/avatar/fit";
import { CADENCE, RUN_CADENCE, type Posture } from "@/lib/avatar/motion";
import type { P2 } from "@/lib/pattern/curves";
import type { Finish } from "@/lib/pattern/finish";
import { addSeam } from "@/lib/pattern/free";
import { constrain, withDelta } from "@/lib/pattern/edit";
import type { ExportOptions } from "@/lib/pattern/export";
import { FABRIC_WIDTH } from "@/lib/pattern/marker";
import { DEFAULT_ALLOWANCES } from "@/lib/pattern/markings";
import { CUT_LABELS, GARMENTS, isFilled, isWorn } from "@/lib/pattern/garments";
import type { DxfImport } from "@/lib/pattern/import/dxf";
import type { PatternEdits } from "@/lib/pattern/types";
import { CUSTOM_TEXTILE, customTextile, drapeOf, TEXTILE_FIELDS, TEXTILES, withLook, type Textile } from "@/lib/textiles/catalog";
import { FILLINGS, fillingOf } from "@/lib/textiles/fillings";
import type { TextileColors } from "@/lib/textiles/generate";
import type { FitMode } from "@/lib/viewer/fitMap";
import type { Ease } from "@/lib/garment/ease";
import type { ViewPreset } from "@/lib/viewer/GarmentViewer";
import type { SeamProposal } from "@/lib/viewer/PatternOverlay";
import type { TapeMode, TapeReading } from "@/lib/viewer/TapeMeasure";
import { AssistantPanel } from "./AssistantPanel";
import { FitLegend } from "./FitLegend";
import Image from "next/image";
import { GarmentCard, GarmentGlyph } from "./GarmentCard";
import { Swatch } from "./Swatch";
import { GarmentPicker } from "./GarmentPicker";
import { DEFAULT_FABRIC, type FabricChoice } from "./MarkerSection";
import { useAssistant, type AssistantHandlers } from "./hooks/useAssistant";
import { FREE, keptWithPattern, useGarment } from "./hooks/useGarment";
import { useLocalSpans } from "./hooks/useLocalSpans";
import { useMorphology } from "./hooks/useMorphology";
import { useViewer } from "./hooks/useViewer";
import { MorphologyPanel } from "./MorphologyPanel";
import { PatternEditor } from "./PatternEditor";
import { PatternPanel, type PatternStep } from "./PatternPanel";
import { RangeField } from "./RangeField";
import { TapePanel } from "./TapePanel";
import { EmbroideryPanel, type EmbroideryShown } from "./EmbroideryPanel";
import { SignInButton } from "./AccountButton";
import { DEFAULT_OPTIONS } from "@/lib/embroidery/digitize";
import { edgeColorer } from "./seamColors";
import { openPattern } from "@/lib/pattern/shaping";
import { embroideryImageUrl, requestEmbroidery } from "./hooks/useMyEmbroideries";
import { findProject, readCutting, useMyProjects, type MyProject, type ProjectEmbroidery, type ProjectParts } from "./hooks/useMyProjects";
import { currentMorphology, setCurrentMorphology, useMyMorphologies } from "./hooks/useMyMorphologies";
import { useMyTextiles } from "./hooks/useMyTextiles";
import { LibraryModal } from "./LibraryModal";
import { ProjectsHome } from "./ProjectsHome";
import { SettingsPanel } from "./SettingsPanel";
import { StuffingPanel } from "./StuffingPanel";
import { TextilePanel } from "./TextilePanel";
import { textileName, TextilePicker } from "./TextilePicker";
import { readableName, WorkshopSheet } from "./WorkshopSheet";
import { SuppliesCard } from "./Supplies";

type Tab = "morpho" | "patron" | "tissu" | "garniture" | "broderie";
/** The tab where each part of a project is changed, which shows its orange dot while it differs from what was saved. */
const PART_TAB: Record<"pattern" | "fabric" | "filling" | "body" | "embroidery", Tab> = { pattern: "patron", fabric: "tissu", filling: "garniture", body: "morpho", embroidery: "broderie" };
type Part = keyof typeof PART_TAB;
/** A textile as saved, told by what can be changed of it: its name, look, mechanics and colours. */
const fabricKey = (x: Textile & { look?: string; structure?: string; composition?: string }, c: TextileColors) =>
  JSON.stringify([x.name, x.look, x.weight, x.bending, x.thickness, x.friction, x.stretch.warp, x.stretch.weft, x.structure, x.composition, c.primary, c.secondary ?? null]);
/**
 * A body as saved, told by what the user sets: its morphology and the girths pinned — without the local
 * changes the pinned girths are fitted with (useMorphology), which follow from them.
 */
const bodyKey = (m: Morphology, targets: GirthTargets) => {
  const fitted = new Set((Object.keys(targets) as Girth[]).filter((k) => targets[k] !== undefined).map((k) => GIRTH_LOCAL_CHANGE[k]));
  const { local, ...rest } = m;
  const own = Object.keys(local)
    .filter((k) => !fitted.has(k) && local[k] !== 0)
    .sort()
    .map((k) => [k, local[k]]);
  return JSON.stringify([Object.entries(rest).sort(([a], [b]) => (a < b ? -1 : 1)), own, Object.entries(targets).filter(([, v]) => v !== undefined).sort()]);
};
/** JSON with the keys of every object in order: as the account gives a document back (Postgres jsonb orders them), so that what was saved compares equal. */
const stable = (v: unknown): string =>
  JSON.stringify(v, (_, x: unknown) =>
    x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x,
  );
/** The project being worked on, in this browser (a cookie): the workshop opens on it next time. */
const PROJECT_COOKIE = "couture_project";
const cookieProject = () => document.cookie.split("; ").find((c) => c.startsWith(`${PROJECT_COOKIE}=`))?.slice(PROJECT_COOKIE.length + 1) || null;
const keepCookieProject = (id: string | null) => {
  document.cookie = id ? `${PROJECT_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; samesite=lax` : `${PROJECT_COOKIE}=; path=/; max-age=0; samesite=lax`;
};
/**
 * The project being worked on, in the page's address too (/workshop?project=<id>): its one link — the owner's to work
 * on it, and the one they share, which opens it for anyone else to read (app/api/share/[id]).
 */
const PROJECT_PARAM = "project";
const urlProject = () => new URLSearchParams(window.location.search).get(PROJECT_PARAM);
/** The tab open, in the address too (/workshop?tab=fabric): a link opens on it. Its names in the address, by tab. */
const TAB_PARAM = "tab";
const TAB_NAMES: Record<Tab, string> = { patron: "pattern", tissu: "fabric", morpho: "body", garniture: "filling", broderie: "embroidery" };
const tabOfName = (name: string | null): Tab | null => {
  const n = name?.toLowerCase();
  return (Object.keys(TAB_NAMES) as Tab[]).find((k) => TAB_NAMES[k] === n) ?? null;
};
const keepUrlProject = (id: string | null) => {
  const url = new URL(window.location.href);
  if ((url.searchParams.get(PROJECT_PARAM) ?? null) === id) return;
  if (id) url.searchParams.set(PROJECT_PARAM, id);
  else url.searchParams.delete(PROJECT_PARAM);
  window.history.replaceState(null, "", url);
};

/** A project's parts as they are compared, one key each (the names a drawing is shown under left out). */
/** A pattern as it is compared: its drawing or its garment and settings (the names it is shown under left out). */
const patternKey = (p: ProjectParts["pattern"]) => {
  const { name: _n, note: _o, shelf: _s, ...pattern } = p;
  void [_n, _o, _s];
  return stable(pattern);
};
const partKeys = (p: ProjectParts): Record<Part, string> => {
  const e = p.embroidery;
  return {
    // The cutting (allowances, finishes, fold, miniature, the fabric laid one way) is the pattern tab's too.
    pattern: stable([patternKey(p.pattern), p.laize, readCutting(p.cutting)]),
    fabric: p.fabric.custom ? JSON.stringify([p.fabric.id, fabricKey(p.fabric.custom, p.fabric.colors)]) : JSON.stringify([p.fabric.id, p.fabric.colors.primary, p.fabric.colors.secondary ?? null]),
    filling: p.filling,
    body: bodyKey(p.body.morph, p.body.targets),
    // Settings added since it was saved count as their defaults: an embroidery saved before them is not told changed.
    embroidery: e ? stable([e.id, { ...DEFAULT_OPTIONS, ...e.settings }, e.chosen, e.placement, e.onGarment]) : "",
  };
};

/** The panel's tabs. `body`: about the mannequin — shown while the garment chosen is worn (lib/pattern/garments.ts isWorn) —, or (false) only for a thing that is not. */
const TABS: { id: Tab; body?: boolean }[] = [
  { id: "patron" },
  { id: "tissu" },
  { id: "morpho", body: true },
  // In the morphology's place for a thing that is not worn: what it is filled with (StuffingPanel.tsx).
  { id: "garniture", body: false },
  { id: "broderie" },
];
const TABS_WORN = TABS.filter((t) => t.body !== false);
/** The tabs of a thing that is not worn. */
const TABS_UNWORN = TABS.filter((t) => t.body !== true);
/** The tabs of a thing that is neither worn nor filled (a wipe). */
const TABS_FLAT = TABS.filter((t) => t.body === undefined);

const PRESETS = { Homme: MALE, Femme: FEMALE };

/** The mannequin's poses, as the select on the 3D view offers them: standing still, walking on the spot (or running, by the cadence), or a held posture. */
type Pose = Posture | "walking";
const POSES: Pose[] = ["standing", "walking", "sitting", "squatting"];

const DISPLAY_MODES: { id: FitMode | null; key: "fabric" | "tension" | "stretch" | "snug" }[] = [
  { id: null, key: "fabric" },
  { id: "snug", key: "snug" },
  { id: "tension", key: "tension" },
  { id: "stretch", key: "stretch" },
];

/** How often the ease shown with the snugness map is taken again (ms). */
const EASE_REFRESH = 2000;
/** No seam (that twists). */
const NO_SEAMS: ReadonlySet<string> = new Set();
const NO_PROPOSALS: readonly SeamProposal[] = [];

/** No store to listen to: a value read once from the browser. */
const noSubscribe = () => () => {};

const T = messages({
  fr: {
    tabs: { patron: "Patron", tissu: "Tissu", morpho: "Morphologie", garniture: "Rembourrage", broderie: "Broderie" } as Record<Tab, string>,
    poses: { standing: "Debout", walking: "Marche", sitting: "Assise", squatting: "Accroupie" } as Record<Pose, string>,
    run: "Course",
    gait: { course: "course", trot: "trot", marche: "marche" },
    displays: {
      fabric: { label: "Tissu", title: "Rendu du tissu" },
      tension: { label: "Tension", title: "Carte de tension (N/m) : où le vêtement serre" },
      stretch: { label: "Étirement", title: "Carte d'étirement (%) du tissu" },
      snug: { label: "Serrage", title: "Carte de serrage : l'étirement comparé à ce que ce tissu donne (à l'aise, près du corps, trop serré)" },
    },
    pick: "Choisir un vêtement ou un objet",
    save: "Enregistrer",
    importProject: "Importer dans mes projets",
    embroideryImage: "Image importée",
    unsaved: "Modifications non enregistrées",
    saveName: "Nom du projet",
    patternName: "Nom du patron",
    patternNote: "Le patron modifié s'ajoute à Mes patrons.",
    bodyName: "Nom de la morphologie",
    bodyNote: "La morphologie s'ajoute à Mes morphologies.",
    newBody: "Ma morphologie",
    saveTitleNew: "Enregistrer",
    signInToSave: "Créez un compte pour enregistrer",
    signInToSaveNote: "C'est gratuit. Vous retrouverez ce projet tel quel une fois connecté, prêt à être enregistré, et vos projets resteront sur votre compte d'une visite à l'autre.",
    saveTitle: "Enregistrer le projet",
    projects: "Mes projets",
    revert: "Annuler",
    revertTitle: "Revenir à ce qui est enregistré",
    woman: "Femme",
    man: "Homme",
    noEmbroidery: "Aucune",
    workshop: "Atelier",
    settings: "Réglages",
    preview: "Aperçu 3D",
    cut: (cut: string) => `Coupe ${cut}`,
    cadence: "Cadence",
    perMinute: "pas/min",
    slowWalk: "Marche lente",
    display: "Affichage",
    displayLabel: "Affichage du vêtement",
    pose: "Pose",
    poseLabel: "Pose du mannequin",
    resewTitle: "Recommencer la couture : le vêtement est posé à nouveau sur le mannequin, cousu et drapé",
    resew: "Recoudre",
    tape: "Mesurer",
    tapeTitle: "Mètre ruban : le tour du vêtement et l'aisance à une hauteur, ou la longueur entre deux points",
    assistant: "Assistant",
    loading: "Chargement du mannequin…",
    noWebgl: "Impossible d'initialiser le rendu 3D sur ce navigateur.",
    credits: "Corps : modèle Anny (NAVER LABS Europe, Apache 2.0) issu de MakeHuman (CC0).",
  },
  en: {
    tabs: { patron: "Pattern", tissu: "Fabric", morpho: "Body", garniture: "Filling", broderie: "Embroidery" },
    poses: { standing: "Standing", walking: "Walking", sitting: "Sitting", squatting: "Squatting" },
    run: "Running",
    gait: { course: "running", trot: "jogging", marche: "walking" },
    displays: {
      fabric: { label: "Fabric", title: "Fabric rendering" },
      tension: { label: "Tension", title: "Tension map (N/m): where the garment is tight" },
      stretch: { label: "Stretch", title: "Stretch map (%) of the fabric" },
      snug: { label: "Snugness", title: "Snugness map: the stretch against what this fabric gives (comfortable, close-fitting, too tight)" },
    },
    pick: "Choose a garment or an object",
    save: "Save",
    importProject: "Import to my projects",
    embroideryImage: "Imported image",
    unsaved: "Unsaved changes",
    saveName: "Project name",
    patternName: "Pattern name",
    patternNote: "The changed pattern is added to My patterns.",
    bodyName: "Body name",
    bodyNote: "The body is added to My bodies.",
    newBody: "My body",
    saveTitleNew: "Save",
    signInToSave: "Create an account to save",
    signInToSaveNote: "It is free. Once signed in, you will find this project as it is, ready to be saved, and your projects will stay on your account from one visit to the next.",
    saveTitle: "Save the project",
    projects: "My projects",
    revert: "Cancel",
    revertTitle: "Back to what is saved",
    woman: "Woman",
    man: "Man",
    noEmbroidery: "None",
    workshop: "Workshop",
    settings: "Settings",
    preview: "3D preview",
    cut: (cut: string) => `${cut}'s cut`,
    cadence: "Cadence",
    perMinute: "steps/min",
    slowWalk: "Slow walk",
    display: "Display",
    displayLabel: "Garment display",
    pose: "Pose",
    poseLabel: "Mannequin's pose",
    resewTitle: "Sew again: the garment is put back on the mannequin, sewn and draped",
    resew: "Re-sew",
    tape: "Measure",
    tapeTitle: "Tape measure: the garment's girth and the ease at a height, or the length between two points",
    assistant: "Assistant",
    loading: "Loading the mannequin…",
    noWebgl: "3D rendering could not be started in this browser.",
    credits: "Body: Anny model (NAVER LABS Europe, Apache 2.0) based on MakeHuman (CC0).",
  },
  es: {
    tabs: { patron: "Patrón", tissu: "Tela", morpho: "Morfología", garniture: "Relleno", broderie: "Bordado" },
    poses: { standing: "De pie", walking: "Caminando", sitting: "Sentada", squatting: "En cuclillas" },
    run: "Corriendo",
    gait: { course: "carrera", trot: "trote", marche: "paso" },
    displays: {
      fabric: { label: "Tela", title: "Aspecto de la tela" },
      tension: { label: "Tensión", title: "Mapa de tensión (N/m): dónde aprieta la prenda" },
      stretch: { label: "Estiramiento", title: "Mapa de estiramiento (%) de la tela" },
      snug: { label: "Ajuste", title: "Mapa de ajuste: el estiramiento frente a lo que da esta tela (holgado, ceñido, demasiado ajustado)" },
    },
    pick: "Elegir una prenda o un objeto",
    save: "Guardar",
    importProject: "Importar a mis proyectos",
    embroideryImage: "Imagen importada",
    unsaved: "Cambios sin guardar",
    saveName: "Nombre del proyecto",
    patternName: "Nombre del patrón",
    patternNote: "El patrón modificado se añade a Mis patrones.",
    bodyName: "Nombre de la morfología",
    bodyNote: "La morfología se añade a Mis morfologías.",
    newBody: "Mi morfología",
    saveTitleNew: "Guardar",
    signInToSave: "Crea una cuenta para guardar",
    signInToSaveNote: "Es gratis. Una vez conectado, encontrarás este proyecto tal cual, listo para guardarlo, y tus proyectos se quedarán en tu cuenta de una visita a otra.",
    saveTitle: "Guardar el proyecto",
    projects: "Mis proyectos",
    revert: "Cancelar",
    revertTitle: "Volver a lo guardado",
    woman: "Mujer",
    man: "Hombre",
    noEmbroidery: "Ninguno",
    workshop: "Taller",
    settings: "Ajustes",
    preview: "Vista 3D",
    cut: (cut: string) => `Corte ${cut}`,
    cadence: "Cadencia",
    perMinute: "pasos/min",
    slowWalk: "Paso lento",
    display: "Vista",
    displayLabel: "Visualización de la prenda",
    pose: "Pose",
    poseLabel: "Pose del maniquí",
    resewTitle: "Volver a coser: la prenda se coloca de nuevo en el maniquí, se cose y se drapea",
    resew: "Volver a coser",
    tape: "Medir",
    tapeTitle: "Cinta métrica: el contorno de la prenda y la holgura a una altura, o la longitud entre dos puntos",
    assistant: "Asistente",
    loading: "Cargando el maniquí…",
    noWebgl: "No se pudo iniciar la vista 3D en este navegador.",
    credits: "Cuerpo: modelo Anny (NAVER LABS Europe, Apache 2.0) basado en MakeHuman (CC0).",
  },
  de: {
    tabs: { patron: "Schnittmuster", tissu: "Stoff", morpho: "Figur", garniture: "Füllung", broderie: "Stickerei" },
    poses: { standing: "Stehend", walking: "Gehend", sitting: "Sitzend", squatting: "Hocken" },
    run: "Laufend",
    gait: { course: "Laufen", trot: "Joggen", marche: "Gehen" },
    displays: {
      fabric: { label: "Stoff", title: "Stoffdarstellung" },
      tension: { label: "Spannung", title: "Spannungskarte (N/m): wo das Kleidungsstück eng ist" },
      stretch: { label: "Dehnung", title: "Dehnungskarte (%) des Stoffs" },
      snug: { label: "Enge", title: "Engekarte: die Dehnung im Vergleich zu dem, was dieser Stoff hergibt (bequem, körpernah, zu eng)" },
    },
    pick: "Kleidungsstück oder Objekt wählen",
    save: "Speichern",
    importProject: "In meine Projekte importieren",
    embroideryImage: "Importiertes Bild",
    unsaved: "Ungespeicherte Änderungen",
    saveName: "Projektname",
    patternName: "Name des Schnittmusters",
    patternNote: "Das geänderte Schnittmuster wird zu Meine Schnittmuster hinzugefügt.",
    bodyName: "Name der Figur",
    bodyNote: "Die Figur wird zu Meine Figuren hinzugefügt.",
    newBody: "Meine Figur",
    saveTitleNew: "Speichern",
    signInToSave: "Konto erstellen zum Speichern",
    signInToSaveNote: "Es ist kostenlos. Nach der Anmeldung finden Sie dieses Projekt unverändert vor, bereit zum Speichern, und Ihre Projekte bleiben von einem Besuch zum nächsten in Ihrem Konto.",
    saveTitle: "Projekt speichern",
    projects: "Meine Projekte",
    revert: "Abbrechen",
    revertTitle: "Zurück zum gespeicherten Stand",
    woman: "Damen",
    man: "Herren",
    noEmbroidery: "Keine",
    workshop: "Atelier",
    settings: "Einstellungen",
    preview: "3D-Vorschau",
    cut: (cut: string) => `${cut}schnitt`,
    cadence: "Kadenz",
    perMinute: "Schritte/min",
    slowWalk: "Langsames Gehen",
    display: "Ansicht",
    displayLabel: "Darstellung des Kleidungsstücks",
    pose: "Pose",
    poseLabel: "Pose der Puppe",
    resewTitle: "Neu nähen: Das Kleidungsstück wird der Puppe wieder angezogen, genäht und drapiert",
    resew: "Neu nähen",
    tape: "Messen",
    tapeTitle: "Maßband: Umfang und Bewegungszugabe auf einer Höhe oder die Länge zwischen zwei Punkten",
    assistant: "Assistent",
    loading: "Puppe wird geladen…",
    noWebgl: "3D-Darstellung konnte in diesem Browser nicht gestartet werden.",
    credits: "Körper: Modell Anny (NAVER LABS Europe, Apache 2.0) auf Basis von MakeHuman (CC0).",
  },
});

const defaultColors = (t: Textile): TextileColors => ({ primary: t.defaultColor, secondary: t.secondary?.default });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number, digits = 1) => Math.round(v * 10 ** digits) / 10 ** digits;
/**
 * How long the assistant waits after changing the body before it reads the measurements back
 * (ms): the body is rebuilt on the next frame, pinned girths are fitted, then it is measured
 * (hooks/useMorphology.ts).
 */
const BODY_SETTLE = 1100;
const settle = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The workshop as it was left — mannequin, textile, fabric width, garment and its settings — kept on
 * the signed-in person's account (lib/account/client.ts; for someone not signed in, nothing is
 * kept) and found again when the page is opened: what the assistant's conversation, kept the
 * same way (hooks/useAssistant.ts), talks about. A saved
 * pattern of the library being worn is taken up again (hooks/useLibrary.ts). Not kept: the
 * pose, and a drawing that is not of the library (the garment last worn from the catalogue is).
 */
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** A morphology read back from storage, or null when it is not one. */
function readMorphology(v: unknown): Morphology | null {
  if (!v || typeof v !== "object") return null;
  const m = v as Record<string, unknown>;
  const keys = ["gender", "ageYears", "statureCm", "weight", "muscle", "proportions", "cupsize", "firmness"] as const;
  if (!keys.every((k) => isNumber(m[k])) || !m.local || typeof m.local !== "object") return null;
  const local = Object.fromEntries(Object.entries(m.local as Record<string, unknown>).filter((e): e is [string, number] => isNumber(e[1])));
  return { ...(Object.fromEntries(keys.map((k) => [k, m[k]])) as Omit<Morphology, "local">), ...(isNumber(m.pregnancy) && m.pregnancy > 0 && { pregnancy: m.pregnancy }), local };
}

/**
 * One of the things the side panel shows in turn — the workshop's tabs, the garment or the
 * textile picker, the 2D editor: only one at a time, and at once (no transition: asked on
 * 2026-11-23, after a slide and a fade were tried). The others stay mounted, out of the page.
 */
function SideLayer({ shown, base, children }: { shown: boolean; base?: boolean; children: React.ReactNode }) {
  return (
    <div inert={!shown} className={shown ? (base ? "flex h-full flex-col" : "absolute inset-0 bg-panel") : "hidden"}>
      {children}
    </div>
  );
}

/** Where a project made signed out waits, in this tab, while its person signs in to save it. */
const PENDING_PROJECT = "couture_pending_project";
/** That project, taken out (once): none, or unreadable, when there is none. */
function takePending(): { name: string; parts: ProjectParts } | null {
  try {
    const text = sessionStorage.getItem(PENDING_PROJECT);
    sessionStorage.removeItem(PENDING_PROJECT);
    const p = text ? (JSON.parse(text) as { name?: unknown; parts?: ProjectParts }) : null;
    return p?.parts?.pattern && p.parts.fabric && p.parts.body ? { name: typeof p.name === "string" ? p.name : "", parts: p.parts } : null;
  } catch {
    return null;
  }
}

/** The WCAG contrast ratio of two relative luminances. */
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** The relative luminance of a CSS colour as computed (any form: rgb(), oklch()…, read back through a canvas). */
const luminances = new Map<string, number>();
let swatch: CanvasRenderingContext2D | null = null;
function luminanceOf(color: string): number {
  const known = luminances.get(color);
  if (known !== undefined) return known;
  swatch ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  if (!swatch) return 0;
  swatch.clearRect(0, 0, 1, 1);
  swatch.fillStyle = "#fff";
  swatch.fillRect(0, 0, 1, 1);
  swatch.fillStyle = color;
  swatch.fillRect(0, 0, 1, 1);
  const [r, g, b] = swatch.getImageData(0, 0, 1, 1).data;
  const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const l = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  luminances.set(color, l);
  return l;
}

export default function Studio({ account }: { account?: React.ReactNode }) {
  // First: the language every component below, and the code they call, writes in.
  const language = useLanguage();
  const t = T[language];
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  const viewportRef = useRef<HTMLDivElement>(null);
  const { viewerRef, status, simProgress, simBackend } = useViewer(viewportRef);
  const ready = status === "ready";

  const [chosenTab, setTab] = useState<Tab>(TABS[0].id);
  const [patternStep, setPatternStep] = useState<PatternStep>("coupe");
  const [reduce, setReduce] = useState(1);
  const [autoRotate, setAutoRotate] = useState(false);
  const [walking, setWalking] = useState(false);
  const [cadence, setCadence] = useState(CADENCE.default);
  const [posture, setPosture] = useState<Posture>("standing");
  const [fitMode, setFitMode] = useState<FitMode | null>(null);
  // The garment's ease (lib/garment/ease.ts), shown with the snugness map once the garment has come to rest.
  const [ease, setEase] = useState<Ease[] | null>(null);
  // The tape measure on the garment (lib/viewer/TapeMeasure.ts): what it measures (null: put away), and what it reads.
  const [tape, setTape] = useState<TapeMode | null>(null);
  const [tapeReading, setTapeReading] = useState<TapeReading | null>(null);
  const [cutting, setCutting] = useState<ExportOptions>({ allowances: DEFAULT_ALLOWANCES, fold: true });
  // The fabric the length to buy is worked out for (pattern tab).
  const [fabric, setFabric] = useState<FabricChoice>(DEFAULT_FABRIC);
  // The 2D pattern editor takes the place of the side panel, made half the screen wide, while the
  // pattern is edited (asked from the pattern tab, or when a pattern of one's own is started).
  const [editorOpen, setEditorOpen] = useState(false);
  // The names asked before saving (null: not asking): of a new project, of the pattern edited and of the
  // body changed — each kept as a new one of Ma bibliothèque. That it is done is told by the button folding back.
  type Names = { project?: string; pattern?: string; body?: string };
  const [asking, setAsking] = useState<Names | null>(null);
  // The project to save once what was asked was saved to the library (the pattern worn then as the one saved): its name.
  const projectToSave = useRef<string | null>(null);
  // A project not saved yet is told changed from the workshop as it was found, or as it was when it was started.
  const [base, setBase] = useState<{ keys: Record<Part, string>; parts: ProjectParts } | null>(null);
  // The embroidery as a project keeps it (EmbroideryPanel).
  const [embroideryState, setEmbroideryState] = useState<ProjectEmbroidery | null>(null);
  // The embroidery of the shared project shown, as shared: kept with the project while its person signs in to save it.
  const sharedEmbroidery = useRef<ProjectEmbroidery | null>(null);
  // Someone else's project open by its link: read here, and imported into their own projects (a copy) to keep it.
  const [visiting, setVisiting] = useState(false);
  // The garment's sheet beside the mannequin, letter by letter: a letter turns light once most of what lies under it is
  // dark (a dark garment passing behind), dark again once most is light — read from the view a few times a second,
  // with a margin between the two so that it does not flicker, and fading from one colour to the other. The letters
  // are painted through the CSS highlight API (a highlight for each step of the fade, and each colour the letters
  // have of their own): the text React renders is left as it is.
  const sheetRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
    let stop = false;
    const STEP = 2; // page pixels between two samples
    const FADE = 280; // ms from one colour to the other
    const STEPS = 8; // steps of the fade
    type Letter = { range: Range; ink: string; light: boolean; t: number };
    let letters = new Map<string, Letter>();
    const nodeIds = new WeakMap<Text, number>();
    let nextNode = 0;
    // A highlight's colour, for an ink and a step of the fade: the ink mixed with white.
    const styles = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, styles];
    const inks = new Map<string, number>();
    const nameOf = (ink: string, step: number) => {
      let k = inks.get(ink);
      if (k === undefined) {
        k = inks.size;
        inks.set(ink, k);
        for (let s = 1; s <= STEPS; s++)
          styles.insertRule(`::highlight(sheet-${k}-${s}) { color: color-mix(in srgb, ${ink}, rgb(255 255 255 / 0.94) ${Math.round((100 * s) / STEPS)}%); }`);
      }
      return `sheet-${k}-${step}`;
    };
    const used = new Set<string>();
    const paint = () => {
      const groups = new Map<string, Range[]>();
      for (const l of letters.values()) {
        const step = Math.round(l.t * STEPS);
        if (!step) continue;
        const name = nameOf(l.ink, step);
        const list = groups.get(name);
        if (list) list.push(l.range);
        else groups.set(name, [l.range]);
      }
      for (const name of used) if (!groups.has(name)) CSS.highlights.delete(name);
      used.clear();
      for (const [name, ranges] of groups) {
        CSS.highlights.set(name, new Highlight(...merged(ranges)));
        used.add(name);
      }
    };
    // Letters side by side in the same colour painted as one stretch: a glyph that reaches past its own box (the
    // bar of a "T" under the next letter, in a tight serif) is then never clipped at a boundary between two.
    const merged = (ranges: Range[]): Range[] => {
      const byNode = new Map<Node, Range[]>();
      for (const r of ranges) {
        const list = byNode.get(r.startContainer);
        if (list) list.push(r);
        else byNode.set(r.startContainer, [r]);
      }
      const out: Range[] = [];
      for (const [node, list] of byNode) {
        list.sort((a, b) => a.startOffset - b.startOffset);
        const text = node.textContent ?? "";
        let run = list[0].cloneRange();
        for (const r of list.slice(1)) {
          if (/^\s*$/.test(text.slice(run.endOffset, r.startOffset))) run.setEnd(node, Math.max(run.endOffset, r.endOffset));
          else {
            out.push(run);
            run = r.cloneRange();
          }
        }
        out.push(run);
      }
      return out;
    };
    // The fade: each letter's step moved towards its colour, frame by frame, while any is on its way.
    let frame = 0, last = 0;
    const animate = (now: number) => {
      if (stop) return;
      const dt = last ? now - last : 16;
      last = now;
      let moving = false;
      for (const l of letters.values()) {
        const goal = l.light ? 1 : 0;
        if (l.t === goal) continue;
        l.t = goal > l.t ? Math.min(goal, l.t + dt / FADE) : Math.max(goal, l.t - dt / FADE);
        moving = true;
      }
      paint();
      frame = moving && !stop ? requestAnimationFrame(animate) : 0;
      if (!frame) last = 0;
    };
    const tick = () => {
      if (stop) return;
      const sheet = sheetRef.current, viewer = viewerRef.current;
      if (sheet && viewer && sheet.offsetParent && sheet.getAttribute("aria-hidden") !== "true")
        viewer.brightness((at) => {
          if (stop) return;
          const seen = new Map<string, Letter>();
          const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
            let id = nodeIds.get(node);
            if (id === undefined) nodeIds.set(node, (id = nextNode++));
            // The letter's own colour (a title near black, a label grey): white is chosen where it reads better than that.
            const ink = getComputedStyle(node.parentElement ?? sheet).color;
            const inkL = luminanceOf(ink);
            for (const m of node.data.matchAll(/\S/gu)) {
              const key = `${id}:${m.index}`;
              const range = document.createRange();
              range.setStart(node, m.index);
              range.setEnd(node, m.index + m[0].length);
              const r = range.getBoundingClientRect();
              // What lies under the letter, on the whole: its mean luminance.
              let sum = 0, n = 0;
              for (let y = r.top + STEP / 2; y < r.bottom; y += STEP)
                for (let x = r.left + STEP / 2; x < r.right; x += STEP) {
                  const l = at(x, y);
                  if (l < 0) continue;
                  n++;
                  sum += l;
                }
              const before = letters.get(key);
              const letter: Letter = { range, ink, light: before?.light ?? false, t: before?.t ?? 0 };
              // White once its contrast with that (WCAG ratio) clearly beats the letter's own colour's, and back once it
              // clearly does not: never a white letter on a light ground, and no flicker between the two.
              if (n) {
                const under = sum / n, white = contrast(1, under), own = contrast(inkL, under);
                if (white > own * 1.15) letter.light = true;
                else if (own > white * 1.15) letter.light = false;
              }
              seen.set(key, letter);
            }
          }
          letters = seen;
          if (!frame) frame = requestAnimationFrame(animate);
        }, sheet.getBoundingClientRect());
      timer = setTimeout(tick, 250);
    };
    let timer = setTimeout(tick, 250);
    return () => {
      stop = true;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      for (const name of used) CSS.highlights.delete(name);
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((x) => x !== styles);
    };
  }, [viewerRef]);
  // The embroidery on the garment (EmbroideryPanel), for the summary beside the 3D view.
  const [embroidered, setEmbroidered] = useState<EmbroideryShown | null>(null);
  // Being sent to the account: the button shows it turning, then folds back.
  const [sending, setSending] = useState(false);
  const closeEditor = useCallback(() => setEditorOpen(false), []);
  // The free edges' finishes, chosen in the 2D editor too (they are the cutting's: allowances.finishes).
  const onFinishes = useCallback((finishes: Finish[]) => setCutting((x) => ({ ...x, allowances: { ...x.allowances, finishes } })), []);
  const selectTab = (id: Tab) => setTab(id);
  // The pose is chosen on the 3D view itself, whatever the tab: a held posture stops the walk, and walking stands the mannequin up.
  const pose: Pose = walking ? "walking" : posture;
  const choosePose = (next: Pose) => {
    setWalking(next === "walking");
    setPosture(next === "walking" ? "standing" : next);
  };
  const gait = cadence >= RUN_CADENCE.to ? "course" : cadence > RUN_CADENCE.from ? "trot" : "marche";

  // Fabric
  const [textileId, setTextileId] = useState(TEXTILES[0].id);
  // The user's own textile (lib/textiles/catalog.ts customTextile), offered after the library's.
  const [custom, setCustom] = useState(customTextile);
  const [colorsById, setColorsById] = useState<Record<string, TextileColors>>(() =>
    Object.fromEntries([...TEXTILES, customTextile()].map((t) => [t.id, defaultColors(t)])),
  );
  const textiles = useMemo(() => [...TEXTILES, custom], [custom]);
  const textile = textileId === CUSTOM_TEXTILE ? custom : TEXTILES.find((t) => t.id === textileId)!;
  // A second colour for the looks that take one, whatever the textile's colours were chosen for.
  const stored = colorsById[textileId];
  const colors = useMemo(() => ({ primary: stored.primary, secondary: textile.secondary ? (stored.secondary ?? textile.secondary.default) : undefined }), [stored, textile.secondary]);

  const body = useMorphology(viewerRef, ready);
  const [showLocal, setShowLocal] = useState(false);
  // What a thing that is not worn is filled with (lib/textiles/fillings.ts).
  const [fillingId, setFillingId] = useState(FILLINGS[0].id);
  const filling = fillingOf(fillingId);
  const garment = useGarment(viewerRef, ready, body.measurements, textile, filling, cutting.allowances.finishes);
  // The projects of the account, the fabrics kept (hooks/useMyProjects.ts, useMyTextiles.ts), and whether anything is kept at all.
  const myProjects = useMyProjects();
  const myTextiles = useMyTextiles();
  const myMorphologies = useMyMorphologies();
  const { saving: signedIn } = useAccount();
  // The garment chosen says what the interface shows: what is about the body — the morphology
  // tab, the pose — is there for a garment that is worn, and leaves for a thing sewn for itself.
  const worn = isWorn(garment.garment);
  const tabs = worn ? TABS_WORN : isFilled(garment.garment) ? TABS_UNWORN : TABS_FLAT;
  // The tab chosen, or the first one when the garment has none such.
  const tab = tabs.some((t) => t.id === chosenTab) ? chosenTab : tabs[0].id;
  // The tab the address asks for, once; then the address follows the tab open.
  const tabFromUrl = useRef(false);
  useEffect(() => {
    if (!tabFromUrl.current) {
      const asked = tabOfName(new URLSearchParams(window.location.search).get(TAB_PARAM));
      const timer = setTimeout(() => {
        tabFromUrl.current = true;
        // A tab this garment has (no body for a cushion): opened; the address then tells the tab shown either way.
        if (asked && asked !== tab && tabs.some((x) => x.id === asked)) setTab(asked);
        else {
          const url = new URL(window.location.href);
          url.searchParams.set(TAB_PARAM, TAB_NAMES[tab]);
          window.history.replaceState(null, "", url);
        }
      });
      return () => clearTimeout(timer);
    }
    const url = new URL(window.location.href);
    if (url.searchParams.get(TAB_PARAM) === TAB_NAMES[tab]) return;
    url.searchParams.set(TAB_PARAM, TAB_NAMES[tab]);
    window.history.replaceState(null, "", url);
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps -- `tabs` is read once, with the address
  const local = useLocalSpans(viewerRef, ready, body.morph, tab === "morpho" && showLocal);

  useEffect(() => {
    if (ready) viewerRef.current?.setFabric(textile, colors);
  }, [ready, textile, colors, viewerRef]);

  useEffect(() => {
    if (ready) viewerRef.current?.setAutoRotate(autoRotate);
  }, [ready, autoRotate, viewerRef]);

  // On a child the catalogue's garment is graded (lib/pattern/grade.ts): the embroidery's place follows it.
  const patternScale = worn && !garment.free && garment.measures ? gradeOf(garment.measures) : 1;
  useEffect(() => {
    if (ready) viewerRef.current?.setPatternScale(patternScale);
  }, [ready, patternScale, viewerRef]);

  useEffect(() => {
    if (ready) viewerRef.current?.setFitMap(fitMode);
  }, [ready, fitMode, viewerRef]);
  // The free edges' finishes, drawn on the garment (lib/viewer/FinishDecal.ts).
  const { finishes, hem } = cutting.allowances;
  useEffect(() => {
    if (ready) viewerRef.current?.setFinishes(finishes ?? [], hem);
  }, [ready, finishes, hem, viewerRef]);
  // Taken again every couple of seconds while it is shown: the body may start or stop walking, change posture, the cloth be pulled.
  useEffect(() => {
    if (fitMode !== "snug" || simProgress < 1) return;
    let live = true;
    const take = () => viewerRef.current?.ease().then((e) => live && setEase(e)).catch(() => {});
    take();
    const timer = setInterval(take, EASE_REFRESH);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [fitMode, simProgress, viewerRef]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;
    viewer.onTape = setTapeReading;
    viewer.setTape(tape);
    if (!tape) return;
    const away = (e: KeyboardEvent) => e.key === "Escape" && setTape(null);
    window.addEventListener("keydown", away);
    return () => window.removeEventListener("keydown", away);
  }, [ready, tape, viewerRef]);

  useEffect(() => {
    if (ready) viewerRef.current?.setWalking(worn && walking);
  }, [ready, worn, walking, viewerRef]);

  useEffect(() => {
    if (ready) viewerRef.current?.setCadence(cadence);
  }, [ready, cadence, viewerRef]);

  useEffect(() => {
    if (ready) viewerRef.current?.setPosture(worn ? posture : "standing");
  }, [ready, worn, posture, viewerRef]);

  // 2D editor open: the pattern is drawn on the garment too (its edges in the seams' colours,
  // its points), and a point can be dragged on either side — `live` holds the drag under way.
  const [live, setLive] = useState<PatternEdits | null>(null);
  const [focus3d, setFocus3d] = useState<string | null>(null);
  // The edge of the pattern pointed at on the garment in 3D: shown on the 2D pattern too.
  const [edge3d, setEdge3d] = useState<string | null>(null);
  // The piece pointed at on the garment in 3D, likewise.
  const [piece3d, setPiece3d] = useState<string | null>(null);
  // The edges clicked on the garment while the editor's "Couture" tool is on: they go to the editor.
  const seamPickRef = useRef<((key: string | null, reverse: boolean | null, add: boolean, range: [number, number] | null) => void) | null>(null);
  // A stretch of an edge being chosen on the garment with the "Couture" tool.
  const [seamStretch, setSeamStretch] = useState<{ key: string; range: [number, number]; x: number; y: number } | null>(null);
  // The seams that twist on the garment just put on (their ids).
  const [twisted, setTwisted] = useState<ReadonlySet<string>>(NO_SEAMS);
  // The seams proposed for the edges of the garment just put on that no seam joins.
  const [proposals, setProposals] = useState<readonly SeamProposal[]>(NO_PROPOSALS);
  // Where the pointer is on the garment while the "Couture" tool's second edge is pointed at there.
  const [seamAim, setSeamAim] = useState<{ x: number; y: number } | null>(null);
  const overlay = editorOpen && !!garment.measures;
  // The editor is shown (it needs the body's measures): in the side panel, in place of the tabs.
  const editing = overlay;
  // The window making room for the 2D editor (the panel widening, the 3D view and its title
  // moving aside): a frame after the editor is put in, not with it. Putting it in takes the page a
  // moment (a few hundred ms): the slide started with it was over when the page drew again, and
  // the 3D view jumped. Back at once when it closes.
  const [roomy, setRoomy] = useState(false);
  if (roomy && !editing) setRoomy(false);
  // The 3D view as wide as it is beside the editor (half the window more) from the moment the
  // editor is put in until it has slid back: the picture is not drawn again at another size while
  // it slides (the canvas, reconfigured, showed blank for a frame or more: a flash).
  const [wide, setWide] = useState(false);
  if (editing && !wide) setWide(true);
  useEffect(() => {
    if (!editing) return;
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setRoomy(true))));
    return () => cancelAnimationFrame(frame);
  }, [editing]);
  const { pattern: drafted, edits } = garment;
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;
    // Coloured as it is sewn: opened at its darts and pleats, whose legs are seams of their own (lib/pattern/shaping.ts).
    viewer.setPatternOverlay(overlay && drafted ? edgeColorer(openPattern(drafted)) : null);
  }, [ready, overlay, drafted, viewerRef]);
  // The points as the editor draws them (the drag under way included).
  const shown = useMemo(
    () => (overlay && garment.measures ? garment.garment.draft(garment.measures, garment.params, live ?? edits) : null),
    [overlay, garment.garment, garment.measures, garment.params, live, edits],
  );
  useEffect(() => {
    if (ready && shown) viewerRef.current?.setPatternHandles(shown.handles);
  }, [ready, shown, viewerRef]);
  /** A point dragged on the garment: `move` is its displacement on the pattern since it was taken (cm). */
  /** Two free edges of a drawing brought near each other on the garment and let go (the magnet): sewn. */
  const onSeamMagnet = useEffectEvent((seam: SeamProposal) => {
    if (garment.free) garment.setFree(addSeam(garment.free, seam.a, seam.b, seam.reverse));
  });
  const onPatternEdit = useEffectEvent((key: string, move: P2, done: boolean) => {
    const start = edits[key] ?? [0, 0];
    const next = constrain([start[0] + move[0], start[1] + move[1]], drafted?.handles.find((h) => h.key === key)?.axis ?? "free");
    if (!done) return setLive(withDelta(edits, key, next));
    setLive(null);
    if (next[0] !== start[0] || next[1] !== start[1]) garment.commit(withDelta(edits, key, next));
  });
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;
    viewer.onPatternEdit = (key, move, done) => onPatternEdit(key, move, done);
    viewer.onPatternFocus = setFocus3d;
    viewer.onPatternEdge = setEdge3d;
    viewer.onPatternPiece = setPiece3d;
    viewer.onSeamPick = (key, reverse, add, range) => seamPickRef.current?.(key, reverse, add, range);
    viewer.onSeamStretch = setSeamStretch;
    viewer.onSeamsTwisted = setTwisted;
    viewer.onSeamProposals = setProposals;
    viewer.onSeamMagnet = (seam) => onSeamMagnet(seam);
    viewer.onSeamAim = setSeamAim;
    return () => {
      viewer.onPatternEdit = viewer.onPatternFocus = viewer.onPatternEdge = viewer.onPatternPiece = undefined;
      viewer.onSeamPick = viewer.onSeamsTwisted = viewer.onSeamAim = viewer.onSeamStretch = viewer.onSeamProposals = viewer.onSeamMagnet = undefined;
    };
  }, [ready, viewerRef]);
  const focusOnGarment = useCallback((key: string | null) => viewerRef.current?.setPatternFocus(key), [viewerRef]);
  const highlightOnGarment = useCallback((edges: ReadonlySet<string>) => viewerRef.current?.setPatternHighlight(edges), [viewerRef]);
  const tintOnGarment = useCallback((pieces: ReadonlySet<string>) => viewerRef.current?.setPatternPieces(pieces), [viewerRef]);
  // The editor's "Couture" tool on the garment too.
  const seamToolOnGarment = useCallback((tool: { from: string | null; more?: readonly string[] } | null) => viewerRef.current?.setSeamTool(tool), [viewerRef]);
  const seamPlan = useCallback((a: string, bs: string[]) => viewerRef.current?.seamPlan(a, bs) ?? null, [viewerRef]);
  const orientSeam = useCallback((a: string, b: string, ra?: [number, number] | null, rb?: [number, number] | null) => viewerRef.current?.orientSeam(a, b, ra, rb) ?? null, [viewerRef]);
  // Forgotten as soon as the drawing changes: its seams are numbered anew, the next garment tells its own.
  const [twistedOf, setTwistedOf] = useState(garment.free);
  if (twistedOf !== garment.free) {
    setTwistedOf(garment.free);
    setTwisted(NO_SEAMS);
    setProposals(NO_PROPOSALS);
  }
  // Shown (in red, a button to flip them) for a drawn pattern, whose seams can be flipped.
  const shownTwisted = garment.free ? twisted : NO_SEAMS;
  useEffect(() => {
    if (ready) viewerRef.current?.setTwistedSeams(shownTwisted);
  }, [ready, shownTwisted, viewerRef]);
  // The seams proposed for a drawn pattern's free edges (in grey on the garment), not while it is assembled step by step (it lacks seams then).
  const shownProposals = garment.free && garment.montage.step === null ? proposals : NO_PROPOSALS;
  useEffect(() => {
    if (ready) viewerRef.current?.setSeamProposals(shownProposals);
  }, [ready, shownProposals, viewerRef]);


  // The camera's preset views have no buttons (the view is turned by hand): the assistant still aims it.
  const goTo = (v: ViewPreset) => viewerRef.current?.goTo(v);

  // The page of the projects (ProjectsHome): where one arrives, and comes back to from the island.
  // Closed until the account was read: then open, unless the workshop opens on the project of the last visit.
  const [home, setHome] = useState(false);
  // ---- Memory (the account's "workshop"): written a moment after a change, read back once the
  // account has been read (after the page's first render).
  const remembered = useRef(false);
  const lastCatalogue = useRef(garment.kind);
  const { morph, targets, setMorph, setTargets } = body;
  const { kind: garmentKind, allParams, savedId, pocketsByGarment } = garment;
  const projectWorn = myProjects.current;
  useEffect(() => {
    if (garmentKind !== FREE) lastCatalogue.current = garmentKind;
    if (!remembered.current) return;
    const timer = setTimeout(() => {
      // A garment's cut settings and pockets are its pattern's, saved by hand: only those of things not worn are kept here.
      const own = <V,>(all: Record<string, V>) => Object.fromEntries(Object.entries(all).filter(([id]) => !keptWithPattern(id)));
      saveDocument("workshop", { morph, targets, textileId, filling: fillingId, custom, colorsById, garment: lastCatalogue.current, params: own(allParams), saved: savedId, laize: fabric.width, pockets: own(pocketsByGarment), body: currentMorphology(), project: projectWorn });
    }, 400);
    return () => clearTimeout(timer);
  }, [morph, targets, textileId, fillingId, custom, colorsById, garmentKind, allParams, savedId, fabric.width, pocketsByGarment, projectWorn]);
  /** A project put on: each of its parts, as it was saved. */
  /** A project's parts put on, each as it was saved (or found). */
  const applyParts = (p: ProjectParts) => {
    garment.loadPattern(p.pattern);
    const f = p.fabric;
    if (f.id === CUSTOM_TEXTILE && f.custom) setCustom(f.custom);
    if (f.id === CUSTOM_TEXTILE || TEXTILES.some((x) => x.id === f.id)) {
      setTextileId(f.id);
      if (f.colors?.primary) setColorsById((prev) => ({ ...prev, [f.id]: f.colors }));
    }
    if (FILLINGS.some((x) => x.id === p.filling)) setFillingId(p.filling);
    const c = readCutting(p.cutting);
    setCutting((x) => ({ ...x, allowances: { ...x.allowances, seam: c.seam, hem: c.hem, finishes: c.finishes }, fold: c.fold }));
    setReduce(c.reduce);
    setFabric((x) => ({ ...x, oneWay: c.oneWay, ...(isNumber(p.laize) && p.laize > 0 && { width: clamp(Math.round(p.laize), FABRIC_WIDTH.min, FABRIC_WIDTH.max) }) }));
    const m = readMorphology(p.body.morph);
    if (m) {
      setMorph(m);
      setTargets(p.body.targets ?? {});
    }
    requestEmbroidery(p.embroidery);
  };
  const openProject = (p: MyProject) => {
    applyParts(p);
    setSharedName(null);
    sharedEmbroidery.current = null;
    setVisiting(false);
    myProjects.setCurrent(p.id);
  };
  /** The workshop as the account kept it, taken up again. */
  const recallWorkshop = (kept: Record<string, unknown>) => {
    const m = readMorphology(kept.morph);
    if (m) setMorph(m);
    if (kept.targets && typeof kept.targets === "object") {
      const t = kept.targets as Record<string, unknown>;
      setTargets(Object.fromEntries((["bust", "waist", "hips"] as const).filter((k) => isNumber(t[k])).map((k) => [k, t[k]])) as GirthTargets);
    }
    const look = kept.custom as (Textile & { look: string }) | undefined;
    if (look && isNumber(look.weight) && isNumber(look.bending) && isNumber(look.thickness) && isNumber(look.friction) && isNumber(look.stretch?.warp) && isNumber(look.stretch?.weft) && typeof look.name === "string")
      setCustom({ ...withLook(customTextile(), String(look.look)), name: look.name.slice(0, 60), structure: String(look.structure ?? ""), composition: String(look.composition ?? ""), weight: look.weight, bending: look.bending, drape: drapeOf(look.bending), thickness: look.thickness, friction: look.friction, stretch: { warp: look.stretch.warp, weft: look.stretch.weft }, ...(typeof (look as { savedId?: unknown }).savedId === "string" && { savedId: (look as unknown as { savedId: string }).savedId }) });
    if (kept.colorsById && typeof kept.colorsById === "object") {
      const hex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
      const told = kept.colorsById as Record<string, { primary?: unknown; secondary?: unknown }>;
      setColorsById((prev) =>
        Object.fromEntries(Object.entries(prev).map(([id, c]) => [id, { primary: hex(told[id]?.primary) ? told[id].primary : c.primary, secondary: hex(told[id]?.secondary) ? told[id].secondary : c.secondary }])),
      );
    }
    if (kept.textileId === CUSTOM_TEXTILE || TEXTILES.some((t) => t.id === kept.textileId)) setTextileId(kept.textileId as string);
    if (FILLINGS.some((f) => f.id === kept.filling)) setFillingId(kept.filling as string);
    const laize = kept.laize;
    if (isNumber(laize)) setFabric((f) => ({ ...f, width: clamp(Math.round(laize), FABRIC_WIDTH.min, FABRIC_WIDTH.max) }));
    garment.restore(kept.garment, kept.params, kept.saved, kept.pockets);
    // The saved morphology it was dressed in, still in the library: updating it again changes that one.
    if (typeof kept.body === "string") setCurrentMorphology(kept.body);
  };
  // The name of a project shared with them, offered when they save their copy.
  const [sharedName, setSharedName] = useState<string | null>(null);
  // Not signed in, Save asks to make an account first: saving a project needs one. The project goes along,
  // in this tab only (sessionStorage), and is opened again once signed in, its name asked (below).
  const [signInToSave, setSignInToSave] = useState(false);
  // A project brought back from signing in, to open, then to save.
  const [pendingToOpen, setPendingToOpen] = useState<{ name: string; parts: ProjectParts } | null>(null);
  const saveSoon = useRef(false);
  // The link of a project shared with them, to open once the workshop was taken up (below).
  const [sharedToOpen, setSharedToOpen] = useState<string | null>(null);
  /** A project shared with them, opened as a new project of their own: every part put on, nothing of it saved yet. */
  const openShared = async (id: string, before: { keys: Record<Part, string>; parts: ProjectParts }) => {
    const r = await fetch(`/api/share/${encodeURIComponent(id)}`);
    const p = (await r.json().catch(() => null)) as (ProjectParts & { name?: string }) | null;
    if (!r.ok || !p?.pattern || !p.fabric || !p.body) throw new Error("gone");
    setBase((b) => b ?? before);
    myProjects.setCurrent(null);
    applyParts({ ...p, embroidery: p.embroidery ? { ...p.embroidery, imageUrl: `/api/share/${encodeURIComponent(id)}/embroidery` } : null });
    setSharedName(typeof p.name === "string" ? p.name : null);
    sharedEmbroidery.current = p.embroidery ? { ...p.embroidery, imageUrl: `/api/share/${encodeURIComponent(id)}/embroidery` } : null;
    setVisiting(true);
  };
  /** A project of theirs shared: a copy of it kept as it is now; answers its link. */
  // Sharing a project opens its link to anyone (to read), once the account has it: then the link is copied.
  const shareProject = async (p: MyProject): Promise<string> => {
    myProjects.share(p.id);
    if (!(await flushDocument("projects"))) throw new Error("share");
    return `${window.location.origin}/workshop?${PROJECT_PARAM}=${p.id}`;
  };
  const recall = useEffectEvent(() => {
    remembered.current = true;
    try {
      const kept = accountDocument("workshop") as Record<string, unknown> | null | undefined;
      if (kept && typeof kept === "object") recallWorkshop(kept);
    } catch {
      // Unreadable: the workshop as it starts.
    }
    // Back from signing in to save: the project they had made, opened again and offered to save.
    // Taken out either way: one left by a sign-in given up is not opened on a later one.
    const left = takePending();
    const pending = signedIn ? left : null;
    if (pending) {
      setHome(false);
      setPendingToOpen(pending);
      return;
    }
    // A project's link (/workshop?project=<id>): one of theirs, opened to work on; someone else's, opened to read —
    // the owner's stays as it is, saving makes a copy of their own.
    const linked = urlProject();
    if (linked) {
      const own = findProject(linked);
      setHome(false);
      if (own) openProject(own);
      else setSharedToOpen(linked);
      return;
    }
    // The project in the page's address (one of theirs), else the one this browser's cookie tells, still there: the
    // workshop opens on it, as it was saved. None: the projects' modal, to take one up or start one.
    const worn = findProject(cookieProject() ?? "");
    if (worn) openProject(worn);
    setHome(!worn);
  });
  // The project being worked on, kept in a cookie and in the address (once the account was read): the next visit,
  // or the link, opens on it.
  useEffect(() => {
    if (!remembered.current) return;
    keepCookieProject(projectWorn);
    keepUrlProject(projectWorn);
  }, [projectWorn]);
  const { status: accountStatus } = useAccount();
  useEffect(() => {
    if (accountStatus === "loading" || remembered.current) return;
    const timer = setTimeout(recall);
    return () => clearTimeout(timer);
  }, [accountStatus]);

  // ---- The assistant (lib/assistant/tools.ts): what its tools do here, and what it is told of the workshop.
  // Closed until asked for (its button, bottom right of the view); then a floating card on the right, or over everything on a phone.
  const [assistantOpen, setAssistantOpen] = useState(false);
  // The garment picker opens as a menu from the garment's pill; the textile picker takes the place of the panel and the settings open as a menu under their button; what the last DXF import read is told in the pattern tab afterwards.
  const [picker, setPicker] = useState<"garment" | "textile" | "settings" | null>(null);
  const picking = picker === "garment";

  // ---- Saving the pattern, by hand only (the button by the garment's pill, ⌘S / Ctrl+S): a pattern
  // of the library is brought up to date; anything else becomes a new one, its name asked first.
  const shortcut = useSyncExternalStore(
    noSubscribe,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+"),
    () => "⌘",
  );
  // ---- The project (hooks/useMyProjects.ts): the pattern, the fabric, the filling, the body and the embroidery
  // worn, under a name. Its parts as they are now, compared with the project saved — or, for one not
  // saved yet, with how they were found — say what changed (an orange dot on the tab); the island's
  // button saves it all, a new one named first.
  const parts: ProjectParts = {
    pattern: garment.patternState(),
    fabric: { id: textileId, ...(textileId === CUSTOM_TEXTILE && { custom }), colors },
    filling: fillingId,
    laize: fabric.width,
    cutting: { seam: cutting.allowances.seam, hem: cutting.allowances.hem, finishes: [...(cutting.allowances.finishes ?? [])], fold: cutting.fold, reduce, oneWay: fabric.oneWay },
    body: { morph: body.morph, targets: body.targets },
    embroidery: embroideryState,
  };
  const keys = partKeys(parts);
  const currentProject = myProjects.current ? myProjects.projects.find((p) => p.id === myProjects.current) : undefined;
  const savedKeys = currentProject ? partKeys(currentProject) : (base?.keys ?? null);
  const changedParts = (Object.keys(PART_TAB) as Part[]).filter((k) => savedKeys && keys[k] !== savedKeys[k] && (k !== "filling" || isFilled(garment.garment)));
  const changedTabs = new Set(changedParts.map((k) => PART_TAB[k]));
  const dirty = changedParts.length > 0;
  // A project shared with them: told changed from the workshop as it was, so that the copy is offered to save at once.
  const takeShared = useEffectEvent((id: string) => {
    openShared(id, { keys, parts }).catch(() => setHome(true));
  });
  useEffect(() => {
    if (!sharedToOpen) return;
    const timer = setTimeout(() => takeShared(sharedToOpen));
    return () => clearTimeout(timer);
  }, [sharedToOpen]);
  // The project brought back from signing in: put on as a new one, then its names asked once it shows as changed.
  const takePendingProject = useEffectEvent((p: { name: string; parts: ProjectParts }) => {
    setBase((b) => b ?? { keys, parts });
    myProjects.setCurrent(null);
    applyParts(p.parts);
    setSharedName(p.name || null);
    sharedEmbroidery.current = null;
    setVisiting(false);
    saveSoon.current = true;
    // Nothing to save after all (the same as the workshop kept): not asked later, at the next change.
    setTimeout(() => (saveSoon.current = false), 5000);
  });
  useEffect(() => {
    if (!pendingToOpen) return;
    const timer = setTimeout(() => takePendingProject(pendingToOpen));
    return () => clearTimeout(timer);
  }, [pendingToOpen]);
  // The workshop as it was found, once the account was read and what it held taken up (a moment later).
  const takeBase = useEffectEvent(() => setBase((b) => b ?? { keys, parts }));
  // Not before the embroidery left on the garment is back (its image is fetched): it would be told a change.
  const [embroideryRestored, setEmbroideryRestored] = useState(false);
  useEffect(() => {
    if (accountStatus === "loading" || !embroideryRestored) return;
    const timer = setTimeout(takeBase, 1500);
    return () => clearTimeout(timer);
  }, [accountStatus, embroideryRestored]);
  /** A new project, from the workshop as it is: nothing of it saved yet. */
  const newProject = () => {
    myProjects.setCurrent(null);
    keepUrlProject(null);
    setSharedName(null);
    sharedEmbroidery.current = null;
    setVisiting(false);
    setBase({ keys, parts });
  };
  // What saving keeps in Ma bibliothèque besides the project: the pattern when it was edited, the body when it changed
  // and no saved one is the same — each a new one, named first, at the top of its list.
  const savedParts = currentProject ?? base?.parts;
  // A garment of the catalogue only chosen, not changed, is not a pattern of one's own.
  const patternEdited = signedIn && !!savedParts && garment.dirty && patternKey(parts.pattern) !== patternKey(savedParts.pattern);
  const bodyNew = signedIn && changedParts.includes("body") && !myMorphologies.morphologies.some((m) => bodyKey(m.morph, m.targets) === keys.body);
  const saveNow = (names: Names) => {
    // One of Mes tissus changed: that one is changed too; a new textile of one's own joins Mes tissus.
    // The embroidery's image is in Mes broderies already.
    const ownSaved = custom.savedId ? myTextiles.textiles.find((x) => x.id === custom.savedId) : undefined;
    if (signedIn && textileId === CUSTOM_TEXTILE && (!ownSaved || fabricKey(ownSaved.textile, ownSaved.colors) !== fabricKey({ ...custom, name: ownSaved.textile.name }, colors))) {
      const id = myTextiles.save(custom, colors, ownSaved?.id);
      setCustom({ ...custom, savedId: id });
      void flushDocument("textiles");
    }
    // Only what was asked a name for (what changed since is the next save's).
    if (names.body !== undefined) {
      myMorphologies.save(names.body || t.newBody, parts.body.morph, parts.body.targets);
      void flushDocument("morphologies");
    }
    if (names.pattern !== undefined) {
      // Its picture: the garment as the 3D view shows it now, small.
      garment.save(names.pattern, true, viewerRef.current?.snapshot(120, 160) ?? undefined);
      void flushDocument("library");
    }
    setAsking(null);
    setSending(true);
    // The project next, once the pattern worn is the one saved.
    projectToSave.current = names.project ?? "";
  };
  const saveProject = useEffectEvent((name: string) => {
    // Its card's picture: the 3D view as it is when saved.
    myProjects.save(parts, name, currentProject?.id, viewerRef.current?.snapshot());
    // Someone else's project, imported: theirs from now on (the address turns to its own link).
    setVisiting(false);
    // Shown long enough to be seen, and until the account has the project.
    void Promise.all([flushDocument("projects"), new Promise((done) => setTimeout(done, 700))]).finally(() => setSending(false));
  });
  // After the render that follows saving (setSending, and the pattern worn as the one saved).
  useEffect(() => {
    const name = projectToSave.current;
    if (name === null) return;
    projectToSave.current = null;
    saveProject(name);
  });
  /** Not saved after all: every part back as it was saved — or, for a project not saved yet, as it was found. */
  const revert = () => {
    if (!dirty || sending) return;
    const target = currentProject ?? base?.parts;
    if (target) applyParts(target);
  };
  // Signing in to save: the project taken along (below the island, its button).
  const keepForSignIn = () => {
    try {
      const name = sharedName ?? parts.pattern.name ?? garment.garment.name;
      // The shared project's embroidery goes along while it is still shown (signed out, it has no id of the account).
      sessionStorage.setItem(PENDING_PROJECT, JSON.stringify({ name, parts: { ...parts, embroidery: parts.embroidery ?? (embroidered ? sharedEmbroidery.current : null) } }));
    } catch {
      // Too large, or storage refused: signing in still works, the project is not taken along.
    }
  };
  // What is new is named first — a new project, the pattern edited, the body changed —; else it is saved at once.
  const askSave = () => {
    if (!dirty || sending) return;
    if (!signedIn) return setSignInToSave(true);
    const morphName = myMorphologies.morphologies.find((m) => m.id === myMorphologies.current)?.name;
    const names: Names = {
      ...(!currentProject && { project: sharedName ?? parts.pattern.name ?? garment.garment.name }),
      ...(patternEdited && { pattern: garment.saveName }),
      ...(bodyNew && { body: morphName ? `${morphName} 2` : t.newBody }),
    };
    if (!Object.keys(names).length) return saveNow({});
    setAsking(names);
  };
  // Brought back from signing in: its names asked at once, as Save would.
  const askSaveNow = useEffectEvent(() => askSave());
  useEffect(() => {
    if (!saveSoon.current || !dirty || sending) return;
    const timer = setTimeout(() => {
      saveSoon.current = false;
      askSaveNow();
    }, 600);
    return () => clearTimeout(timer);
  }, [dirty, sending]);
  // The sign-in prompt closes with Escape, wherever the focus is.
  useEffect(() => {
    if (!signInToSave) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setSignInToSave(false);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [signInToSave]);
  const onSaveKey = useEffectEvent((e: KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey) || e.shiftKey) return;
    const key = e.key.toLowerCase();
    if (key === "s") {
      e.preventDefault();
      askSave();
    }
    // Undone: back to what was saved — not while the 2D editor (its own steps) or a field has the keys.
    const typing = e.target instanceof HTMLElement && (e.target.closest("input, textarea, select, [contenteditable]") !== null);
    if (key === "z" && !editing && !typing && dirty) {
      e.preventDefault();
      revert();
    }
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onSaveKey(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);
  // Leaving the page with changes not saved: the browser asks first.
  const unsavedChanges = dirty;
  useEffect(() => {
    if (!unsavedChanges) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsavedChanges]);
  const setPicking = (on: boolean) => setPicker(on ? "garment" : null);
  const closeHome = useCallback(() => setHome(false), []);
  const closePicker = useCallback(() => setPicker(null), []);
  const [imported, setImported] = useState<DxfImport | null>(null);
  // What a tool reads back once the body has settled: the measurements of then, not of the render it was called in.
  const latest = useRef({ measurements: body.measurements, saturated: body.saturated, targets: body.targets, textileId });
  useEffect(() => {
    latest.current = { measurements: body.measurements, saturated: body.saturated, targets: body.targets, textileId };
  });
  const measured = () => {
    const m = latest.current.measurements;
    return m ? { stature: round(m.stature), bust: round(m.bust), waist: round(m.waist), hips: round(m.hips) } : null;
  };
  const handlers: AssistantHandlers = {
    setMorphology: async (i) => {
      const set: Partial<Morphology> = {};
      if (i.gender) set.gender = i.gender === "femme" ? 1 : 0;
      for (const key of ["statureCm", "ageYears", "weight", "muscle", "cupsize", "firmness"] as const) {
        const v = i[key], s = MORPHOLOGY_SLIDERS.find((x) => x.key === key)!;
        // A child's age stops at the slider's stops (months for a baby).
        if (v !== undefined) set[key] = key === "ageYears" ? AGE_STOPS[ageStop(clamp(v, s.min, s.max))] : clamp(key === "statureCm" ? Math.round(v) : v, s.min, s.max);
      }
      if (i.pregnancyMonths !== undefined) set.pregnancy = clamp(Math.round(i.pregnancyMonths * 2) / 2, 0, PREGNANCY_MONTHS);
      body.setMorph((m) => {
        const next = { ...m, ...set };
        // A child's stature follows its age and sex, unless one is given (growth.ts).
        if (set.statureCm === undefined && (set.ageYears !== undefined || set.gender !== undefined)) next.statureCm = followStature(m, next);
        return next;
      });
      await settle(BODY_SETTLE);
      return { set, measuredCm: measured() };
    },
    setGirths: async (i) => {
      const targets = { ...latest.current.targets };
      for (const key of ["bust", "waist", "hips"] as const) {
        const v = i[key];
        if (v === null) delete targets[key];
        else if (v !== undefined) targets[key] = clamp(v, 40, 200);
      }
      body.setTargets(targets);
      await settle(BODY_SETTLE);
      return { pinnedCm: targets, measuredCm: measured(), outOfReach: latest.current.saturated };
    },
    setBodyDetails: async (i) => {
      const local = Object.fromEntries(i.changes.map((c) => [c.key, clamp(c.value, -1, 1)]));
      body.setMorph((m) => ({ ...m, local: { ...m.local, ...local } }));
      await settle(BODY_SETTLE);
      return { set: local, measuredCm: measured() };
    },
    setPose: (i) => {
      if (i.cadence !== undefined) setCadence(clamp(Math.round(i.cadence), CADENCE.min, CADENCE.max));
      // As the pose panel does: a held posture stops the walk, and walking stands the mannequin up.
      const held = i.posture && i.posture !== "standing";
      if (i.posture) setPosture(i.posture);
      if (held) setWalking(false);
      else if (i.walking !== undefined) {
        setWalking(i.walking);
        if (i.walking) setPosture("standing");
      }
      return { ...i, ...(held && i.walking ? { walking: false, note: "une posture tenue arrête la marche" } : {}) };
    },
    setTextile: (i) => {
      const id = i.id ?? latest.current.textileId;
      const chosen = id === CUSTOM_TEXTILE ? custom : TEXTILES.find((t) => t.id === id)!;
      if (i.id) setTextileId(id);
      if (i.color || i.secondaryColor)
        setColorsById((prev) => ({ ...prev, [id]: { ...prev[id], ...(i.color && { primary: i.color }), ...(i.secondaryColor && chosen.secondary && { secondary: i.secondaryColor }) } }));
      return { textile: chosen.name, ...(i.secondaryColor && !chosen.secondary && { note: "ce tissu n'a qu'une couleur" }) };
    },
    setCustomTextile: (i) => {
      const F = TEXTILE_FIELDS;
      let next = i.look ? withLook(custom, i.look) : custom;
      const bending = i.bending === undefined ? next.bending : clamp(i.bending * 1e-6, F.bending.min, F.bending.max);
      next = {
        ...next,
        ...(i.name?.trim() && { name: i.name.trim() }),
        ...(i.weight !== undefined && { weight: clamp(i.weight, F.weight.min, F.weight.max) }),
        ...(i.thickness !== undefined && { thickness: clamp(i.thickness, F.thickness.min, F.thickness.max) }),
        ...(i.friction !== undefined && { friction: clamp(i.friction, F.friction.min, F.friction.max) }),
        bending,
        drape: drapeOf(bending),
        stretch: {
          warp: i.warp === undefined ? next.stretch.warp : clamp(i.warp, F.warp.min, F.warp.max),
          weft: i.weft === undefined ? next.stretch.weft : clamp(i.weft, F.weft.min, F.weft.max),
        },
      };
      setCustom(next);
      setTextileId(CUSTOM_TEXTILE);
      return { name: next.name, weight: next.weight, thickness: next.thickness, bendingMicroNm: round(next.bending * 1e6, 2), drape: next.drape, stretch: next.stretch, friction: next.friction };
    },
    setGarment: (i) => ({ ...garment.wear(i.id, i.params ?? []), note: "le vêtement est recousu puis drapé en quelques secondes" }),
    drawGarment: async (i) => {
      // A model of the same kind exists (the assistant's choice, lib/assistant/tools.ts): it is adjusted, not drawn again.
      const from = i.startFrom && garment.isModel(i.startFrom) ? i.startFrom : null;
      const drawn = from ? await garment.reshape(i.description, from, i.shelf) : await garment.describeFree(i.description, i.shelf);
      const startedFrom = from ? (garment.saved.find((p) => p.id === from)?.name ?? GARMENTS.find((g) => g.id === from)?.name) : undefined;
      return {
        name: drawn.name,
        note: drawn.note,
        pieces: drawn.free.pieces.length,
        seams: drawn.free.seams.length,
        stillWrong: drawn.issues,
        savedTo: "nothing yet: the user's own patterns, on their account, once they save it",
        shelf: i.shelf,
        ...(startedFrom && { startedFrom }),
      };
    },
    wearSaved: async (i) => ({
      ...garment.wearSaved(i.id),
      note: "une copie de ce patron est portée : la retoucher l'enregistre comme variante",
    }),
    removePieces: (i) => ({ ...garment.removePieces(i.pieces), note: "le vêtement est maintenant un patron dessiné ; « Annuler » de l'éditeur 2D revient en arrière s'il l'était déjà" }),
    reshapeGarment: async (i) => {
      const drawn = await garment.reshape(i.change);
      const same = drawn.unchanged?.length === drawn.free.pieces.length;
      return { note: drawn.note, pieces: drawn.free.pieces.map((p) => p.name), seams: drawn.free.seams.length, stillWrong: drawn.issues, ...(same && { warning: "le patron est revenu inchangé" }) };
    },
    addClasp: (i) => garment.addClasp(i.a, i.b),
    addBelt: (i) => garment.addBelt(i.piece, i.edge, i.stretch),
    addPocket: (i) => garment.addPocket(i.piece, i.x, i.y, i.width, i.height),
    removeAccessories: (i) => garment.removeAccessories(i),
    setView: (i) => {
      if (i.view) goTo(i.view);
      if (i.display) setFitMode(i.display === "tissu" ? null : i.display);
      if (i.autoRotate !== undefined) setAutoRotate(i.autoRotate);
      return i;
    },
  };
  const assistantState = (): AssistantState => {
    const m = body.morph;
    return {
      language,
      morphology: {
        gender: m.gender >= 0.5 ? "femme" : "homme",
        statureCm: m.statureCm,
        ageYears: m.ageYears,
        weight: round(m.weight, 2),
        muscle: round(m.muscle, 2),
        cupsize: round(m.cupsize, 2),
        firmness: round(m.firmness, 2),
        ...(pregnancyMonths(m) > 0 && { pregnancyMonths: pregnancyMonths(m) }),
        details: Object.fromEntries(Object.entries(m.local).filter(([, v]) => v !== 0).map(([k, v]) => [k, round(v, 2)])),
      },
      measures: measured(),
      pinnedGirths: body.targets,
      pose: { posture, walking, cadence },
      textile: {
        id: textile.id,
        name: textile.name,
        weight: textile.weight,
        thickness: textile.thickness,
        bending: round(textile.bending * 1e6, 2),
        warp: textile.stretch.warp,
        weft: textile.stretch.weft,
        friction: textile.friction,
        color: colors.primary,
        ...(colors.secondary && { secondaryColor: colors.secondary }),
      },
      garment: {
        id: garment.garment.id,
        name: garment.garment.name,
        params: garment.params,
        pieces: (garment.pattern?.pieces ?? []).map((p) => ({
          id: p.id,
          name: p.name,
          edges: p.edges.map((e) => {
            const from = e.pts[0], to = e.pts[e.pts.length - 1];
            return { id: e.id, sewn: e.allowance === "seam", from: [Math.round(from[0]), Math.round(from[1])], to: [Math.round(to[0]), Math.round(to[1])] };
          }),
        })),
        clasps: garment.clasps.map((c) => ({ a: `${c.a.piece}/${c.a.edge} t=${round(c.a.t, 2)}`, b: `${c.b.piece}/${c.b.edge} t=${round(c.b.t, 2)}`, ...(c.row && { kind: c.row.kind }) })),
        belts: garment.belts.map((b) => ({ edge: `${b.piece}/${b.edge}`, stretch: b.stretch })),
        pockets: garment.pockets.map((p) => ({ piece: p.piece, at: [round(p.at[0], 1), round(p.at[1], 1)] as [number, number], width: p.width, height: p.height })),
      },
      // The person's own patterns.
      library: garment.saved.slice(0, 40).map((p) => ({ id: p.id, name: p.name, note: p.note.slice(0, 120), ...(p.id === garment.savedId && { worn: true }) })),
      draping: simProgress > 0 && simProgress < 1,
    };
  };
  const assistant = useAssistant(handlers, assistantState);

  // The workshop's panel shows the textile picker or the 2D editor in its place; the garment picker opens over everything, from the garment's pill, and the settings as a menu under their button.
  const inPanel = picker === "textile" || picker === "garment";
  // A tab chosen from the top bar leaves the editor and the pickers: the panel shows that tab.
  const openTab = (id: Tab) => {
    selectTab(id);
    setPicker(null);
    setEditorOpen(false);
  };
  const tabLabel = t.tabs[tab] ?? "";
  const { garment: def } = garment;
  // What is chosen for each part, as the island shows it: a picture of it — the garment, the fabric, the body, the embroidery.
  const partPreview = (id: Tab): React.ReactNode =>
    id === "patron" ? (
      def.image ? <Image src={def.image} alt="" width={32} height={32} className="size-full object-cover object-top" /> : <GarmentGlyph garment={def} className="size-4" />
    ) : id === "tissu" ? (
      <Swatch textile={textile} colors={colors} className="size-full" />
    ) : id === "morpho" ? (
      <svg viewBox="0 0 32 32" className="size-full" aria-hidden>
        <circle cx="16" cy="8" r="3.2" fill="currentColor" />
        <rect x={16 - (5 + body.morph.weight * 3)} y="12.5" width={2 * (5 + body.morph.weight * 3)} height="17" rx={4 + body.morph.weight * 2} fill="currentColor" opacity={0.8} />
      </svg>
    ) : id === "broderie" ? (
      // eslint-disable-next-line @next/next/no-img-element -- the account's own image, served by the app
      embroideryState ? <img src={embroideryImageUrl(embroideryState.id)} alt="" className="size-full object-contain p-1" /> : <span className="size-3 rounded-full border border-dashed border-current" />
    ) : (
      <span className="size-3.5 rounded-full bg-current opacity-60" />
    );
  // What is chosen for each part, as the island tells it.
  const partValue: Record<Tab, string> = {
    patron: def.name,
    tissu: textileName(textile),
    morpho: `${body.morph.gender >= 0.5 ? t.woman : t.man} · ${Math.round(body.morph.statureCm)} cm`,
    garniture: filling.name,
    broderie: embroidered ? (readableName(embroidered.name) ?? t.embroideryImage) : t.noEmbroidery,
  };
  // Ma bibliothèque (LibraryModal.tsx), opened from the account's menu.
  const libraryOpen = useLibraryOpen();
  const closeLibrary = useCallback(() => setLibraryOpen(false), []);

  // The sheet leaves its place to the editor, and to the tape measure's readings.
  const sheetHidden = editing || roomy || !!tape;
  // What the sheet beside the mannequin says.
  const sheetContent = (
    <>
              {def.cut && <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{t.cut(language === "en" || language === "de" ? CUT_LABELS[def.cut] : CUT_LABELS[def.cut].toLowerCase())}</p>}
              {/* Lines as tall as the letters: a letter turned light is painted within its line, and a glyph reaching above it would lose its top. */}
              <h2 className="mt-2 font-serif text-[72px] leading-[1.04] tracking-tight [@media(max-height:70rem)]:text-[52px]">{def.name}</h2>
              {def.description && <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-[#4a443d] [@media(max-height:60rem)]:hidden">{def.description}</p>}
              <WorkshopSheet
                garment={def}
                params={garment.params}
                free={garment.free}
                edits={garment.edits}
                clasps={garment.clasps}
                belts={garment.belts}
                pockets={garment.pockets}
                fabric={textileName(textile)}
                colors={colors}
                filling={isFilled(def) ? filling : null}
                body={worn ? body.measurements : null}
                supplies={{ pattern: garment.issues.length ? null : garment.pattern, cutting, reduce, textile, fabric }}
                embroidery={embroidered}
                measures={garment.measures}
              />
    </>
  );
  return (
    <main className="relative flex h-dvh w-full flex-col overflow-hidden bg-canvas text-ink md:block">
      {/* ------------------------------------------------------- Top bar */}
      {/* Desktop: floating over the 3D view — the island (the garment's pill and the tabs), the settings and the account. Phone: a plain row. */}
      <header className="z-20 flex shrink-0 items-center gap-3 px-4 py-2.5 md:pointer-events-none md:absolute md:inset-x-6 md:top-6 md:h-14 md:p-0">
        <h1 className="sr-only">Couture</h1>
        {/* Keeps the island clear of the panel, and centred in the window on a wide screen (the settings and the account take as much on the right). */}
        <span className="hidden md:block md:w-[360px] md:shrink-0" aria-hidden />
        {/* The island shows what fits the room it has (container widths): every part's words, those of the open part only, or the icons alone; less of it while the save buttons are there. */}
        <div className="@container hidden min-w-0 flex-1 justify-center md:flex">
          <div className="pointer-events-auto relative flex min-w-0 items-center gap-1 rounded-full border border-line bg-white/85 p-1.5 shadow-sm backdrop-blur">
            {/* Back to the projects: the page one arrives on. */}
            <button
              type="button"
              onClick={() => setHome(true)}
              aria-label={t.projects}
              title={t.projects}
              className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-canvas hover:text-ink"
            >
              <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
                <rect x="2" y="2" width="5" height="5" rx="1" />
                <rect x="9" y="2" width="5" height="5" rx="1" />
                <rect x="2" y="9" width="5" height="5" rx="1" />
                <rect x="9" y="9" width="5" height="5" rx="1" />
              </svg>
            </button>
            {/* The parts of the project, one button each: what it is, and what is chosen for it; the one whose panel is open is inked. */}
            <div role="tablist" aria-label={t.workshop} className="hidden min-w-0 items-center gap-0.5 md:flex">
              {tabs.map(({ id }) => {
                const active = id === "patron" ? (tab === id && !inPanel) || picking || editing : id === "tissu" ? (tab === id && !inPanel && !editing) || picker === "textile" : tab === id && !inPanel && !editing;
                const saving = dirty || sending;
                const words = active
                  ? saving
                    ? { text: "@min-[35rem]:flex", dot: "@min-[35rem]:hidden" }
                    : { text: "@min-[24rem]:flex", dot: "@min-[24rem]:hidden" }
                  : saving
                    ? { text: "@min-[58rem]:flex", dot: "@min-[58rem]:hidden" }
                    : { text: "@min-[44rem]:flex", dot: "@min-[44rem]:hidden" };
                return (
                  <button
                    key={id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => openTab(id)}
                    title={`${t.tabs[id]} · ${partValue[id]}`}
                    aria-label={`${t.tabs[id]} · ${partValue[id]}${changedTabs.has(id) ? ` · ${t.unsaved}` : ""}`}
                    className="group relative flex min-w-0 shrink items-center gap-2 rounded-full p-1 text-left transition-colors hover:bg-canvas aria-selected:bg-ink aria-selected:text-white"
                  >
                    <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-canvas text-muted group-aria-selected:border-white/30" aria-hidden>
                      {partPreview(id)}
                    </span>
                    {/* No room for the words: the icon alone (its name on hover), the unsaved dot on it. */}
                    {changedTabs.has(id) && <span className={`absolute right-0.5 top-0.5 size-2 rounded-full border border-white bg-[#c2703d] ${words.dot}`} title={t.unsaved} />}
                    <span className={`hidden min-w-0 flex-col pr-3 ${words.text}`}>
                      <span className="flex min-w-0 items-center gap-1 text-[9.5px] font-semibold uppercase leading-4 tracking-[0.14em] text-muted group-aria-selected:text-white/60">
                        <span className="truncate">{t.tabs[id]}</span>
                        {changedTabs.has(id) && <span className="size-1.5 shrink-0 rounded-full bg-[#c2703d]" title={t.unsaved} />}
                      </span>
                      <span className="max-w-32 truncate text-[13px] font-medium leading-4">{partValue[id]}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {/* The save button grows out of the island's right end while there is something to save (left to right), and folds back into it once saved. */}
            <div
              inert={!dirty || sending}
              className={`-ml-1 grid shrink-0 transition-[grid-template-columns,opacity] duration-300 ease-out motion-reduce:transition-none ${dirty || sending ? "grid-cols-[1fr] opacity-100" : "grid-cols-[0fr] opacity-0"}`}
            >
              <div className="min-w-0 overflow-hidden">
                <div className="ml-1 flex items-center border-l border-line pl-1.5">
                  <button
                    type="button"
                    onClick={askSave}
                    title={`${t.saveTitle} (${shortcut}S)`}
                    aria-expanded={asking !== null || signInToSave}
                    aria-busy={sending}
                    className="flex h-9 items-center gap-2 whitespace-nowrap rounded-full bg-[#c2703d] px-3 text-[13px] @min-[26rem]:px-3.5 font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    {sending && (
                      <svg viewBox="0 0 16 16" className="size-3.5 animate-spin" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                        <circle cx="8" cy="8" r="6" opacity="0.3" />
                        <path d="M14 8a6 6 0 0 0-6-6" strokeLinecap="round" />
                      </svg>
                    )}
                    {visiting ? t.importProject : t.save}
                    {!sending && <kbd className="hidden font-sans text-[11px] font-medium text-white/75 @min-[43rem]:inline">{shortcut}S</kbd>}
                  </button>
                  {/* Not saved after all: back to what was saved. */}
                  <button
                    type="button"
                    onClick={revert}
                    disabled={sending}
                    title={`${t.revertTitle} (${shortcut}Z)`}
                    aria-label={t.revert}
                    className="ml-1 flex h-9 min-w-9 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-line bg-white text-[13px] @min-[26rem]:px-3.5 font-medium text-ink transition-colors hover:border-ink disabled:opacity-40"
                  >
                    <svg viewBox="0 0 16 16" className="size-4 @min-[26rem]:hidden" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M6 3 3 6l3 3M3 6h6.5a3.5 3.5 0 0 1 0 7H6" />
                    </svg>
                    <span className="hidden @min-[26rem]:inline">{t.revert}</span>
                    <kbd className="hidden font-sans text-[11px] font-medium text-muted @min-[43rem]:inline">{shortcut}Z</kbd>
                  </button>
                </div>
              </div>
            </div>
            {/* Signed out: saving needs an account — made (or signed in to) first, the project taken along. */}
            {signInToSave && !signedIn && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setSignInToSave(false)} aria-hidden />
                <div
                  role="dialog"
                  aria-label={t.signInToSave}
                  className="absolute right-0 top-full z-40 mt-3 flex w-80 flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-lg"
                >
                  <p className="font-serif text-xl leading-none">{t.signInToSave}</p>
                  <p className="text-xs text-muted">{t.signInToSaveNote}</p>
                  <div className="self-end">
                    <SignInButton onLeave={keepForSignIn} />
                  </div>
                </div>
              </>
            )}
            {/* A new project: its name first, offered; Enter saves, Escape or a click elsewhere leaves it. */}
            {asking !== null && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setAsking(null)} aria-hidden />
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveNow(asking);
                  }}
                  onKeyDown={(e) => e.key === "Escape" && setAsking(null)}
                  className="absolute right-0 top-full z-40 mt-3 flex w-80 flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-lg"
                >
                  <p className="font-serif text-xl leading-none">{asking.project === undefined ? t.saveTitleNew : t.saveTitle}</p>
                  {(["project", "pattern", "body"] as const).map(
                    (k, i, all) =>
                      asking[k] !== undefined && (
                        <label key={k} className="flex flex-col gap-1.5 text-xs font-semibold">
                          {k === "project" ? t.saveName : k === "pattern" ? t.patternName : t.bodyName}
                          <input
                            autoFocus={all.find((x) => asking[x] !== undefined) === k}
                            value={asking[k]}
                            onChange={(e) => setAsking({ ...asking, [k]: e.target.value })}
                            onFocus={(e) => e.target.select()}
                            maxLength={80}
                            className="h-10 rounded-xl border border-line bg-panel px-3 text-sm font-normal outline-none focus:border-ink"
                          />
                          {k !== "project" && <span className="font-normal text-muted">{k === "pattern" ? t.patternNote : t.bodyNote}</span>}
                        </label>
                      ),
                  )}
                  <button type="submit" className="h-10 self-end rounded-full bg-ink px-5 text-[13px] font-semibold text-white transition-opacity hover:opacity-90">
                    {visiting ? t.importProject : t.save}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
        <div className="pointer-events-auto ml-auto flex shrink-0 items-center justify-end gap-1 md:ml-0 xl:w-[360px]">
          <div className="relative">
            <button
              type="button"
              onClick={() => setPicker(picker === "settings" ? null : "settings")}
              aria-expanded={picker === "settings"}
              aria-haspopup="dialog"
              className="h-11 rounded-full px-4 text-[13px] font-medium text-[#4a443d] md:px-1.5 xl:px-4 transition-colors hover:text-ink aria-expanded:text-ink aria-expanded:underline aria-expanded:underline-offset-4"
            >
              {t.settings}
            </button>
            {/* The settings' menu, under the button, as the account's opens under it; a click elsewhere closes it. */}
            {picker === "settings" && <div className="fixed inset-0 z-30" onClick={closePicker} aria-hidden />}
            <div
              inert={picker !== "settings"}
              className={picker === "settings" ? "absolute right-0 top-full z-40 mt-2 max-h-[calc(100dvh-96px)] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-line bg-white shadow-lg" : "hidden"}
            >
              <SettingsPanel open={picker === "settings"} onClose={closePicker} />
            </div>
          </div>
          {account}
        </div>
      </header>

      {/* ------------------------------------------------------------ 3D */}
      {/* Desktop: the whole window, under the floating panel too (while the pattern is edited, the half the 2D editor leaves free). Phone: over the panel, which takes most of the screen while the pattern is edited. */}
      <section
        className={`relative shrink-0 ${editing ? "h-[34dvh]" : "h-[58dvh]"} md:absolute md:inset-y-0 md:right-0 md:h-auto motion-reduce:animate-none ${roomy ? "md:left-1/2 md:animate-slide-from-left-half" : wide && !editing ? "md:left-0 md:animate-slide-from-right-half" : "md:left-0"}`}
        aria-label={t.preview}
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget && !editing) setWide(false);
        }}
      >
        <div className="@container relative size-full">
          {/* While the pattern is edited, the drawing runs under the editor too (to the window's left edge), its middle kept on the half of the window the editor leaves free. */}
          <div
            ref={viewportRef}
            // Half the window wider while the editor is there or sliding (the picture keeps its size), and sliding with the section, half as far the other way.
            className={`absolute inset-0 overflow-hidden md:right-auto motion-reduce:animate-none ${roomy ? "md:-left-[50vw] md:w-[150vw] md:animate-slide-from-right-quarter" : wide ? `md:-left-[25vw] md:w-[150vw] ${editing ? "" : "md:animate-slide-from-left-quarter"}` : "md:left-0 md:w-full"}`}
          />

          {/* The garment, as a magazine would title it: beside the mannequin, where the window is wide enough (the
              view is all of it then). Faded out while the 2D editor opens and the mannequin slides right, in again after it closes. */}
          {ready && !assistantOpen && (
            <div
              ref={sheetRef}
              aria-hidden={sheetHidden}
              className={`pointer-events-none absolute bottom-24 right-10 top-28 hidden w-72 flex-col justify-center transition-opacity motion-reduce:transition-none min-[56rem]:flex ${sheetHidden ? "opacity-0 duration-200" : "opacity-100 delay-300 duration-500"}`}
            >
              {/* Taller than the window has room for: it scrolls, between the top bar and the assistant's button, fading at its foot. */}
              <div className={`max-h-full overflow-y-auto pb-8 [mask-image:linear-gradient(to_top,transparent,black_2rem)] [scrollbar-width:none] ${sheetHidden ? "" : "pointer-events-auto"}`}>{sheetContent}</div>
            </div>
          )}
          {/* While the pattern is edited, the mannequin has no room beside it for the sheet: what to buy, folded in a corner. */}
          {ready && editing && !assistantOpen && !tape && (
            <div className="absolute right-6 top-28 z-10 hidden w-64 min-[56rem]:block">
              <SuppliesCard pattern={garment.issues.length ? null : garment.pattern} cutting={cutting} reduce={reduce} textile={textile} fabric={fabric} filling={isFilled(def) ? filling : null} embroidery={embroidered ? embroidered.colors.length : 0} />
            </div>
          )}

          {/* The tape measure in hand: what it reads, in the garment's title's place. */}
          {ready && simBackend && tape && (
            <div className="absolute right-2 top-2 z-10 max-h-[calc(100%-6rem)] overflow-y-auto md:right-4 md:top-1/2 md:max-h-[calc(100%-13rem)] md:-translate-y-1/2 @min-[56rem]:right-10">
              <TapePanel mode={tape} reading={tapeReading} onMode={setTape} onMove={(to) => viewerRef.current?.moveTape(to)} onClose={() => setTape(null)} />
            </div>
          )}

          {/* Bottom of the view: what is shown on the garment, the pose, the garment sewn again; the cadence and the legend above. */}
          <div className="absolute inset-x-4 bottom-4 z-10 flex flex-col items-center gap-3 md:bottom-7">
            {ready && worn && walking && (
              <div className="w-56 max-w-full rounded-xl border border-line bg-white/85 px-3 py-2 shadow-sm backdrop-blur">
                <RangeField
                  label={t.cadence}
                  value={cadence}
                  min={CADENCE.min}
                  max={CADENCE.max}
                  step={5}
                  // The slider's cadence is an adult's: a child's shorter legs step faster (lib/avatar/motion.ts).
                  display={`${Math.round(cadence * body.cadenceScale)} ${t.perMinute} · ${t.gait[gait]}`}
                  ends={[t.slowWalk, t.run]}
                  onChange={setCadence}
                  onDoubleClick={() => setCadence(CADENCE.default)}
                />
              </div>
            )}
            {fitMode && <FitLegend mode={fitMode} ease={fitMode === "snug" && simProgress >= 1 ? ease : null} />}
            <div className="flex max-w-full flex-wrap items-center justify-center gap-x-6 gap-y-1 rounded-full bg-canvas/70 px-5 py-1 text-xs backdrop-blur">
              {simBackend && (
                <label className="flex items-center gap-1.5 py-1.5">
                  <span className="text-muted">{t.display}</span>
                  <select
                    value={DISPLAY_MODES.find((m) => m.id === fitMode)?.key}
                    onChange={(e) => setFitMode(DISPLAY_MODES.find((m) => m.key === e.target.value)?.id ?? null)}
                    className="cursor-pointer bg-transparent pr-1 font-medium outline-none"
                    aria-label={t.displayLabel}
                  >
                    {DISPLAY_MODES.map((m) => (
                      <option key={m.key} value={m.key} title={t.displays[m.key].title}>
                        {t.displays[m.key].label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {ready && worn && (
                <label className="flex items-center gap-1.5 py-1.5">
                  <span className="text-muted">{t.pose}</span>
                  <select value={pose} onChange={(e) => choosePose(e.target.value as Pose)} className="cursor-pointer bg-transparent pr-1 font-medium outline-none" aria-label={t.poseLabel}>
                    {POSES.map((p) => (
                      <option key={p} value={p}>
                        {p === "walking" && cadence >= RUN_CADENCE.to ? t.run : t.poses[p]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {simBackend && <span className="hidden h-4 w-px bg-line md:block" aria-hidden />}
              {simBackend && (
                <button
                  type="button"
                  title={t.tapeTitle}
                  onClick={() => setTape(tape ? null : "round")}
                  aria-pressed={!!tape}
                  className="inline-flex items-center gap-1.5 border-b-[1.5px] border-transparent py-1.5 font-medium transition-opacity hover:opacity-70 aria-pressed:border-ink aria-pressed:font-semibold"
                >
                  <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M2.5 13.5l11-11 4 4-11 11z" />
                    <path d="M5.5 10.5l1.7 1.7M8.5 7.5l1.7 1.7M11.5 4.5l1.7 1.7" />
                  </svg>
                  {t.tape}
                </button>
              )}
              <button
                type="button"
                onClick={garment.resew}
                disabled={!garment.pattern}
                title={t.resewTitle}
                className="inline-flex items-center gap-1.5 py-1.5 font-medium transition-opacity hover:opacity-70 disabled:pointer-events-none disabled:opacity-40"
              >
                <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M16 10a6 6 0 1 1-1.76-4.24" />
                  <path d="M16.5 3v3.5H13" />
                </svg>
                {t.resew}
              </button>
            </div>
          </div>

          {/* The way to the assistant while it is closed: bottom right of the view, above the bar where the two would not fit side by side (the 2D editor open); on a phone, top left. */}
          {!assistantOpen && (
            <button
              type="button"
              onClick={() => setAssistantOpen(true)}
              className="absolute left-4 top-4 z-10 inline-flex h-11 items-center gap-2 rounded-full border border-line bg-panel px-5 text-sm font-medium shadow-sm transition-colors hover:border-ink md:bottom-20 md:left-auto md:right-6 md:top-auto md:@min-[56rem]:bottom-6"
            >
              <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                <path d="M10 2l1.8 4.6L16.5 8l-4.7 1.6L10 14l-1.8-4.4L3.5 8l4.7-1.4z" />
              </svg>
              {t.assistant}
            </button>
          )}

          {!ready && (
            <div className="absolute inset-0 grid place-items-center">
              <p className="text-sm text-muted">
                {status === "loading" ? t.loading : t.noWebgl}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* --------------------------------------------------------- Panel */}
      {/* Desktop: a card always open on the left, the window's whole height — under the top bar, half the window wide, while the pattern is edited in 2D (the island would cover it); phone: under the 3D view. */}
      <aside
        className={`flex min-h-0 flex-1 flex-col border-line bg-panel md:absolute md:bottom-6 md:left-6 md:z-10 md:flex-none md:overflow-hidden md:rounded-3xl md:border md:shadow-sm md:transition-[top,width] md:duration-500 md:ease-[cubic-bezier(0.45,0,0.2,1)] motion-reduce:transition-none ${roomy ? "md:top-[104px] md:w-[calc(50%-36px)]" : "md:top-6 md:w-[360px]"}`}
        aria-label={t.workshop}
      >
        {/* The tab and, in its place, the textile picker while a textile is chosen, or the 2D editor while the pattern is edited. */}
        {/* Clipped, not scrollable: a click or a focus while the panel widens (its transition) must not leave the editor shifted. */}
        <div className="relative min-h-0 flex-1 overflow-clip">
          <SideLayer base shown={!inPanel && !editing}>
          <header className="border-b border-line px-5 pt-3 md:border-0 md:px-7 md:pb-2 md:pt-7">
            {/* Desktop: the tab, titled; the garment and the tabs are in the top bar. */}
            <div className="hidden md:block">
              <p className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{currentProject?.name ?? def.name}</p>
              <h2 className="mt-1.5 font-serif text-[40px] leading-none tracking-tight">{tabLabel}</h2>
              {/* The pattern's model, chosen at the top of its panel: the picker takes the panel's place. */}
              {tab === "patron" && (
                <div className="mt-4">
                  <GarmentCard garment={def} onPick={() => setPicking(true)} />
                </div>
              )}
            </div>
            {/* Phone: what is sewn, above the tabs; the tabs too where the top bar has no room for them. */}
            <div className="md:hidden">
              <div>
                <GarmentCard garment={def} onPick={() => setPicking(true)} />
              </div>
              <div role="tablist" className="mt-3 flex min-w-0 gap-5 overflow-x-auto [scrollbar-width:none] md:mt-5">
                {tabs.map(({ id }) => (
                  <button
                    key={id}
                    role="tab"
                    type="button"
                    aria-selected={tab === id}
                    onClick={() => selectTab(id)}
                    className="-mb-px border-b-2 border-transparent pb-2.5 text-sm font-medium text-muted transition-colors hover:text-ink aria-selected:border-ink aria-selected:text-ink"
                  >
                    {t.tabs[id]}
                  </button>
                ))}
              </div>
            </div>
          </header>

          <div className="flex-1 space-y-7 overflow-y-auto px-5 py-5 md:px-7" role="tabpanel">
            {tab === "morpho" && (
              <MorphologyPanel
                value={body.morph}
                onChange={body.setMorph}
                measurements={body.measurements}
                presets={PRESETS}
                onPreset={body.reset}
                targets={body.targets}
                onTargets={body.setTargets}
                saturated={body.saturated}
                fitting={body.fitting}
                showLocal={showLocal}
                onShowLocal={setShowLocal}
                localTapes={local.tapes}
                localSpans={local.spans}
              />
            )}
            {tab === "patron" && (
              <PatternPanel
                step={patternStep}
                onStep={setPatternStep}
                pattern={garment.pattern}
                params={garment.params}
                onParams={garment.setParams}
                garment={def}
                imported={imported}
                onDismissImported={() => setImported(null)}
                measures={garment.measures}
                progress={simProgress}
                cutting={cutting}
                onCutting={setCutting}
                reduce={reduce}
                onReduce={setReduce}
                textile={textile}
                fabric={fabric}
                onFabric={setFabric}
                filling={isFilled(def) ? filling : null}
                embroidery={embroidered?.colors.length ?? 0}
                editorOpen={editorOpen}
                onEditor={setEditorOpen}
                editCount={Object.keys(garment.edits).length}
                onResetEdits={() => garment.commit({})}
                issues={garment.issues.map((i) => i.message)}
              />
            )}
            {tab === "garniture" && (
              <StuffingPanel garment={def} params={garment.params} onParams={garment.setParams} pattern={garment.pattern} filling={filling} onFilling={setFillingId} />
            )}
            {tab === "tissu" && (
              <TextilePanel
              textile={textile}
              onPick={() => setPicker("textile")}
              onCustom={setCustom}
              colors={colors}
              onColor={(key, hex) => setColorsById((prev) => ({ ...prev, [textileId]: { ...prev[textileId], [key]: hex } }))}
            />
            )}
            {/* Kept mounted: the image and the design wait while another tab is open. */}
            <div hidden={tab !== "broderie"} className="space-y-7">
              <EmbroideryPanel viewerRef={viewerRef} ready={ready} fabric={colors.primary} onShown={setEmbroidered} onState={setEmbroideryState} onRestored={() => setEmbroideryRestored(true)} />
            </div>
          </div>

          {/* The body's credit, where the body is set. */}
          {tab === "morpho" && (
            <footer className="border-t border-line px-5 py-2.5 text-[11px] leading-relaxed text-muted md:px-7">
              <p>{t.credits}</p>
            </footer>
          )}
          </SideLayer>
          <SideLayer shown={picking}>
            <GarmentPicker
              open={picking}
              current={def.id}
              onSelect={(kind) => {
                garment.setKind(kind);
                setPicking(false);
              }}
              saved={garment.saved}
              savedId={garment.savedId}
              onWearSaved={(id) => {
                // Taken up as it is: saving it again brings it up to date.
                garment.wearSaved(id, true);
                setImported(null);
                setPicking(false);
              }}
              onForgetSaved={garment.forgetSaved}
              onClose={closePicker}
            />
          </SideLayer>
          <SideLayer shown={picker === "textile"}>
            <TextilePicker
              open={picker === "textile"}
              textiles={textiles}
              current={textile.id}
              colorsById={colorsById}
              onSelect={(id) => {
                // A textile of one's own is started anew, to be named: saved with the project, it joins Mes tissus.
                if (id === CUSTOM_TEXTILE) {
                  setCustom(customTextile());
                  setColorsById((prev) => ({ ...prev, [CUSTOM_TEXTILE]: defaultColors(customTextile()) }));
                }
                setTextileId(id);
                setPicker(null);
              }}
              onSelectMine={(m) => {
                // One of their own textiles: it becomes the custom textile, in its colours.
                setCustom({ ...m.textile, savedId: m.id });
                setColorsById((prev) => ({ ...prev, [CUSTOM_TEXTILE]: m.colors }));
                setTextileId(CUSTOM_TEXTILE);
                setPicker(null);
              }}
              wornMine={textileId === CUSTOM_TEXTILE ? custom.savedId : undefined}
              onClose={closePicker}
            />
          </SideLayer>
          <SideLayer shown={editing && !inPanel}>
            {editing && garment.measures && (
              <PatternEditor
                key={garment.kind}
                garment={def}
                measures={garment.measures}
                params={garment.params}
                edits={garment.edits}
                live={live}
                onLive={setLive}
                focusKey={focus3d}
                onFocus={focusOnGarment}
                onHighlight={highlightOnGarment}
                hoverEdge={edge3d}
                hoverPiece={piece3d}
                onPieces={tintOnGarment}
                onCommit={garment.commit}
                clasps={garment.clasps}
                onClasps={garment.commitClasps}
                belts={garment.belts}
                onBelts={garment.commitBelts}
                pockets={garment.pockets}
                onPockets={garment.commitPockets}
                shaping={garment.shaping}
                onShaping={garment.commitShaping}
                free={garment.free}
                onFree={garment.setFree}
                onSeamTool={seamToolOnGarment}
                seamPickRef={seamPickRef}
                seamStretch={seamStretch}
                orientSeam={orientSeam}
                seamPlan={seamPlan}
                montage={garment.montage}
                twisted={shownTwisted}
                proposals={shownProposals}
                seamAim={seamAim}
                onUndo={garment.undo}
                onRedo={garment.redo}
                canUndo={garment.canUndo}
                canRedo={garment.canRedo}
                cutting={cutting}
                reduce={reduce}
                worn={garment.issues.length ? null : garment.pattern}
                textile={textile}
                colors={colors}
                fabric={fabric}
                onFabric={setFabric}
                onFinishes={onFinishes}
                onClose={closeEditor}
              />
            )}
          </SideLayer>
        </div>
      </aside>

      {/* ------------------------------------------- Garment picker (menu) */}
      {/* Opened from the garment's pill: a large menu under the top bar (desktop), the whole screen (phone). */}

      {/* ----------------------------------------------------- Assistant */}
      {/* Desktop: a floating card on the right once opened; phone: over everything. */}
      <aside
        aria-label={t.assistant}
        className={
          assistantOpen
            ? "fixed inset-0 z-30 flex flex-col md:absolute md:inset-auto md:bottom-6 md:right-6 md:top-[104px] md:z-20 md:w-[340px] md:overflow-hidden md:rounded-3xl md:border md:border-line md:shadow-lg"
            : "hidden"
        }
      >
        <AssistantPanel assistant={assistant} onClose={() => setAssistantOpen(false)} />
      </aside>

      <ProjectsHome
        open={home}
        projects={myProjects.projects}
        current={myProjects.current}
        onResume={closeHome}
        onImport={(text) => {
          // Read first: a file that cannot be read leaves the workshop as it is.
          const read = garment.importFree(text, "auto");
          newProject();
          setImported(read);
          setEditorOpen(true);
          setHome(false);
        }}
        onRename={myProjects.rename}
        onRemove={myProjects.remove}
        onShare={shareProject}
        onOpen={(p) => {
          openProject(p);
          setImported(null);
          setHome(false);
        }}
        onStart={(from) => {
          newProject();
          setHome(false);
          if (from === "catalogue") setPicking(true);
          else setAssistantOpen(true);
        }}
      />
      <LibraryModal
        open={libraryOpen}
        onClose={closeLibrary}
        morph={body.morph}
        targets={body.targets}
        onOpenProject={(p) => {
          openProject(p);
          setImported(null);
        }}
        onOpenPattern={(id) => {
          garment.wearSaved(id, true);
          setImported(null);
          openTab("patron");
        }}
        onOpenTextile={(m) => {
          setCustom({ ...m.textile, savedId: m.id });
          setColorsById((prev) => ({ ...prev, [CUSTOM_TEXTILE]: m.colors }));
          setTextileId(CUSTOM_TEXTILE);
          openTab("tissu");
        }}
        onOpenMorphology={(m) => {
          body.setMorph(m.morph);
          body.setTargets(m.targets);
          setCurrentMorphology(m.id);
          openTab("morpho");
        }}
        onOpenEmbroidery={(id) => {
          requestEmbroidery(id);
          openTab("broderie");
        }}
      />
    </main>
  );
}
