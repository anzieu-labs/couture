"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { TorsoFrame } from "@/lib/avatar/bodyMeasures";
import type { BodyMeasurement } from "@/lib/avatar/measure";
import { BELT_STRETCH, validBelts, withBelts } from "@/lib/pattern/belt";
import { withRibBands, type Finish } from "@/lib/pattern/finish";
import { nearestEnds, validClasps } from "@/lib/pattern/clasp";
import type { DescribedPattern, PatternStreamEvent } from "@/app/api/pattern/route";
import { setDrawingProgress } from "@/lib/pattern/drawingProgress";
import { sketchOf } from "@/lib/pattern/describe";
import { bakeFree, copyFree, draftFree, simpleFree, type FreePattern } from "@/lib/pattern/free";
import { importDxf, type DxfImport, type DxfUnits } from "@/lib/pattern/import/dxf";
import { GARMENTS, garmentDef, isWorn, filingOf, WORN, type GarmentDef, type GarmentParams, type Filing } from "@/lib/pattern/garments";
import { gradedClasps, gradedPockets } from "@/lib/pattern/grade";
import { POCKET, POCKET_SIZE, validPockets, withPockets } from "@/lib/pattern/pocket";
import { fastenerDecals, isRow } from "@/lib/pattern/fastener";
import { openPattern, placeShaping, withShaping } from "@/lib/pattern/shaping";
import { seamStages } from "@/lib/pattern/assembly";
import { NO_EDITS, type Belt, type BodyMeasures, type Clasp, type PatternEdits, type Pocket, type Shaping } from "@/lib/pattern/types";
import { patternIssues } from "@/lib/pattern/validate";
import type { Textile } from "@/lib/textiles/catalog";
import { fillingMechanics, type Filling } from "@/lib/textiles/fillings";
import type { GarmentViewer } from "@/lib/viewer/GarmentViewer";
import { currentSketches } from "@/lib/assistant/sketches";
import { messages, tr } from "@/lib/i18n";
import { useLibrary } from "./useLibrary";
import type { ProjectPattern } from "./useMyProjects";
import { useLanguage } from "./useT";

/** What the garment hook tells the user (errors read by the assistant as well), in the three languages. */
const T = messages({
  fr: {
    free: "Patron libre",
    freeShort: "Libre",
    freeNote: "Dessiné à la main : pièces, points, coutures.",
    notReady: "Le mannequin n'est pas encore prêt.",
    cut: "La connexion a été coupée avant la réponse du service de dessin (page ou serveur rechargé, réseau perdu). Le vêtement n'a pas changé : renvoyez la demande.",
    unreachable: "Le service de dessin n'a pas répondu. Réessayez dans un instant.",
    codes: {
      signin: "Connectez-vous pour dessiner un patron avec l'IA.",
      busy: "Trop de demandes à la fois. Réessayez dans une minute.",
      quota: "Vous avez atteint la limite d'IA du jour. Elle revient demain.",
      closed: "L'IA de l'atelier a atteint sa limite du jour. Elle revient demain.",
      toolarge: "La demande est trop longue.",
      budget: "Le budget mensuel du dessin par IA est épuisé : il revient le mois prochain. Les autres façons de dessiner un patron restent là.",
      unreachable: "Le service de dessin n'a pas répondu. Réessayez dans un instant.",
      offtopic: "Décrivez un vêtement, un accessoire ou un objet à coudre : l'atelier ne dessine que cela.",
    } as Record<string, string>,
    gone: "Ce patron n'est plus dans la bibliothèque.",
    garmentNotReady: "Le vêtement n'est pas encore prêt.",
    variant: "variante",
    mine: "ma version",
  },
  en: {
    free: "Free pattern",
    freeShort: "Free",
    freeNote: "Drawn by hand: pieces, points, seams.",
    notReady: "The mannequin is not ready yet.",
    cut: "The connection was cut before the drawing service answered (page or server reloaded, network lost). The garment has not changed: send the request again.",
    unreachable: "The drawing service did not answer. Try again in a moment.",
    codes: {
      signin: "Sign in to draw a pattern with the AI.",
      busy: "Too many requests at once. Try again in a minute.",
      quota: "You have reached today's AI limit. It comes back tomorrow.",
      closed: "The workshop's AI has reached its limit for today. It comes back tomorrow.",
      toolarge: "The request is too long.",
      budget: "The monthly budget for AI drawing is used up: it comes back next month. The other ways to draw a pattern are still there.",
      unreachable: "The drawing service did not answer. Try again in a moment.",
      unsewable: "The pattern drawn could not be sewn. Ask for it again — the drawing changes from one time to the next —, rephrase the description, or start from simple shapes.",
      offtopic: "Describe a garment, an accessory or an object to sew: that is all the workshop draws.",
    },
    gone: "This pattern is no longer in the library.",
    garmentNotReady: "The garment is not ready yet.",
    variant: "variant",
    mine: "my version",
  },
  es: {
    free: "Patrón libre",
    freeShort: "Libre",
    freeNote: "Dibujado a mano: piezas, puntos, costuras.",
    notReady: "El maniquí todavía no está listo.",
    cut: "La conexión se cortó antes de la respuesta del servicio de dibujo (página o servidor recargados, red perdida). La prenda no ha cambiado: vuelve a enviar la solicitud.",
    unreachable: "El servicio de dibujo no ha respondido. Vuelve a intentarlo en un momento.",
    codes: {
      signin: "Inicia sesión para dibujar un patrón con la IA.",
      busy: "Demasiadas solicitudes a la vez. Vuelve a intentarlo dentro de un minuto.",
      quota: "Has alcanzado el límite de IA de hoy. Vuelve mañana.",
      closed: "La IA del taller ha alcanzado su límite de hoy. Vuelve mañana.",
      toolarge: "La solicitud es demasiado larga.",
      budget: "El presupuesto mensual del dibujo con IA se ha agotado: vuelve el mes que viene. Las otras formas de dibujar un patrón siguen ahí.",
      unreachable: "El servicio de dibujo no ha respondido. Vuelve a intentarlo en un momento.",
      unsewable: "El patrón dibujado no se ha podido coser. Vuelve a pedirlo — el dibujo cambia de una vez a otra —, reformula la descripción o parte de formas simples.",
      offtopic: "Describe una prenda, un accesorio o un objeto que coser: el taller solo dibuja eso.",
    },
    gone: "Este patrón ya no está en la biblioteca.",
    garmentNotReady: "La prenda todavía no está lista.",
    variant: "variante",
    mine: "mi versión",
  },
  de: {
    free: "Freies Schnittmuster",
    freeShort: "Frei",
    freeNote: "Von Hand gezeichnet: Teile, Punkte, Nähte.",
    notReady: "Die Puppe ist noch nicht bereit.",
    cut: "Die Verbindung wurde unterbrochen, bevor der Zeichendienst antwortete (Seite oder Server neu geladen, Netzwerk verloren). Das Kleidungsstück hat sich nicht geändert: Senden Sie die Anfrage erneut.",
    unreachable: "Der Zeichendienst hat nicht geantwortet. Versuchen Sie es gleich noch einmal.",
    codes: {
      signin: "Melden Sie sich an, um ein Schnittmuster mit der KI zu zeichnen.",
      busy: "Zu viele Anfragen auf einmal. Versuchen Sie es in einer Minute erneut.",
      quota: "Sie haben das heutige KI-Limit erreicht. Morgen geht es weiter.",
      closed: "Die KI des Ateliers hat ihr Limit für heute erreicht. Morgen geht es weiter.",
      toolarge: "Die Anfrage ist zu lang.",
      budget: "Das Monatsbudget für das KI-Zeichnen ist aufgebraucht: Es ist nächsten Monat wieder da. Die anderen Wege, ein Schnittmuster zu zeichnen, bleiben.",
      unreachable: "Der Zeichendienst hat nicht geantwortet. Versuchen Sie es gleich noch einmal.",
      unsewable: "Das gezeichnete Schnittmuster ließ sich nicht nähen. Fragen Sie erneut — die Zeichnung ändert sich jedes Mal —, formulieren Sie die Beschreibung um oder beginnen Sie mit einfachen Formen.",
      offtopic: "Beschreiben Sie ein Kleidungsstück, ein Accessoire oder ein Objekt zum Nähen: Nur das zeichnet das Atelier.",
    },
    gone: "Dieses Schnittmuster ist nicht mehr in der Bibliothek.",
    garmentNotReady: "Das Kleidungsstück ist noch nicht bereit.",
    variant: "Variante",
    mine: "meine Version",
  },
});

