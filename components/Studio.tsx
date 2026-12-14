"use client";

import Image from "next/image";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { accountDocument, flushDocument, saveDocument, useAccount } from "@/lib/account/client";
import { setLibraryOpen, useLibraryOpen } from "@/lib/account/library";
import { messages } from "@/lib/i18n";
import { useLanguage } from "./hooks/useT";
import type { AssistantState } from "@/lib/assistant/tools";
import { FEMALE, MALE, MORPHOLOGY_SLIDERS, type Morphology } from "@/lib/avatar/morphology";
import { GIRTH_LOCAL_CHANGE, type Girth, type GirthTargets } from "@/lib/avatar/fit";
import { CADENCE, RUN_CADENCE, type Posture } from "@/lib/avatar/motion";
import type { P2 } from "@/lib/pattern/curves";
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
import type { ViewPreset } from "@/lib/viewer/GarmentViewer";
import { AssistantPanel } from "./AssistantPanel";
import { FitLegend } from "./FitLegend";
import { GarmentCard, GarmentGlyph } from "./GarmentCard";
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
import { EmbroideryPanel, type EmbroideryPending, type EmbroideryShown } from "./EmbroideryPanel";
import { edgeColorer } from "./seamColors";
import { requestEmbroidery } from "./hooks/useMyEmbroideries";
import { currentMorphology, setCurrentMorphology, useMyMorphologies } from "./hooks/useMyMorphologies";
import { useMyTextiles } from "./hooks/useMyTextiles";
import { LibraryModal } from "./LibraryModal";
import { SettingsPanel } from "./SettingsPanel";
import { StuffingPanel } from "./StuffingPanel";
import { TextilePanel } from "./TextilePanel";
import { textileName, TextilePicker } from "./TextilePicker";
import { WorkshopSheet } from "./WorkshopSheet";

type Tab = "morpho" | "patron" | "tissu" | "garniture" | "broderie";
/** What can be saved by hand (the island's save button): each to its own shelf of Ma bibliothèque. */
type Change = "pattern" | "fabric" | "body" | "embroidery";
/** The tab where each is changed, which shows its orange dot. */
const CHANGE_TAB: Record<Change, Tab> = { pattern: "patron", fabric: "tissu", body: "morpho", embroidery: "broderie" };
/** The account part each is kept in (lib/account/keys.ts), sent at once when saved. */
const CHANGE_KEY = { pattern: "library", fabric: "textiles", body: "morphologies", embroidery: "embroideries" } as const;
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

const DISPLAY_MODES: { id: FitMode | null; key: "fabric" | "tension" | "stretch" }[] = [
  { id: null, key: "fabric" },
  { id: "tension", key: "tension" },
  { id: "stretch", key: "stretch" },
];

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
    },
    pick: "Choisir un vêtement ou un objet",
    save: "Enregistrer",
    unsaved: "Modifications non enregistrées",
    saveName: "Nom du patron",
    saveTitle: "Enregistrer dans Mes patrons",
    saveAll: "Enregistrer l'atelier",
    bodyName: "Nom du corps",
    newBody: "Ma morphologie",
    bodyTitle: "Enregistrer dans Mes morphologies",
    savedTo: { pattern: "Mes patrons", fabric: "Mes tissus", body: "Mes morphologies", embroidery: "Mes broderies" } as Record<Change, string>,
    saveSome: (n: number) => `Enregistrer (${n})`,
    workshop: "Atelier",
    settings: "Réglages",
    preview: "Aperçu 3D",
    cut: (cut: string) => `Coupe ${cut}`,
    cadence: "Cadence",
    perMinute: "pas/min",
    slowWalk: "Marche lente",
    display: "Affichage du vêtement",
    pose: "Pose",
    poseLabel: "Pose du mannequin",
    resewTitle: "Recommencer la couture : le vêtement est posé à nouveau sur le mannequin, cousu et drapé",
    resew: "Recoudre",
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
    },
    pick: "Choose a garment or an object",
    save: "Save",
    unsaved: "Unsaved changes",
    saveName: "Pattern name",
    saveTitle: "Save to My patterns",
    saveAll: "Save the workshop",
    bodyName: "Body name",
    newBody: "My body",
    bodyTitle: "Save to My bodies",
    savedTo: { pattern: "My patterns", fabric: "My fabrics", body: "My bodies", embroidery: "My embroideries" } as Record<Change, string>,
    saveSome: (n: number) => `Save (${n})`,
    workshop: "Workshop",
    settings: "Settings",
    preview: "3D preview",
    cut: (cut: string) => `${cut}'s cut`,
    cadence: "Cadence",
    perMinute: "steps/min",
    slowWalk: "Slow walk",
    display: "Garment display",
    pose: "Pose",
    poseLabel: "Mannequin's pose",
    resewTitle: "Sew again: the garment is put back on the mannequin, sewn and draped",
    resew: "Re-sew",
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
    },
    pick: "Elegir una prenda o un objeto",
    save: "Guardar",
    unsaved: "Cambios sin guardar",
    saveName: "Nombre del patrón",
    saveTitle: "Guardar en Mis patrones",
    saveAll: "Guardar el taller",
    bodyName: "Nombre del cuerpo",
    newBody: "Mi morfología",
    bodyTitle: "Guardar en Mis morfologías",
    savedTo: { pattern: "Mis patrones", fabric: "Mis telas", body: "Mis morfologías", embroidery: "Mis bordados" } as Record<Change, string>,
    saveSome: (n: number) => `Guardar (${n})`,
    workshop: "Taller",
    settings: "Ajustes",
    preview: "Vista 3D",
    cut: (cut: string) => `Corte ${cut}`,
    cadence: "Cadencia",
    perMinute: "pasos/min",
    slowWalk: "Paso lento",
    display: "Visualización de la prenda",
    pose: "Pose",
    poseLabel: "Pose del maniquí",
    resewTitle: "Volver a coser: la prenda se coloca de nuevo en el maniquí, se cose y se drapea",
    resew: "Volver a coser",
    assistant: "Asistente",
    loading: "Cargando el maniquí…",
    noWebgl: "No se pudo iniciar la vista 3D en este navegador.",
    credits: "Cuerpo: modelo Anny (NAVER LABS Europe, Apache 2.0) basado en MakeHuman (CC0).",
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
  return { ...(Object.fromEntries(keys.map((k) => [k, m[k]])) as Omit<Morphology, "local">), local };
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
  const [cutting, setCutting] = useState<ExportOptions>({ allowances: DEFAULT_ALLOWANCES, fold: true });
  // The fabric the length to buy is worked out for (pattern tab).
  const [fabric, setFabric] = useState<FabricChoice>(DEFAULT_FABRIC);
  // The 2D pattern editor takes the place of the side panel, made half the screen wide, while the
  // pattern is edited (asked from the pattern tab, or when a pattern of one's own is started).
  const [editorOpen, setEditorOpen] = useState(false);
  // Saving the pattern by hand: the name asked for a new one (null: not asking). That it is done is told by the button folding back.
  // What the save menu holds (null: closed): what is ticked, the name of a new pattern and of a new body.
  const [asking, setAsking] = useState<{ picked: Change[]; name: string; bodyName: string } | null>(null);
  // The body as it was found (read from the account) or last saved: a body that is not one of Mes morphologies is changed from it.
  const [bodyBase, setBodyBase] = useState<string | null>(null);
  // Changes to the embroidery of the account not saved yet (EmbroideryPanel).
  const [embroideryPending, setEmbroideryPending] = useState<EmbroideryPending | null>(null);
  // The embroidery on the garment (EmbroideryPanel), for the summary beside the 3D view.
  const [embroidered, setEmbroidered] = useState<EmbroideryShown | null>(null);
  // Being sent to the account: the button shows it turning, then folds back.
  const [sending, setSending] = useState(false);
  const closeEditor = useCallback(() => setEditorOpen(false), []);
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
  const garment = useGarment(viewerRef, ready, body.measurements, textile, filling);
  // The garment chosen says what the interface shows: what is about the body — the morphology
  // tab, the pose — is there for a garment that is worn, and leaves for a thing sewn for itself.
  const worn = isWorn(garment.garment);
  const tabs = worn ? TABS_WORN : isFilled(garment.garment) ? TABS_UNWORN : TABS_FLAT;
  // The tab chosen, or the first one when the garment has none such.
  const tab = tabs.some((t) => t.id === chosenTab) ? chosenTab : tabs[0].id;
  const local = useLocalSpans(viewerRef, ready, body.morph, tab === "morpho" && showLocal);

  useEffect(() => {
    if (ready) viewerRef.current?.setFabric(textile, colors);
  }, [ready, textile, colors, viewerRef]);

  useEffect(() => {
    if (ready) viewerRef.current?.setAutoRotate(autoRotate);
  }, [ready, autoRotate, viewerRef]);

  useEffect(() => {
    if (ready) viewerRef.current?.setFitMap(fitMode);
  }, [ready, fitMode, viewerRef]);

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
  const overlay = editorOpen && !!garment.measures;
  // The editor is shown (it needs the body's measures): in the side panel, in place of the tabs.
  const editing = overlay;
  const { pattern: drafted, edits } = garment;
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer) return;
    viewer.setPatternOverlay(overlay && drafted ? edgeColorer(drafted) : null);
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
    return () => {
      viewer.onPatternEdit = viewer.onPatternFocus = viewer.onPatternEdge = viewer.onPatternPiece = undefined;
    };
  }, [ready, viewerRef]);
  const focusOnGarment = useCallback((key: string | null) => viewerRef.current?.setPatternFocus(key), [viewerRef]);
  const highlightOnGarment = useCallback((edges: ReadonlySet<string>) => viewerRef.current?.setPatternHighlight(edges), [viewerRef]);
  const tintOnGarment = useCallback((pieces: ReadonlySet<string>) => viewerRef.current?.setPatternPieces(pieces), [viewerRef]);


  // The camera's preset views have no buttons (the view is turned by hand): the assistant still aims it.
  const goTo = (v: ViewPreset) => viewerRef.current?.goTo(v);

  // ---- Memory (the account's "workshop"): written a moment after a change, read back once the
  // account has been read (after the page's first render).
  const remembered = useRef(false);
  const lastCatalogue = useRef(garment.kind);
  const { morph, targets, setMorph, setTargets } = body;
  const { kind: garmentKind, allParams, savedId, pocketsByGarment } = garment;
  useEffect(() => {
    if (garmentKind !== FREE) lastCatalogue.current = garmentKind;
    if (!remembered.current) return;
    const timer = setTimeout(() => {
      // A garment's cut settings and pockets are its pattern's, saved by hand: only those of things not worn are kept here.
      const own = <V,>(all: Record<string, V>) => Object.fromEntries(Object.entries(all).filter(([id]) => !keptWithPattern(id)));
      saveDocument("workshop", { morph, targets, textileId, filling: fillingId, custom, colorsById, garment: lastCatalogue.current, params: own(allParams), saved: savedId, laize: fabric.width, pockets: own(pocketsByGarment), body: currentMorphology() });
    }, 400);
    return () => clearTimeout(timer);
  }, [morph, targets, textileId, fillingId, custom, colorsById, garmentKind, allParams, savedId, fabric.width, pocketsByGarment]);
  const recall = useEffectEvent(() => {
    remembered.current = true;
    try {
      const kept = accountDocument("workshop") as Record<string, unknown> | null | undefined;
      if (!kept || typeof kept !== "object") return setBodyBase(bodyKey(morph, targets));
      const m = readMorphology(kept.morph);
      if (m) setMorph(m);
      let pinned = targets;
      if (kept.targets && typeof kept.targets === "object") {
        const t = kept.targets as Record<string, unknown>;
        pinned = Object.fromEntries((["bust", "waist", "hips"] as const).filter((k) => isNumber(t[k])).map((k) => [k, t[k]])) as GirthTargets;
        setTargets(pinned);
      }
      setBodyBase(bodyKey(m ?? morph, pinned));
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
    } catch {
      // Unreadable: the workshop as it starts.
    }
  });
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
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘S" : "Ctrl+S"),
    () => "⌘S",
  );
  // What is changed and not saved, with how to save it — the pattern (anyone), the custom textile, the
  // morphology worn and the embroidery of the account (signed in: they are kept on the account only).
  const { saving: signedIn } = useAccount();
  const myTextiles = useMyTextiles();
  const myBodies = useMyMorphologies();
  const savedFabric = custom.savedId ? myTextiles.textiles.find((x) => x.id === custom.savedId) : undefined;
  const fabricChanged =
    signedIn && textileId === CUSTOM_TEXTILE && (savedFabric ? fabricKey(custom, colors) !== fabricKey(savedFabric.textile, savedFabric.colors) : fabricKey(custom, colors) !== fabricKey(customTextile(), defaultColors(customTextile())));
  const savedBody = myBodies.current ? myBodies.morphologies.find((m) => m.id === myBodies.current) : undefined;
  const bodyNow = bodyKey(body.morph, body.targets);
  // A body of Mes morphologies changed is brought up to date; any other body changed since it was found is a new one, named first.
  const bodyChanged = signedIn && (savedBody ? bodyNow !== bodyKey(savedBody.morph, savedBody.targets) : bodyBase !== null && bodyNow !== bodyBase);
  const bodyIsNew = !savedBody;
  const changes: Change[] = [
    ...(garment.dirty ? (["pattern"] as const) : []),
    ...(fabricChanged ? (["fabric"] as const) : []),
    ...(bodyChanged ? (["body"] as const) : []),
    ...(signedIn && embroideryPending ? (["embroidery"] as const) : []),
  ];
  const changedTabs = new Set(changes.map((c) => CHANGE_TAB[c]));
  const changeName: Record<Change, string> = {
    pattern: garment.savesNew ? garment.saveName : garment.garment.name,
    fabric: custom.name,
    body: savedBody?.name ?? "",
    embroidery: embroideryPending?.name.replace(/\.[a-z0-9]+$/i, "") ?? "",
  };
  const saveNow = (picked: readonly Change[], name?: string, bodyName?: string) => {
    for (const c of picked) {
      if (c === "pattern") garment.save(name);
      else if (c === "fabric") {
        const id = myTextiles.save(custom, colors, custom.savedId);
        if (id !== custom.savedId) setCustom({ ...custom, savedId: id });
      } else if (c === "body") {
        myBodies.save(savedBody ? "" : bodyName?.trim() || t.newBody, body.morph, body.targets, savedBody?.id);
        setBodyBase(bodyNow);
      }
      else if (c === "embroidery") embroideryPending?.save();
    }
    setAsking(null);
    setSending(true);
    // Shown long enough to be seen, and until the account has what was saved.
    void Promise.all([...picked.map((c) => flushDocument(CHANGE_KEY[c])), new Promise((done) => setTimeout(done, 700))]).finally(() => setSending(false));
  };
  // One change saves at once (a new pattern asks its name first); several are listed, to tick.
  const askSave = () => {
    if (!changes.length || sending) return;
    const named = (c: Change) => (c === "pattern" && garment.savesNew) || (c === "body" && bodyIsNew);
    if (changes.length === 1 && !named(changes[0])) return saveNow(changes);
    setAsking({ picked: changes, name: garment.saveName, bodyName: "" });
  };
  const onSaveKey = useEffectEvent((e: KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "s") return;
    e.preventDefault();
    askSave();
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onSaveKey(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);
  // Leaving the page with changes not saved: the browser asks first.
  const { dirty: unsavedChanges } = garment;
  useEffect(() => {
    if (!unsavedChanges) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsavedChanges]);
  const setPicking = (on: boolean) => setPicker(on ? "garment" : null);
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
        if (v !== undefined) set[key] = clamp(key === "statureCm" || key === "ageYears" ? Math.round(v) : v, s.min, s.max);
      }
      body.setMorph((m) => ({ ...m, ...set }));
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
      const startedFrom = from ? (garment.saved.find((p) => p.id === from)?.name ?? garment.shared.find((p) => p.id === from)?.name ?? GARMENTS.find((g) => g.id === from)?.name) : undefined;
      return {
        name: drawn.shared?.name ?? drawn.name,
        note: drawn.note,
        pieces: drawn.free.pieces.length,
        seams: drawn.free.seams.length,
        stillWrong: drawn.issues,
        savedTo: drawn.shared ? "the shared library, for every visitor" : "the user's own patterns, on their account",
        shelf: i.shelf,
        ...(startedFrom && { startedFrom }),
      };
    },
    wearSaved: async (i) => ({
      ...(garment.saved.some((p) => p.id === i.id) ? garment.wearSaved(i.id) : await garment.wearShared(i.id)),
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
        clasps: garment.clasps.map((c) => ({ a: `${c.a.piece}/${c.a.edge} t=${round(c.a.t, 2)}`, b: `${c.b.piece}/${c.b.edge} t=${round(c.b.t, 2)}` })),
        belts: garment.belts.map((b) => ({ edge: `${b.piece}/${b.edge}`, stretch: b.stretch })),
        pockets: garment.pockets.map((p) => ({ piece: p.piece, at: [round(p.at[0], 1), round(p.at[1], 1)] as [number, number], width: p.width, height: p.height })),
      },
      // The visitor's own patterns, then the shared library's latest.
      library: [...garment.saved.slice(0, 20), ...garment.shared.slice(0, 40)].map((p) => ({ id: p.id, name: p.name, note: p.note.slice(0, 120), ...(p.id === garment.savedId && { worn: true }) })),
      draping: simProgress > 0 && simProgress < 1,
    };
  };
  const assistant = useAssistant(handlers, assistantState);

  // The workshop's panel shows the textile picker or the 2D editor in its place; the garment picker opens over everything, from the garment's pill, and the settings as a menu under their button.
  const inPanel = picker === "textile";
  // A tab chosen from the top bar leaves the editor and the pickers: the panel shows that tab.
  const openTab = (id: Tab) => {
    selectTab(id);
    setPicker(null);
    setEditorOpen(false);
  };
  const tabLabel = t.tabs[tab] ?? "";
  const { garment: def } = garment;
  // Ma bibliothèque (LibraryModal.tsx), opened from the account's menu.
  const libraryOpen = useLibraryOpen();
  const closeLibrary = useCallback(() => setLibraryOpen(false), []);

  return (
    <main className="relative flex h-dvh w-full flex-col overflow-hidden bg-canvas text-ink md:block">
      {/* ------------------------------------------------------- Top bar */}
      {/* Desktop: floating over the 3D view — the island (the garment's pill and the tabs), the settings and the account. Phone: a plain row. */}
      <header className="z-20 flex shrink-0 items-center gap-3 px-4 py-2.5 md:pointer-events-none md:absolute md:inset-x-6 md:top-6 md:h-14 md:p-0">
        <h1 className="sr-only">Couture</h1>
        {/* Keeps the island clear of the panel, and centred in the window on a wide screen (the settings and the account take as much on the right). */}
        <span className="hidden md:block md:w-[360px] md:shrink-0" aria-hidden />
        <div className="hidden min-w-0 flex-1 justify-center md:flex">
          <div className="pointer-events-auto relative flex min-w-0 items-center gap-1 rounded-full border border-line bg-white/85 p-1.5 shadow-sm backdrop-blur">
            <button
              type="button"
              onClick={() => setPicking(!picking)}
              aria-expanded={picking}
              aria-haspopup="dialog"
              title={t.pick}
              className="flex shrink-0 items-center gap-2.5 rounded-full bg-ink py-1.5 pl-1.5 pr-4 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
            >
              {def.image ? (
                <Image src={def.image} alt="" width={28} height={28} className="size-7 shrink-0 rounded-full bg-canvas object-cover" />
              ) : (
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/15" aria-hidden>
                  <GarmentGlyph garment={def} className="size-4" />
                </span>
              )}
              <span className="max-w-32 truncate xl:max-w-48">{def.name}</span>
              <svg viewBox="0 0 10 10" className={`size-2.5 shrink-0 transition-transform ${picking ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                <path d="M2 4l3 3 3-3" />
              </svg>
            </button>
            <div role="tablist" aria-label={t.workshop} className="hidden min-w-0 overflow-x-auto px-1 [scrollbar-width:none] lg:flex xl:px-1.5">
              {tabs.map(({ id }) => (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={tab === id && !editing && !inPanel}
                  onClick={() => openTab(id)}
                  className="shrink-0 border-b-[1.5px] border-transparent px-2.5 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-muted xl:px-3.5 xl:tracking-[0.14em] transition-colors hover:text-ink aria-selected:border-ink aria-selected:font-semibold aria-selected:text-ink"
                >
                  <span className="relative">
                    {t.tabs[id]}
                    {changedTabs.has(id) && <span className="absolute -right-2 -top-0.5 size-1.5 rounded-full bg-[#c2703d]" title={t.unsaved} />}
                  </span>
                </button>
              ))}
            </div>
            {/* The save button grows out of the island's right end while there is something to save (left to right), and folds back into it once saved. */}
            <div
              inert={!changes.length || sending}
              className={`-ml-1 grid shrink-0 transition-[grid-template-columns,opacity] duration-300 ease-out motion-reduce:transition-none ${changes.length || sending ? "grid-cols-[1fr] opacity-100" : "grid-cols-[0fr] opacity-0"}`}
            >
              <div className="min-w-0 overflow-hidden">
                <div className="ml-1 flex items-center border-l border-line pl-1.5">
                  <button
                    type="button"
                    onClick={askSave}
                    title={`${changes.length > 1 ? t.saveAll : t.save} (${shortcut})`}
                    aria-expanded={asking !== null}
                    aria-busy={sending}
                    className="flex h-9 items-center gap-2 whitespace-nowrap rounded-full bg-[#c2703d] px-3.5 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    {sending && (
                      <svg viewBox="0 0 16 16" className="size-3.5 animate-spin" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                        <circle cx="8" cy="8" r="6" opacity="0.3" />
                        <path d="M14 8a6 6 0 0 0-6-6" strokeLinecap="round" />
                      </svg>
                    )}
                    {t.save}
                    {!sending && <kbd className="hidden font-sans text-[11px] font-medium text-white/75 xl:inline">{shortcut}</kbd>}
                  </button>
                </div>
              </div>
            </div>
            {/* The save menu: the name of a new pattern, and — with several changes — what to save, ticked; Enter saves, Escape or a click elsewhere leaves it. */}
            {asking !== null && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setAsking(null)} aria-hidden />
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (asking.picked.length) saveNow(asking.picked, asking.name, asking.bodyName);
                  }}
                  onKeyDown={(e) => e.key === "Escape" && setAsking(null)}
                  className="absolute right-0 top-full z-40 mt-3 flex w-96 flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-lg"
                >
                  <p className="font-serif text-xl leading-none">{changes.length > 1 ? t.saveAll : changes[0] === "body" ? t.bodyTitle : t.saveTitle}</p>
                  {changes.length > 1 && (
                    <ul className="flex flex-col">
                      {changes.map((c) => (
                        <li key={c} className="border-b border-line last:border-b-0">
                          <label className="flex items-center gap-3 py-2.5 text-sm">
                            <input
                              type="checkbox"
                              checked={asking.picked.includes(c)}
                              onChange={(e) => setAsking({ ...asking, picked: e.target.checked ? [...asking.picked, c] : asking.picked.filter((x) => x !== c) })}
                              className="size-4 accent-ink"
                            />
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="truncate font-semibold">
                                {t.tabs[CHANGE_TAB[c]]}
                                {changeName[c] && <span className="font-normal"> · {changeName[c]}</span>}
                              </span>
                              <span className="text-xs text-muted">{t.savedTo[c]}</span>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                  {/* A new pattern is named first. */}
                  {garment.savesNew && asking.picked.includes("pattern") && (
                    <label className="flex flex-col gap-1.5 text-xs font-semibold">
                      {t.saveName}
                      <input
                        autoFocus
                        value={asking.name}
                        onChange={(e) => setAsking({ ...asking, name: e.target.value })}
                        onFocus={(e) => e.target.select()}
                        maxLength={80}
                        className="h-10 rounded-xl border border-line bg-panel px-3 text-sm font-normal outline-none focus:border-ink"
                      />
                    </label>
                  )}
                  {bodyIsNew && asking.picked.includes("body") && (
                    <label className="flex flex-col gap-1.5 text-xs font-semibold">
                      {t.bodyName}
                      <input
                        autoFocus={!(garment.savesNew && asking.picked.includes("pattern"))}
                        value={asking.bodyName}
                        placeholder={t.newBody}
                        onChange={(e) => setAsking({ ...asking, bodyName: e.target.value })}
                        maxLength={80}
                        className="h-10 rounded-xl border border-line bg-panel px-3 text-sm font-normal outline-none focus:border-ink"
                      />
                    </label>
                  )}
                  <button
                    type="submit"
                    disabled={!asking.picked.length}
                    className="h-10 self-end rounded-full bg-ink px-5 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
                  >
                    {changes.length > 1 ? t.saveSome(asking.picked.length) : t.save}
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
              className="h-11 rounded-full px-4 text-[13px] font-medium text-[#4a443d] transition-colors hover:text-ink aria-expanded:text-ink aria-expanded:underline aria-expanded:underline-offset-4"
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
      {/* Desktop: the whole window, under the floating panel too (while the pattern is edited, the half the 2D editor leaves free). */}
      <section
        className={`relative h-[58dvh] shrink-0 md:absolute md:inset-y-0 md:right-0 md:h-auto ${editing ? "md:left-1/2" : "md:left-0"}`}
        aria-label={t.preview}
      >
        <div className="@container relative size-full">
          {/* While the pattern is edited, the drawing runs under the editor too (to the window's left edge), its middle kept on the half of the window the editor leaves free. */}
          <div ref={viewportRef} className={`absolute inset-0 overflow-hidden ${editing ? "md:-left-full md:right-auto md:w-[300%]" : ""}`} />

          {/* The garment, as a magazine would title it: beside the mannequin, where the view is wide enough. */}
          {ready && !editing && !assistantOpen && (
            <div className="pointer-events-none absolute right-10 top-1/2 hidden w-72 -translate-y-1/2 @4xl:block">
              {def.cut && <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{t.cut(language === "en" ? CUT_LABELS[def.cut] : CUT_LABELS[def.cut].toLowerCase())}</p>}
              <h2 className="mt-3 font-serif text-[72px] leading-[0.92] tracking-tight">{def.name}</h2>
              {def.description && <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-[#4a443d]">{def.description}</p>}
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
                width={fabric.width}
                embroidery={embroidered}
              />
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
                  display={`${cadence} ${t.perMinute} · ${t.gait[gait]}`}
                  ends={[t.slowWalk, t.run]}
                  onChange={setCadence}
                  onDoubleClick={() => setCadence(CADENCE.default)}
                />
              </div>
            )}
            {fitMode && <FitLegend mode={fitMode} />}
            <div className="flex max-w-full flex-wrap items-center justify-center gap-x-6 gap-y-1 rounded-full bg-canvas/70 px-5 py-1 text-xs backdrop-blur">
              {simBackend && (
                <div className="flex items-center gap-4" role="group" aria-label={t.display}>
                  {DISPLAY_MODES.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      title={t.displays[m.key].title}
                      onClick={() => setFitMode(m.id)}
                      aria-pressed={fitMode === m.id}
                      className="border-b-[1.5px] border-transparent py-1.5 font-medium text-muted transition-colors hover:text-ink aria-pressed:border-ink aria-pressed:font-semibold aria-pressed:text-ink"
                    >
                      {t.displays[m.key].label}
                    </button>
                  ))}
                </div>
              )}
              {simBackend && <span className="h-4 w-px bg-line" aria-hidden />}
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

          {/* The way to the assistant while it is closed: bottom right of the view. */}
          {!assistantOpen && (
            <button
              type="button"
              onClick={() => setAssistantOpen(true)}
              className="absolute bottom-4 right-4 z-10 inline-flex h-11 items-center gap-2 rounded-full border border-line bg-panel px-5 text-sm font-medium shadow-sm transition-colors hover:border-ink md:bottom-6 md:right-6"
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
        className={`flex min-h-0 flex-1 flex-col border-line bg-panel md:absolute md:bottom-6 md:left-6 md:z-10 md:flex-none md:overflow-hidden md:rounded-3xl md:border md:shadow-sm ${editing ? "md:top-[104px] md:w-[calc(50%-36px)]" : "md:top-6 md:w-[360px]"}`}
        aria-label={t.workshop}
      >
        {/* The tab and, in its place, the textile picker while a textile is chosen, or the 2D editor while the pattern is edited. */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <SideLayer base shown={!inPanel && !editing}>
          <header className="border-b border-line px-5 pt-3 md:border-0 md:px-7 md:pb-2 md:pt-7">
            {/* Desktop: the tab, titled; the garment and the tabs are in the top bar. */}
            <div className="hidden md:block">
              <p className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{def.name}</p>
              <h2 className="mt-1.5 font-serif text-[40px] leading-none tracking-tight">{tabLabel}</h2>
            </div>
            {/* Phone: what is sewn, above the tabs; the tabs too where the top bar has no room for them. */}
            <div className="lg:hidden">
              <div className="md:hidden">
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
              <EmbroideryPanel viewerRef={viewerRef} ready={ready} onShown={setEmbroidered} onPending={setEmbroideryPending} />
            </div>
          </div>

          <footer className="border-t border-line px-5 py-2.5 text-[11px] leading-relaxed text-muted md:px-7">
            <p>{t.credits}</p>
          </footer>
          </SideLayer>
          <SideLayer shown={picker === "textile"}>
            <TextilePicker
              open={picker === "textile"}
              textiles={textiles}
              current={textile.id}
              colorsById={colorsById}
              onSelect={(id) => {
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
                free={garment.free}
                onFree={garment.setFree}
                onUndo={garment.undo}
                onRedo={garment.redo}
                canUndo={garment.canUndo}
                canRedo={garment.canRedo}
                allowances={cutting.allowances}
                onClose={closeEditor}
              />
            )}
          </SideLayer>
        </div>
      </aside>

      {/* ------------------------------------------- Garment picker (menu) */}
      {/* Opened from the garment's pill: a large menu under the top bar (desktop), the whole screen (phone). */}
      {picking && <div className="fixed inset-0 z-30 hidden bg-canvas/50 md:block" onClick={closePicker} aria-hidden />}
      <div
        inert={!picking}
        role="dialog"
        aria-label={t.pick}
        className={
          picking
            ? "fixed inset-0 z-40 md:absolute md:inset-auto md:left-1/2 md:top-24 md:h-[min(760px,calc(100dvh-120px))] md:w-[min(960px,calc(100%-48px))] md:-translate-x-1/2 md:overflow-hidden md:rounded-3xl md:border md:border-line md:shadow-2xl"
            : "hidden"
        }
      >
        <GarmentPicker
          open={picking}
          current={def.id}
          onSelect={(kind) => {
            garment.setKind(kind);
            setPicking(false);
          }}
          onDraw={(source) => {
            garment.startFree(source);
            setImported(null);
            setEditorOpen(true);
            setPicking(false);
          }}
          onImport={(text, units) => {
            setImported(garment.importFree(text, units));
            setEditorOpen(true);
            setPicking(false);
          }}
          shared={garment.shared}
          onWearShared={(id) => {
            void garment.wearShared(id).catch(() => {});
            setImported(null);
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
          hasDrawing={garment.hasDrawing}
          canCopy={garment.canCopy}
          onClose={closePicker}
        />
      </div>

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

      <LibraryModal
        open={libraryOpen}
        onClose={closeLibrary}
        morph={body.morph}
        targets={body.targets}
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