const DRESS_DELAY = 250;
const HISTORY = 100;

/**
 * What the user changed on a drafted pattern: its points moved, and the accessories added
 * (clasps, belts). A drawn pattern (lib/pattern/free.ts) is its drawing: the moves of its points
 * are taken into it as they are made.
 */
interface Changes {
  edits: PatternEdits;
  clasps: readonly Clasp[];
  belts: readonly Belt[];
  /** Patch pockets sewn on (lib/pattern/pocket.ts); none when left out. */
  pockets?: readonly Pocket[];
  /** Darts, pleats and gathers (lib/pattern/shaping.ts); none when left out. */
  shaping?: readonly Shaping[];
  free?: FreePattern;
}

/** Id of the user's own drawing among the garments. */
export const FREE = "free";
const NO_DRAWING: FreePattern = { pieces: [], seams: [], next: 1 };
const NO_PARAMS: GarmentParams = {};

interface History {
  past: Changes[];
  present: Changes;
  future: Changes[];
}

/** A thing that is not worn (lib/pattern/garments.ts OBJECTS) is not turned into a drawing: the pieces of a drawing are put on the body. */
const NOT_DRAWN = "Un objet (coussin, lingette, pochette) ne se retouche pas pièce par pièce : seuls ses réglages se changent.";
const NO_CLASPS: readonly Clasp[] = [];
const NO_BELTS: readonly Belt[] = [];
const NO_POCKETS: readonly Pocket[] = [];
const NO_SHAPING: readonly Shaping[] = [];
/** Where each garment's history starts: the draft as it is, with the accessories the garment comes with. */
const INITIAL = Object.fromEntries(
  GARMENTS.map((g) => [g.id, { past: [], present: { edits: NO_EDITS, clasps: g.clasps ?? NO_CLASPS, belts: g.belts ?? NO_BELTS, ...(g.pockets && { pockets: g.pockets }), ...(g.shaping && { shaping: g.shaping }) }, future: [] }]),
) as Record<string, History>;
INITIAL[FREE] = { past: [], present: { edits: NO_EDITS, clasps: NO_CLASPS, belts: NO_BELTS }, future: [] };

/** Pattern edits and clasps with undo / redo, one history per garment. */
function useEditHistory(kind: string) {
  const [all, setAll] = useState<Partial<Record<string, History>>>({});
  const h = all[kind] ?? INITIAL[kind];
  const update = useCallback(
    (f: (s: History) => History) => setAll((a) => ({ ...a, [kind]: f(a[kind] ?? INITIAL[kind]) })),
    [kind],
  );
  const change = useCallback(
    (next: Partial<Changes>) =>
      update((s) =>
        (next.edits ?? s.present.edits) === s.present.edits &&
        (next.clasps ?? s.present.clasps) === s.present.clasps &&
        (next.belts ?? s.present.belts) === s.present.belts &&
        (next.pockets ?? s.present.pockets) === s.present.pockets &&
        (next.shaping ?? s.present.shaping) === s.present.shaping &&
        (next.free ?? s.present.free) === s.present.free
          ? s
          : { past: [...s.past, s.present].slice(-HISTORY), present: { ...s.present, ...next }, future: [] },
      ),
    [update],
  );
  const commit = useCallback((edits: PatternEdits) => change({ edits }), [change]);
  const commitClasps = useCallback((clasps: readonly Clasp[]) => change({ clasps }), [change]);
  const commitBelts = useCallback((belts: readonly Belt[]) => change({ belts }), [change]);
  const commitPockets = useCallback((pockets: readonly Pocket[]) => change({ pockets }), [change]);
  const commitShaping = useCallback((shaping: readonly Shaping[]) => change({ shaping }), [change]);
  const commitFree = useCallback((free: FreePattern) => change({ free }), [change]);
  /** A drawing changed along with its accessories, as one step to undo. */
  const commitDrawing = useCallback(
    (free: FreePattern, clasps: readonly Clasp[], belts: readonly Belt[], pockets?: readonly Pocket[], shaping?: readonly Shaping[]) => change({ free, clasps, belts, ...(pockets && { pockets }), ...(shaping && { shaping }) }),
    [change],
  );
  /** The pockets put on the garments of the catalogue, by garment (those with any): what the account keeps of them. */
  const pocketsByGarment = useMemo(
    () => Object.fromEntries(Object.entries(all).flatMap(([id, h]) => (id !== FREE && h?.present.pockets?.length ? [[id, h.present.pockets]] : []))) as Record<string, readonly Pocket[]>,
    [all],
  );
  /** Pockets kept on the account put back on the garments of the catalogue (a new start of their histories). */
  const seedPockets = useCallback(
    (told: Record<string, readonly Pocket[]>) =>
      setAll((a) => ({ ...a, ...Object.fromEntries(Object.entries(told).filter(([id]) => INITIAL[id] && id !== FREE).map(([id, pockets]) => [id, { past: [], present: { ...(a[id] ?? INITIAL[id]).present, pockets }, future: [] }])) })),
    [],
  );
  /** A garment's history started afresh from `present` (a new drawing). */
  const restart = useCallback((key: string, present: Changes) => setAll((a) => ({ ...a, [key]: { past: [], present, future: [] } })), []);
  const undo = useCallback(
    () => update((s) => (s.past.length ? { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present, ...s.future] } : s)),
    [update],
  );
  const redo = useCallback(
    () => update((s) => (s.future.length ? { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1) } : s)),
    [update],
  );
  return { edits: h.present.edits, clasps: h.present.clasps, belts: h.present.belts, pockets: h.present.pockets ?? NO_POCKETS, commitPockets, shaping: h.present.shaping ?? NO_SHAPING, commitShaping, drawingShaping: all[FREE]?.present.shaping ?? NO_SHAPING, free: h.present.free, drawing: all[FREE]?.present.free, drawingClasps: all[FREE]?.present.clasps ?? NO_CLASPS, drawingBelts: all[FREE]?.present.belts ?? NO_BELTS, drawingPockets: all[FREE]?.present.pockets ?? NO_POCKETS, pocketsByGarment, seedPockets, commit, commitClasps, commitBelts, commitFree, commitDrawing, restart, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}

/** Darts, pleats and gathers as a project or the library kept them: those that read as such. */
function readShaping(v: unknown): Shaping[] {
  if (!Array.isArray(v)) return [];
  const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
  return v.filter((s): s is Shaping => {
    if (!s || typeof s.piece !== "string" || typeof s.edge !== "string") return false;
    if (s.kind === "gather") return num(s.from) && num(s.to);
    return (s.kind === "dart" || s.kind === "pleat") && num(s.t) && num(s.width) && num(s.length) && (s.press === 1 || s.press === -1);
  });
}

/** Each dart, pleat and gather where it lies on every piece (a drawing made of a garment has no twins: the copies are its own). */
const explicitShaping = (pattern: Parameters<typeof placeShaping>[0], list: readonly Shaping[]): Shaping[] =>
  placeShaping(pattern, list).map((p) => {
    const { source, ...s } = p;
    void source;
    return s as Shaping;
  });

/** Whether a garment of the catalogue is saved with a pattern (it is worn) rather than kept with the workshop on its own (a thing not worn). */
export const keptWithPattern = (id: string) => {
  const def = GARMENTS.find((g) => g.id === id);
  return !!def && isWorn(def);
};

/**
 * Whether a garment of the catalogue is not as it comes: a cut setting changed, a point moved, a clasp, a
 * belt or a pocket put on or taken off. A thing that is not worn is never: it is kept on its own.
 */
function changedFromCatalogue(id: string, params: GarmentParams | undefined, h: { edits: PatternEdits; clasps: readonly Clasp[]; belts: readonly Belt[]; pockets: readonly Pocket[]; shaping: readonly Shaping[] }) {
  const def = GARMENTS.find((g) => g.id === id);
  if (!def || !isWorn(def)) return false;
  if (Object.keys(h.edits).length) return true;
  if (h.clasps !== (def.clasps ?? NO_CLASPS) || h.belts !== (def.belts ?? NO_BELTS) || h.pockets !== (def.pockets ?? NO_POCKETS) || h.shaping !== (def.shaping ?? NO_SHAPING)) return true;
  return !!params && def.params.some((spec) => (params[spec.key] ?? def.defaults[spec.key]) !== def.defaults[spec.key]);
}

/** Pattern drafted from the measured body (+ edits), then sewn & draped with the textile's mechanics. */
export function useGarment(
  viewerRef: RefObject<GarmentViewer | null>,
  ready: boolean,
  measurements: BodyMeasurement | null,
  textile: Textile,
  /** What a thing that is not worn is filled with (lib/textiles/fillings.ts): its mechanics, as the textile's. */
  filling: Filling,
  /** How the free edges are finished (the cutting's: lib/pattern/finish.ts): a rib band is sewn on as a piece of its own. */
  finishes: readonly Finish[] | undefined,
) {
  const language = useLanguage();
  // The garment's id (lib/pattern/garments.ts): a style in one of its cuts.
  const [kind, setKind] = useState(GARMENTS[0].id);
  const [allParams, setAllParams] = useState<Record<string, GarmentParams>>(() => Object.fromEntries(GARMENTS.map((g) => [g.id, g.defaults])));
  const [measures, setMeasures] = useState<BodyMeasures | null>(null);
  const edited = useEditHistory(kind);
  // The pockets and the closures a garment comes with follow the pattern down on a child's body; once changed, they are where they were put.
  const history = useMemo(() => {
    const def = GARMENTS.find((g) => g.id === kind);
    if (!def || !measures) return edited;
    return {
      ...edited,
      ...(def.pockets && edited.pockets === def.pockets && { pockets: gradedPockets(def.pockets, measures) }),
      ...(def.clasps && edited.clasps === def.clasps && { clasps: gradedClasps(def.clasps, measures) }),
    };
  }, [edited, kind, measures]);
  // The user's own drawing as a garment: drafted from the drawing, not from the body.
  const drawing = history.drawing;
  // The saved pattern (hooks/useLibrary.ts) the drawing is: `own`, the one it is saved to as it
  // changes; else a copy of it being worn, whose first change is saved as a variant.
  const library = useLibrary();
  type Kept = { name: string; note: string; free: FreePattern; clasps: readonly Clasp[]; belts: readonly Belt[]; pockets?: readonly Pocket[]; shaping?: readonly Shaping[]; shelf?: Filing };
  const [entry, setEntry] = useState<{ id: string; own: boolean } | null>(null);
  const saved: Kept | undefined = entry ? library.patterns.find((p) => p.id === entry.id) : undefined;
  const { drawingClasps, drawingBelts, drawingPockets, drawingShaping } = history;
  const { add: saveNew, update: saveOver } = library;
  // A drawing not kept yet (drawn by the assistant, retouched from the catalogue, imported): its name and note until it is saved.
  const [unsaved, setUnsaved] = useState<{ name: string; note: string; shelf?: Filing } | null>(null);
  // Nothing of a pattern is kept on its own: it is saved to the library when the user says so (save, below).
  // What makes the pattern: a drawing with its clasps, belts and pockets; a garment of the catalogue with its
  // cut settings, the points moved, and the clasps, belts and pockets put on — all of it saved together.
  // A thing that is not worn (cushion, pouch) is not a drawing: its settings and pockets stay kept with the
  // workshop, on their own (Studio).
  // Changed since: a drawing that is not what the library holds (the library holds the history's very
  // arrays: that is how a drawing is told unchanged), or a garment of the catalogue not as it comes.
  const dirty =
    kind === FREE
      ? !!drawing && (!saved || saved.free !== drawing || saved.clasps !== drawingClasps || saved.belts !== drawingBelts || (saved.pockets ?? NO_POCKETS) !== drawingPockets || (saved.shaping ?? NO_SHAPING) !== drawingShaping)
      : changedFromCatalogue(kind, allParams[kind], edited);
  const freeDef = useMemo(
    (): GarmentDef => ({
      id: FREE,
      style: FREE,
      cut: "homme",
      kind: "tshirt",
      features: WORN,
      name: saved?.name ?? unsaved?.name ?? T[language].free,
      short: T[language].freeShort,
      description: saved?.note || unsaved?.note || T[language].freeNote,
      image: "",
      params: [],
      defaults: NO_PARAMS,
      draft: (_m, _p, edits) => draftFree(drawing ?? NO_DRAWING, edits),
    }),
    [drawing, saved?.name, saved?.note, unsaved?.name, unsaved?.note, language],
  );
  const garment = kind === FREE ? freeDef : garmentDef(kind);
  const params = allParams[kind] ?? NO_PARAMS;
  const setParams = useCallback((p: GarmentParams) => setAllParams((a) => ({ ...a, [kind]: p })), [kind]);
  const torso = useRef<TorsoFrame | null>(null);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer || !measurements) return;
    const inputs = viewer.patternInputs(measurements);
    if (!inputs) return;
    torso.current = inputs.torso;
    setMeasures(inputs.measures);
  }, [ready, measurements, viewerRef]);

  // What is sewn in 3D: the draft with its clasps and belts. Its pockets are drawn on it, not sewn (lib/pattern/pocket.ts withoutPatches).
  const stitched = useMemo(() => {
    if (!measures) return null;
    const drafted = garment.draft(measures, params, history.edits);
    // The accessories the user added, those that still hold on the pattern as it is now.
    const clasps = validClasps(drafted, history.clasps);
    // Its darts, pleats and gathers placed on it: drawn on the pieces, cut open where they are when it is sewn (below).
    // Its rib bands, pieces of their own sewn on its free edges (CLO 3D's way).
    return withRibBands(withShaping(withBelts(clasps.length ? { ...drafted, clasps } : drafted, history.belts), history.shaping), finishes);
  }, [garment, measures, params, history.edits, history.clasps, history.belts, history.shaping, finishes]);
  // The pattern with its pockets: what is edited, cut and exported.
  const pattern = useMemo(() => stitched && withPockets(stitched, history.pockets), [stitched, history.pockets]);
  const issues = useMemo(() => (stitched ? patternIssues(stitched) : []), [stitched]);
  // The 3D keeps the last pattern that can be meshed.
  const [sewn, setSewn] = useState(stitched);
  if (stitched !== sewn && issues.length === 0) setSewn(stitched);
  // "Monter pas à pas": the garment sewn with the seams of the first steps of its assembly only
  // (lib/pattern/assembly.ts seamStages), one step more each time; null: all of them. Over as
  // soon as the pattern changes.
  // Told with its pockets, so that the steps bear the numbers of the printed sewing order.
  const stages = useMemo(() => (sewn ? seamStages(withPockets(sewn, history.pockets)) : []), [sewn, history.pockets]);
  const [montage, setMontage] = useState<{ step: number; of: typeof sewn } | null>(null);
  const montageStep = montage && montage.of === sewn && montage.step < stages.length ? montage.step : null;
  const setMontageStep = useCallback((step: number | null) => setMontage(step === null ? null : { step, of: sewn }), [sewn]);
  const dressed = useMemo(() => {
    if (!sewn || montageStep === null) return sewn;
    const kept = new Set(stages.slice(0, montageStep + 1).flatMap((stage) => stage.seams.map((seam) => seam.id)));
    // A rib band (lib/pattern/finish.ts withRibBands) is told as a finish, not a seam: it stays sewn on.
    const bands = new Set(sewn.pieces.filter((p) => p.finish).map((p) => p.id));
    return { ...sewn, seams: sewn.seams.filter((seam) => kept.has(seam.id) || bands.has(seam.a.piece)) };
  }, [sewn, stages, montageStep]);
  // The pockets drawn on it: those that lie on its pieces.
  const shownPockets = useMemo(() => (sewn ? validPockets(sewn, history.pockets) : []), [sewn, history.pockets]);
  useEffect(() => {
    if (ready) viewerRef.current?.setPockets(shownPockets);
  }, [ready, viewerRef, shownPockets]);
  // Its buttons and zips, drawn on it where they are sewn (its clasps are those that hold on it).
  const shownFasteners = useMemo(() => (sewn ? fastenerDecals(sewn) : null), [sewn]);
  useEffect(() => {
    if (ready && shownFasteners) viewerRef.current?.setFasteners(shownFasteners);
  }, [ready, viewerRef, shownFasteners]);

  // The same garment sewn and draped again from the start, when asked (the count of the times it was).
  const [stitching, setStitching] = useState(0);
  const resew = useCallback(() => setStitching((n) => n + 1), []);
  // Only the mechanical properties matter here: re-sew on textile changes, not colours.
  const { weight, bending, stretch, thickness, friction } = textile;
  const { stuffingStiffness, stuffingWeight } = fillingMechanics(filling);
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!ready || !viewer || !dressed || !torso.current) return;
    const timer = setTimeout(() => {
      // Sewn opened at its darts and pleats, their legs sewn together (lib/pattern/shaping.ts).
      // Its free edges finished as on the whole garment, also while it is sewn step by step.
      const opened = openPattern(dressed);
      viewer.dress(opened, torso.current!, {
        density: weight / 1000,
        bending,
        stretchWarp: stretch.warp,
        stretchWeft: stretch.weft,
        thickness: thickness / 1000,
        friction,
        stuffingStiffness,
        stuffingWeight,
      }, dressed === sewn || !sewn ? opened : openPattern(sewn));
    }, DRESS_DELAY);
    return () => clearTimeout(timer);
  }, [ready, dressed, sewn, weight, bending, stretch, thickness, friction, stuffingStiffness, stuffingWeight, viewerRef, stitching]);

  /**
   * A new drawing, and the garment worn becomes it: from simple shapes, or as a copy of the
   * garment worn as it is (its edits, clasps and belts with it).
   */
  const startFree = (source: "simple" | "copy") => {
    if (!measures) return;
    const worn = garment.draft(measures, params, history.edits);
    // A thing that is not worn is not copied: the pieces of a drawing are put on the body.
    const copy = source === "copy" && kind !== FREE && isWorn(garment);
    history.restart(FREE, {
      edits: NO_EDITS,
      clasps: copy ? history.clasps : NO_CLASPS,
      belts: copy ? history.belts : NO_BELTS,
      // Each dart, pleat and gather where it lies (a copy's twin pieces are pieces of their own).
      shaping: copy ? explicitShaping(withBelts(worn, history.belts), history.shaping) : NO_SHAPING,
      free: copy ? copyFree(worn, measures) : simpleFree(measures),
    });
    setEntry(null);
    setUnsaved(copy ? { name: `${garment.name} · ${T[language].mine}`, note: garment.description, shelf: filingOf(garment.cut) } : null);
    setKind(FREE);
  };
  /**
   * A new drawing read from a DXF file (lib/pattern/import/dxf.ts), and the garment worn becomes
   * it; returns what was read, or throws with a message for the user when nothing can be.
   */
  const importFree = (text: string, units: DxfUnits): DxfImport => {
    if (!measures) throw new Error(tr(T).notReady);
    const read = importDxf(text, units, measures);
    history.restart(FREE, { edits: NO_EDITS, clasps: NO_CLASPS, belts: NO_BELTS, free: read.free });
    setEntry(null);
    setUnsaved(null);
    setKind(FREE);
    return read;
  };
  /**
   * A new drawing made from a description by a language model (app/api/pattern/route.ts), and
   * the garment worn becomes it; resolves with what was drawn, or rejects with a message for
   * the user.
   */
  const askPattern = async (request: object): Promise<DescribedPattern> => {
    // The sketches the user sent the assistant with their request, drawn from as well (lib/assistant/sketches.ts).
    const sketches = currentSketches();
    const response = await fetch("/api/pattern", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...request, ...(sketches.length && { images: sketches }) }) }).catch(() => null);
    // The answer takes up to a minute and a half to come: a connection cut meanwhile (the page or
    // the server reloaded, the network lost) is not the service failing — told apart, to be asked again.
    if (!response) throw new Error(tr(T).cut);
    const failed = (e: { error?: string; code?: string } | null) => new Error((e?.code && tr(T).codes[e.code]) || e?.error || tr(T).unreachable);
    // Refused before drawing (signed out, over the allowance, not about sewing): a JSON answer.
    if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("ndjson")) throw failed(await response.json().catch(() => null));
    // Then the drawing, line by line (PatternStreamEvent): the pieces as they come, shown by the assistant, then the pattern.
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "", last: PatternStreamEvent | null = null;
    try {
      for (;;) {
        const { value, done } = await reader.read().catch(() => ({ value: undefined, done: true }));
        rest += value ?? "";
        const lines = rest.split("\n");
        rest = done ? "" : lines.pop()!;
        for (const line of lines) {
          if (!line.trim()) continue;
          // A line cut short by a dropped connection does not parse: skipped, the cut is told below.
          let event: PatternStreamEvent;
          try {
            event = JSON.parse(line) as PatternStreamEvent;
          } catch {
            continue;
          }
          if (event.type === "pieces") setDrawingProgress({ pieces: event.pieces, attempt: event.attempt });
          else last = event;
        }
        if (done) break;
      }
    } finally {
      setDrawingProgress(null);
    }
    if (!last) throw new Error(tr(T).cut);
    if (last.type === "error") throw failed(last);
    return last;
  };
  const describeFree = async (description: string, shelf: Filing): Promise<DescribedPattern> => {
    if (!measures) throw new Error(tr(T).notReady);
    const drawn = await askPattern({ description, measures, shelf });
    const clasps = drawn.clasps ?? [], belts = drawn.belts ?? [];
    history.restart(FREE, { edits: NO_EDITS, clasps, belts, free: drawn.free });
    keep({ name: drawn.name, note: drawn.note, free: drawn.free, clasps, belts, shelf });
    setKind(FREE);
    return drawn;
  };
  /** A model just drawn: worn, not kept yet — kept in the person's own patterns when they save it. */
  const keep = (kept: Kept) => {
    setEntry(null);
    setUnsaved({ name: kept.name, note: kept.note, shelf: kept.shelf });
  };
  /** A pattern of the library worn: a copy of it (`own`: the pattern itself, taken up where it was left). */
  const wearSaved = (id: string, own = false) => {
    const kept = library.patterns.find((p) => p.id === id);
    if (!kept) throw new Error(tr(T).gone);
    history.restart(FREE, { edits: NO_EDITS, clasps: kept.clasps, belts: kept.belts, pockets: kept.pockets ?? NO_POCKETS, shaping: kept.shaping ?? NO_SHAPING, free: kept.free });
    setEntry({ id, own });
    setKind(FREE);
    return { name: kept.name, note: kept.note, pieces: kept.free.pieces.map((p) => p.name) };
  };
  const forgetSaved = (id: string) => {
    if (entry?.id === id) setEntry(null);
    library.remove(id);
  };

  // ---- The garment worn, changed (the assistant's retouches): whatever it is, it is changed as
  // a drawing — its own when it is one (a step to undo), a copy of it when it is of the catalogue.
  /** `shelf`: the shelf of the model picker it is on, which what is made of it stays on. */
  type Worn = { free: FreePattern; clasps: readonly Clasp[]; belts: readonly Belt[]; pockets?: readonly Pocket[]; shaping?: readonly Shaping[]; own: boolean; name: string; shelf: Filing };
  /** A model to start from, told by its id: a saved pattern of the library, or a garment of the catalogue as it is set — as a drawing, whatever is being worn. */
  const modelDrawing = async (id: string): Promise<Worn | null> => {
    if (!measures) throw new Error(tr(T).notReady);
    const kept = library.patterns.find((p) => p.id === id);
    if (kept) return { free: kept.free, clasps: kept.clasps, belts: kept.belts, pockets: kept.pockets, shaping: kept.shaping, own: false, name: `${kept.name} · variante`, shelf: filingOf(kept.shelf) };
    const def = GARMENTS.find((g) => g.id === id);
    if (!def) return null;
    if (!isWorn(def)) throw new Error(NOT_DRAWN);
    const drafted = def.draft(measures, allParams[id] ?? def.defaults, NO_EDITS), belts = def.belts ?? NO_BELTS;
    return { free: copyFree(drafted, measures), clasps: gradedClasps(def.clasps ?? NO_CLASPS, measures), belts, pockets: gradedPockets(def.pockets ?? NO_POCKETS, measures), shaping: explicitShaping(withBelts(drafted, belts), def.shaping ?? NO_SHAPING), own: false, name: `${def.name} retouché`, shelf: filingOf(def.cut) };
  };
  const wornDrawing = (): Worn => {
    if (!measures) throw new Error(tr(T).notReady);
    if (!isWorn(garment)) throw new Error(NOT_DRAWN);
    // The pockets go with the copy, where they were: its heights are counted from the shoulder line (free.ts copyFree).
    const down = garment.kind === "skirt" || garment.kind === "trousers" ? measures.hpsToWaist : 0;
    if (kind !== FREE) {
      const worn = garment.draft(measures, params, history.edits);
      return { free: copyFree(worn, measures), clasps: history.clasps, belts: history.belts, pockets: history.pockets.map((p) => ({ ...p, at: [p.at[0], p.at[1] - down] as [number, number] })), shaping: explicitShaping(withBelts(worn, history.belts), history.shaping), own: false, name: `${garment.name} retouché`, shelf: filingOf(garment.cut) };
    }
    if (!drawing) throw new Error("Il n'y a pas de patron à retoucher.");
    return { free: drawing, clasps: history.clasps, belts: history.belts, pockets: history.pockets, shaping: history.shaping, own: true, name: garment.name, shelf: filingOf(saved?.shelf) };
  };
  const putOn = (worn: Worn, free: FreePattern, clasps: readonly Clasp[], belts: readonly Belt[], note: string) => {
    // Its pockets stay on: those whose piece is gone fall off (pocket.ts validPockets).
    const pockets = [...(worn.pockets ?? NO_POCKETS)];
    // Its darts, pleats and gathers too: those whose edge is gone fall off (shaping.ts placeShaping).
    const shaping = [...(worn.shaping ?? NO_SHAPING)];
    if (worn.own) return history.commitDrawing(free, clasps, belts, pockets, shaping);
    // A garment of the catalogue retouched: a drawing from now on, kept in the library under its name.
    const own = { clasps: [...clasps], belts: [...belts], pockets, shaping };
    history.restart(FREE, { edits: NO_EDITS, ...own, free });
    setEntry(null);
    setUnsaved({ name: worn.name, note, shelf: worn.shelf });
    setKind(FREE);
  };
  /** Whether saving makes a new pattern of the library (it asks for a name) rather than bringing one up to date. */
  const savesNew = !(kind === FREE && entry?.own && library.patterns.some((p) => p.id === entry.id));
  /** The name a new pattern is offered. */
  const saveName = kind !== FREE ? `${garment.name} · ${T[language].mine}` : saved ? (entry?.own ? saved.name : `${saved.name} · ${T[language].variant}`) : (unsaved?.name ?? T[language].free);
  /**
   * The garment worn kept in the user's library, as they asked: the pattern it is brought up to date,
   * or a new one under `name` (a copy of a pattern, a drawing not kept yet, a garment of the catalogue retouched — a drawing from then on).
   * `asNew`: a new pattern even when the one worn is one's own (an edited pattern, kept under another name); `preview`: its picture.
   */
  const save = (name?: string, asNew = false, preview?: string) => {
    const named = name?.trim() || saveName;
    if (kind !== FREE) {
      const worn = wornDrawing();
      const own = { clasps: [...worn.clasps], belts: [...worn.belts], pockets: [...(worn.pockets ?? NO_POCKETS)], shaping: [...(worn.shaping ?? NO_SHAPING)] };
      history.restart(FREE, { edits: NO_EDITS, ...own, free: worn.free });
      setEntry({ id: saveNew({ name: named, note: garment.description, free: worn.free, shelf: worn.shelf, preview, ...own }), own: true });
      setUnsaved(null);
      // The garment of the catalogue is as it comes again: what was made of it is the pattern saved, worn now.
      history.restart(kind, INITIAL[kind].present);
      setAllParams((a) => ({ ...a, [kind]: garment.defaults }));
      setKind(FREE);
      return;
    }
    if (!drawing) return;
    const now = { free: drawing, clasps: drawingClasps as Clasp[], belts: drawingBelts as Belt[], pockets: drawingPockets as Pocket[], shaping: drawingShaping as Shaping[] };
    if (!savesNew && entry && !asNew) return saveOver(entry.id, { ...now, ...(preview && { preview }) });
    setEntry({ id: saveNew({ name: named, note: saved?.note ?? unsaved?.note ?? "", shelf: saved?.shelf ?? unsaved?.shelf, preview, ...now }), own: true });
    setUnsaved(null);
  };
  /** Pieces taken off the garment worn, told by their id or their name, with their seams and what was fastened to them. */
  const removePieces = (told: readonly string[]) => {
    const worn = wornDrawing();
    const wanted = new Set(told.map((t) => t.trim().toLowerCase()));
    const gone = worn.free.pieces.filter((p) => wanted.has(p.id.toLowerCase()) || wanted.has(p.name.toLowerCase()));
    const names = (pieces: readonly { name: string }[]) => pieces.map((p) => p.name);
    if (!gone.length) throw new Error(`Aucune pièce de ce nom. Pièces du vêtement : ${worn.free.pieces.map((p) => `${p.id} (${p.name})`).join(", ")}.`);
    if (gone.length === worn.free.pieces.length) throw new Error("Un vêtement garde au moins une pièce.");
    const off = new Set(gone.map((p) => p.id));
    const free = { ...worn.free, pieces: worn.free.pieces.filter((p) => !off.has(p.id)), seams: worn.free.seams.filter((s) => !off.has(s.a.piece) && !off.has(s.b.piece)) };
    putOn(worn, free, worn.clasps.filter((c) => !off.has(c.a.piece) && !off.has(c.b.piece)), worn.belts.filter((b) => !off.has(b.piece)), `${garment.name}, sans ${[...new Set(names(gone).map((n) => n.replace(/ \d+$/, "").toLowerCase()))].join(" ni ")}.`);
    return { removed: names(gone), left: names(free.pieces) };
  };
  // ---- Accessories put on by the assistant: as the 2D editor's tools do, told by edges.
  const edgesOf = () => (pattern?.pieces ?? []).map((p) => `${p.id} : ${p.edges.map((e) => e.id).join(", ")}`).join(" ; ");
  /** A clasp between two points of the garment, each told by how far along an edge it is (0: its start, 1: its end). */
  const addClasp = (a: { piece: string; edge: string; t: number }, b: { piece: string; edge: string; t: number }) => {
    if (!pattern) throw new Error(tr(T).garmentNotReady);
    const at = (p: typeof a) => ({ piece: p.piece, edge: p.edge, t: Math.min(1, Math.max(0, p.t)), offset: [0, 0] as [number, number] });
    const clasp = nearestEnds(pattern, { a: at(a), b: at(b) });
    if (!validClasps(pattern, [clasp]).length) throw new Error(`Ce fermoir ne tient pas : il relie deux points de bords du vêtement, à deux endroits différents. Bords : ${edgesOf()}.`);
    history.commitClasps([...history.clasps, clasp]);
    return { clasp: { a: { piece: clasp.a.piece, edge: clasp.a.edge, t: clasp.a.t }, b: { piece: clasp.b.piece, edge: clasp.b.edge, t: clasp.b.t } }, clasps: history.clasps.length + 1 };
  };
  /** A belt along a free edge, all the way round the garment; it takes the place of one already there. */
  const addBelt = (piece: string, edge: string, stretch = BELT_STRETCH.initial) => {
    if (!pattern) throw new Error(tr(T).garmentNotReady);
    const belt: Belt = { piece, edge, stretch: Math.min(BELT_STRETCH.max, Math.max(BELT_STRETCH.min, stretch)) };
    const [put] = validBelts(pattern, [belt]);
    if (!put) throw new Error(`Une ceinture suit un bord libre (non cousu) qui fait le tour du vêtement : une taille, un ourlet. Bords : ${edgesOf()}.`);
    const round = new Set(put.ring.map((r) => `${r.piece}/${r.edge}`));
    history.commitBelts([...history.belts.filter((b) => !round.has(`${b.piece}/${b.edge}`)), belt]);
    return { belt, along: put.ring.map((r) => `${r.piece}/${r.edge}`) };
  };
  /** A patch pocket on a piece, told by the middle of its opening in the piece's coordinates (cm); it must lie whole on the piece. */
  const addPocket = (piece: string, x: number, y: number, width: number = POCKET.width, height: number = POCKET.height) => {
    if (!pattern) throw new Error(tr(T).garmentNotReady);
    const size = (v: number) => Math.min(POCKET_SIZE.max, Math.max(POCKET_SIZE.min, v));
    const pocket: Pocket = { piece, at: [x, y], width: size(width), height: size(height) };
    const host = pattern.pieces.find((p) => p.id === piece);
    if (!host || host.patch) throw new Error(`Une poche se coud sur une pièce du vêtement (pas sur une autre poche). Pièces : ${pattern.pieces.filter((p) => !p.patch).map((p) => `${p.id} (${p.name})`).join(", ")}.`);
    if (!validPockets(pattern, [pocket]).length) {
      const pts = host.edges.flatMap((e) => e.pts), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      throw new Error(`La poche (${pocket.width} × ${pocket.height} cm, ouverture au milieu en x = ${x}, y = ${y}, elle descend de là) ne tient pas entière sur ${host.name} : la pièce va de x = ${Math.round(Math.min(...xs))} à ${Math.round(Math.max(...xs))} et de y = ${Math.round(Math.min(...ys))} à ${Math.round(Math.max(...ys))} (en cm, y vers le haut).`);
    }
    history.commitPockets([...history.pockets, pocket]);
    return { pocket, pockets: history.pockets.length + 1 };
  };
  /** Every clasp, every belt, every pocket — any of them — taken off. */
  const removeAccessories = (what: { clasps?: boolean; belts?: boolean; pockets?: boolean }) => {
    const removed = { clasps: what.clasps ? history.clasps.length : 0, belts: what.belts ? history.belts.length : 0, pockets: what.pockets ? history.pockets.length : 0 };
    if (removed.clasps) history.commitClasps([]);
    if (removed.belts) history.commitBelts([]);
    if (removed.pockets) history.commitPockets([]);
    return removed;
  };
  /**
   * The garment worn redrawn by the pattern model with a change (app/api/pattern/route.ts, its
   * `base`). What the model gives back unchanged is kept as it was drawn here — its curves to
   * the point, the way its seams were sewn — and not as the model retold it.
   */
  const reshape = async (change: string, from?: string, filed?: Filing): Promise<DescribedPattern> => {
    // `from`: another model than the garment worn to start from (modelDrawing) — the result is then a new pattern of the library.
    const worn = (from !== undefined && (await modelDrawing(from))) || wornDrawing();
    // Drawn from another model or from a garment of the catalogue, it is a garment of its own (`asNew`), not
    // kept until saved; a drawing being worked on is retouched as it is.
    const fresh = from !== undefined || !worn.own;
    // A garment of its own is filed where the assistant says; a retouch stays on the shelf of what it retouches.
    const shelf = (fresh && filed) || worn.shelf;
    // The pattern maker is told the clasps, not the rows of buttons, snaps and zips: those stay as they are, on what is left of their pieces.
    const rows = worn.clasps.filter(isRow);
    const drawn = await askPattern({ description: change, measures, base: sketchOf(worn.free, worn.belts, worn.clasps.filter((c) => !isRow(c)), worn.name, ""), ...(fresh && { asNew: true, shelf }) });
    const kept = new Set(drawn.unchanged ?? []);
    const sides = (s: FreePattern["seams"][number]) => [`${s.a.piece}/${s.a.edge}`, `${s.b.piece}/${s.b.edge}`].sort().join(" ");
    const sewn = new Map(worn.free.seams.map((s) => [sides(s), s.reverse]));
    const free: FreePattern = {
      next: worn.free.next,
      pieces: drawn.free.pieces.map((p) => (kept.has(p.id) && worn.free.pieces.find((w) => w.id === p.id)) || p),
      seams: drawn.free.seams.map((s) => (kept.has(s.a.piece) && kept.has(s.b.piece) && sewn.has(sides(s)) ? { ...s, reverse: sewn.get(sides(s))! } : s)),
    };
    // Started from another model: a garment of its own, under the name the pattern maker gave it.
    putOn(fresh && drawn.name ? { ...worn, name: drawn.name, shelf } : worn, free, [...(drawn.clasps ?? NO_CLASPS), ...rows], drawn.belts ?? NO_BELTS, drawn.note);
    return { ...drawn, free };
  };
  /**
   * A garment of the catalogue worn (the one worn, when none is told) with some of its settings
   * changed — each kept within what its slider allows, 0 where a length is worked out from the
   * body. Returns the garment's name and the settings as taken; throws, with a message, when
   * there is no such garment or setting.
   */
  const wear = (id: string | undefined, changes: readonly { key: string; value: number }[]) => {
    const target = id ?? kind;
    const def = GARMENTS.find((g) => g.id === target);
    if (!def) throw new Error(target === FREE ? "Le vêtement porté est un patron dessiné : il n'a pas de réglages, seulement des points (éditeur 2D)." : "Ce vêtement n'est pas au catalogue.");
    const next = { ...(allParams[target] ?? def.defaults) };
    const unknown: string[] = [];
    for (const { key, value } of changes) {
      const spec = def.params.find((s) => s.key === key);
      if (!spec) unknown.push(key);
      else next[key] = spec.auto && value <= 0 ? 0 : Math.min(spec.max, Math.max(spec.min, value));
    }
    if (unknown.length) throw new Error(`Réglage inconnu pour ${def.name} : ${unknown.join(", ")}. Réglages : ${def.params.map((s) => s.key).join(", ")}.`);
    setAllParams((a) => ({ ...a, [target]: next }));
    setKind(target);
    return { name: def.name, cut: def.cut, params: next };
  };
  /** The garment worn and the settings of every garment as they were left (Studio's memory): what is not of the catalogue any more is left out. */
  /** The pattern worn as a project keeps it (hooks/useMyProjects.ts): a garment of the catalogue as set, or the drawing (its darts and the like only when it has any: a project kept before there were any is not told changed). */
  const patternState = (): ProjectPattern =>
    kind === FREE
      ? { kind: FREE, edits: NO_EDITS, clasps: drawingClasps, belts: drawingBelts, pockets: drawingPockets, ...(drawingShaping.length && { shaping: drawingShaping }), free: drawing ?? NO_DRAWING, name: saved?.name ?? unsaved?.name, note: saved?.note ?? unsaved?.note, shelf: saved?.shelf ?? unsaved?.shelf }
      : { kind, params: allParams[kind] ?? garment.defaults, edits: history.edits, clasps: history.clasps, belts: history.belts, pockets: history.pockets, ...(history.shaping.length && { shaping: history.shaping }) };
  /** A project's pattern put on: worn as it was saved (an unknown garment of the catalogue: left as it is). */
  const loadPattern = (p: ProjectPattern) => {
    const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
    if (p.kind === FREE) {
      if (!p.free || !Array.isArray(p.free.pieces) || !p.free.pieces.length) return;
      history.restart(FREE, { edits: NO_EDITS, clasps: list<Clasp>(p.clasps), belts: list<Belt>(p.belts), pockets: list<Pocket>(p.pockets), shaping: readShaping(p.shaping), free: p.free });
      setEntry(null);
      setUnsaved({ name: p.name ?? T[language].free, note: p.note ?? "", shelf: p.shelf });
      setKind(FREE);
      return;
    }
    const def = GARMENTS.find((g) => g.id === p.kind);
    if (!def) return;
    const params = { ...def.defaults };
    for (const spec of def.params) {
      const v = p.params?.[spec.key];
      if (typeof v === "number" && Number.isFinite(v)) params[spec.key] = spec.auto && v <= 0 ? 0 : Math.min(spec.max, Math.max(spec.min, v));
    }
    history.restart(def.id, { edits: p.edits && typeof p.edits === "object" ? p.edits : NO_EDITS, clasps: list<Clasp>(p.clasps), belts: list<Belt>(p.belts), pockets: list<Pocket>(p.pockets), shaping: readShaping(p.shaping) });
    setAllParams((a) => ({ ...a, [def.id]: params }));
    setKind(def.id);
  };
  const restore = (id: unknown, settings: unknown, savedId?: unknown, pockets?: unknown) => {
    // The pockets put on garments of the catalogue, as the account kept them (pocketsByGarment): those that read as pockets.
    if (pockets && typeof pockets === "object") {
      const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
      const read = (list: unknown): Pocket[] =>
        Array.isArray(list)
          ? list.filter((p): p is Pocket => !!p && typeof p.piece === "string" && Array.isArray(p.at) && num(p.at[0]) && num(p.at[1]) && num(p.width) && num(p.height))
          : [];
      // Only a thing that is not worn keeps its pockets on its own; a garment's are saved with its pattern.
      history.seedPockets(Object.fromEntries(Object.entries(pockets as Record<string, unknown>).filter(([g]) => !keptWithPattern(g)).map(([g, list]) => [g, read(list)]).filter(([, list]) => list.length)));
    }
    if (settings && typeof settings === "object") {
      const kept: Record<string, GarmentParams> = {};
      for (const g of GARMENTS) {
        // A garment's cut settings are saved with its pattern, not kept on their own (as an older workshop did).
        if (isWorn(g)) continue;
        const told = (settings as Record<string, unknown>)[g.id];
        if (!told || typeof told !== "object") continue;
        kept[g.id] = { ...g.defaults };
        for (const spec of g.params) {
          const v = (told as Record<string, unknown>)[spec.key];
          if (typeof v === "number" && Number.isFinite(v)) kept[g.id][spec.key] = spec.auto && v <= 0 ? 0 : Math.min(spec.max, Math.max(spec.min, v));
        }
      }
      setAllParams((a) => ({ ...a, ...kept }));
    }
    if (GARMENTS.some((g) => g.id === id)) setKind(id as string);
    // The saved pattern that was being worn, taken up where it was left.
    if (typeof savedId === "string" && library.patterns.some((p) => p.id === savedId)) wearSaved(savedId, true);
  };
  const { commit: commitEdits, commitFree } = history;
  // A drawn pattern has no edits: the points moved are moved in the drawing.
  const commit = useCallback(
    (edits: PatternEdits) => (kind === FREE && drawing ? commitFree(bakeFree(drawing, edits)) : commitEdits(edits)),
    [kind, drawing, commitEdits, commitFree],
  );

  return {
    kind,
    setKind,
    garment,
    params,
    setParams,
    measures,
    pattern,
    issues,
    ...history,
    commit,
    /** The drawing being edited (the garment worn is the user's own), and how to change it. */
    free: kind === FREE ? (drawing ?? null) : null,
    setFree: commitFree,
    startFree,
    importFree,
    describeFree,
    wear,
    resew,
    /** "Monter pas à pas": the steps that sew seams, the one the garment is sewn up to (null: all), and how to go to another. */
    montage: { stages, step: montageStep, go: setMontageStep },
    removePieces,
    reshape,
    /** The library of saved patterns, the one being worn (null: none), and how to wear or forget one. */
    saved: library.patterns,
    savedId: kind === FREE ? (entry?.id ?? null) : null,
    wearSaved,
    forgetSaved,
    patternState,
    loadPattern,
    /** Changes not saved yet, and how to save them (savesNew: a new pattern, offered saveName). */
    dirty,
    save,
    savesNew,
    saveName,
    /** Whether an id is a model one can start from: one of the person's patterns or a garment of the catalogue. */
    isModel: (id: string) => library.patterns.some((p) => p.id === id) || GARMENTS.some((g) => g.id === id),
    addClasp,
    addBelt,
    addPocket,
    removeAccessories,
    allParams,
    restore,
    hasDrawing: !!drawing,
    canCopy: kind !== FREE && !!pattern && isWorn(garment),
  };
}
