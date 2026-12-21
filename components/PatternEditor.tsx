"use client";

import { memo, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { BELT_STRETCH, beltPieces, ringLength, validBelts, withBelts } from "@/lib/pattern/belt";
import { loopBetween, stitchLoop, turningOpening } from "@/lib/pattern/opening";
import { distanceToPiece, piecePointAt, piecePointPosition, twinPoint, validClasps } from "@/lib/pattern/clasp";
import { polylineLength, resample, type P2 } from "@/lib/pattern/curves";
import { constrain, SNAP, withDelta } from "@/lib/pattern/edit";
import { resizeStretch } from "@/lib/pattern/resize";
import type { ExportOptions } from "@/lib/pattern/export";
import { addPiece, addSeam, flipSeam, seamGapTone, splitEdge, trimEdge, freeSeams, insertPoint, movePiece, removePiece, removePoint, removeSeam, setZone, straighten, ZONES, type FreePattern } from "@/lib/pattern/free";
import { cutPieces } from "@/lib/pattern/markings";
import { finishesOf, finishLabel, finishPieces, ringLabelOf, withRibBands, type Finish } from "@/lib/pattern/finish";
import { hasFeature, type GarmentDef, type GarmentParams } from "@/lib/pattern/garments";
import { POCKET, POCKET_SIZE, validPockets } from "@/lib/pattern/pocket";
import { DART, gathered, nearestArc, newShaping, openingOf, PLEAT, placeShaping, sewnLength, shapingFits, shapingMarks } from "@/lib/pattern/shaping";
import { NO_EDITS, seamSideLength, type Belt, type BodyMeasures, type Clasp, type Handle, type Pattern, type PatternEdits, type Piece, type PiecePoint, type Pocket, type Seam, type Shaping, type HumanZone } from "@/lib/pattern/types";
import { outline, patternIssues } from "@/lib/pattern/validate";
import { messages, tr } from "@/lib/i18n";
import { term } from "@/lib/i18n/terms";
import { useUnits } from "./hooks/useSettings";
import { useT } from "./hooks/useT";
import { edgeColorer } from "./seamColors";
import { FastenerItem, FastenerLayer, FastenerMenu, useFastenerTool, useFastenerWords } from "./FastenerTool";
import { isRow } from "@/lib/pattern/fastener";
import type { SeamProposal } from "@/lib/viewer/PatternOverlay";
import { GAP_COLORS, SeamGap } from "./SeamGap";
import { FinishList, FinishSelect, ringPair } from "./FinishList";
import { CutTable } from "./CutTable";
import { Bubble, BubbleAction } from "./EdgeBubble";
import { PieceStrip, type StripPiece } from "./PieceStrip";
import type { FabricChoice } from "./MarkerSection";
import type { Textile } from "@/lib/textiles/catalog";
import type { TextileColors } from "@/lib/textiles/generate";
import { Gloss, Term } from "./Term";

interface Props {
  garment: GarmentDef;
  measures: BodyMeasures;
  params: GarmentParams;
  edits: PatternEdits;
  /** Edits of a drag under way, here or on the garment in 3D (null: none), and how this editor reports its own. */
  live: PatternEdits | null;
  onLive: (edits: PatternEdits | null) => void;
  /** Point hovered or dragged on the garment in 3D: shown as selected here. */
  focusKey: string | null;
  /** The point hovered, dragged or selected here changed: highlighted on the garment. */
  onFocus: (key: string | null) => void;
  /** The edges of the seam pointed at in the list (`piece/edge`), to be shown on the 3D garment too; none: an empty set. */
  onHighlight: (edges: ReadonlySet<string>) => void;
  /** The edge pointed at on the 3D garment (`piece/edge`), to be shown here as its seam is from the list. */
  hoverEdge: string | null;
  /** The piece pointed at on the 3D garment (its id), to be shown here; and the pieces pointed at here or there (their ids), to be tinted on the garment. */
  hoverPiece: string | null;
  onPieces: (pieces: ReadonlySet<string>) => void;
  onCommit: (edits: PatternEdits) => void;
  /** Clasps added on the pattern, and how this editor changes them (the "Fermoir" tool). */
  clasps: readonly Clasp[];
  onClasps: (clasps: readonly Clasp[]) => void;
  /** Belts, likewise (the "Ceinture" tool). */
  belts: readonly Belt[];
  onBelts: (belts: readonly Belt[]) => void;
  /** Patch pockets, likewise (the "Poche" tool). */
  pockets: readonly Pocket[];
  onPockets: (pockets: readonly Pocket[]) => void;
  /** Darts, pleats and gathers, likewise (the "Pince", "Pli" and "Fronces" tools: lib/pattern/shaping.ts). */
  shaping: readonly Shaping[];
  onShaping: (shaping: readonly Shaping[]) => void;
  /**
   * The user's own drawing when that is what is edited (lib/pattern/free.ts), and how this
   * editor changes it: points added and removed, edges bent, seams, pieces. Null for a draft.
   */
  free: FreePattern | null;
  onFree: (free: FreePattern) => void;
  /** The "Couture" tool, to be used on the 3D garment too: on or off (null), and its first edge (`piece/edge`) once chosen. */
  onSeamTool: (tool: { from: string | null; more: readonly string[] } | null) => void;
  /** Where this editor takes the edges clicked on the 3D garment while its "Couture" tool is on (lib/viewer/PatternOverlay.ts onSeamPick). */
  seamPickRef: React.RefObject<((key: string | null, reverse: boolean | null, add: boolean, range: [number, number] | null) => void) | null>;
  /** A stretch of an edge being chosen on the 3D garment with the "Couture" tool (shares of the way along it, as dragged), and the pointer; null: none. */
  seamStretch: { key: string; range: [number, number]; x: number; y: number } | null;
  /** How edge `b` is best sewn to edge `a` as they lie on the 3D garment (`piece/edge`): against its direction or along it; null if the garment cannot tell. */
  orientSeam: (a: string, b: string, ra?: [number, number] | null, rb?: [number, number] | null) => boolean | null;
  /** One edge sewn to several (1:N), as they lie on the 3D garment: their order along it and how each is sewn; null if the garment cannot tell. */
  seamPlan: (a: string, bs: string[]) => { b: string; reverse: boolean }[] | null;
  /** "Monter pas à pas" (components/hooks/useGarment.ts): the steps that sew seams, the one the garment is sewn up to (null: all), and how to go to another. */
  montage: { stages: readonly { text: string; seams: readonly Seam[] }[]; step: number | null; go: (step: number | null) => void };
  /** Seams proposed for the free edges of the drawing, as they lie on the 3D garment (lib/viewer/PatternOverlay.ts onProposals). */
  proposals: readonly SeamProposal[];
  /** The seams that twist on the 3D garment (their ids): their two edges cross. */
  twisted: ReadonlySet<string>;
  /** Where the pointer is (px, in the window) while the "Couture" tool's second edge is pointed at on the 3D garment (`hoverEdge`); null: elsewhere. */
  seamAim: { x: number; y: number } | null;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** How the pattern is cut: its allowances, and by how much its dimensions are divided (1: full size). */
  cutting: ExportOptions;
  reduce: number;
  /** The pattern as it is cut, its accessories put on; null while it cannot be. */
  worn: Pattern | null;
  /** The fabric the pieces are laid on ("Couper"): what it is, its colours, its width. */
  textile: Textile;
  colors: TextileColors;
  fabric: FabricChoice;
  onFabric: (fabric: FabricChoice) => void;
  /** How the free edges are finished (cutting.allowances.finishes), changed here: the pieces a finish adds (a neckline's rib band…) are drawn with the pattern's. */
  onFinishes: (finishes: Finish[]) => void;
  onClose: () => void;
}

const NO_HIGHLIGHT: ReadonlySet<string> = new Set();
/** What the "Couture" tool takes of an edge: all of it, or a stretch (`range`: cm along it, in order). */
type SeamPick = { piece: string; edge: string; range?: [number, number] };
/** Dragging along an edge with the "Couture" tool: its ends snap to the edge's within `end` (cm), and the stretch to the first one's length within `magnet`. */
const SEAM_STRETCH = { end: 1, magnet: 1.5 };
/** An edge of a piece as the 3D garment names it. */
const sideKey = (sd: { piece: string; edge: string }) => `${sd.piece}/${sd.edge}`;
/** A piece pointed at, here or on the 3D garment: the accent colour over white, as light as the garment's tint (lib/viewer/PatternOverlay.ts). */
const PIECE_TINT = "#ecd1c5";
const GAP = 15; // cm between pieces: each has its upright ruler on its left
const ROW_GAP = 19; // cm between rows of pieces: their names are written above them, their level ruler under them
/** Room round the pieces when they are framed (cm): their rulers on the left and under them, their names above. */
const PAD = { left: 14, right: 4, top: 10, bottom: 12 };
/**
 * Tracing a piece by hand: where each of its points is, read on two rulers — one under the
 * piece, one on its left. How far off the piece the rulers are and the size of their figures
 * (screen px, and cm at most: zoomed out, they stay between the pieces); how far from the
 * curve the line through a curve's marks may pass (cm, and a share of the curve's span: a
 * long hem takes fewer marks than its length would); positions told as one (cm); how near a
 * mark the pointer shows where it is (px); the width of a figure, as a share of its height.
 */
const TRACE = { off: 14, maxOff: 3, font: 10.5, maxFont: 2.6, tolerance: 0.6, span: 0.025, same: 0.05, reach: 9, figure: 0.56 };
/**
 * The length of each segment of a piece, written along it: how far off the edge (screen px),
 * the size of the figures, and the room along the edge a figure takes (px) — an edge shorter
 * than its length written out has none, until the drawing is zoomed in. `pill`: the room at
 * both ends of a label to click.
 */
const LENGTHS = { off: 12, font: 11, figure: 6.5, pill: 7 };
const ZOOM = { min: 0.6, max: 80 }; // px per cm
/** Room left above the pieces, and to the view's buttons under them, when they are framed (px). */
const INSET = { top: 16, bottom: 48 };
/** How much a click makes an edge longer or shorter (cm), by the unit of the settings: half a centimetre, a quarter of an inch. */
const EDGE_STEP = { cm: 0.5, in: 0.635 };
/** Clasps: their colour, and (screen px) how close to a piece a click counts and to its outline it snaps. */
const CLASP = { color: "#b83280", reach: 12, snap: 8 };
/** Darts, pleats and gathers: their colours (their seams', as the 3D draws them: components/seamColors.ts), the size of their handles (screen px). */
const SHAPE = { dart: "#6b7f2a", pleat: "#b0527a", gather: "#3f7cac", handle: 5 };
/** Belts: their colour, how close to an edge a click takes it (screen px), and what their edges are called. */
const BELT = { color: "#8a5a2b", reach: 12 };
/** The editor's words, in the three languages. */
const M = messages({
  fr: {
    edges: { waist: "taille", hem: "bas", neck: "encolure", arm: "emmanchure", cf: "bord devant", face: "bord de capuche", side: "côté", shoulder: "épaule", neckFront: "encolure", neckBack: "encolure", crotch: "enfourchure", inseam: "entrejambe", bottom: "bas", top: "haut", mouth: "ouverture", cuff: "poignet", capFront: "tête de manche", capBack: "tête de manche", underFront: "dessous de manche", underBack: "dessous de manche" } as Record<string, string>,
    draw: "Dessiner",
    cut: "Couper",
    modes: "Ce que montre l'éditeur",
    hint: "Toucher un bord ou la pièce pour voir ce qu'on peut y faire",
    sewnTo: (pieces: string) => `cousu à ${pieces}`,
    freeEdge: "bord libre",
    closeBubble: "Fermer",
    shorten: (by: string) => `Raccourcir de ${by}`,
    lengthen: (by: string) => `Allonger de ${by}`,
    withMate: "Le bord auquel il est cousu suit, pour que la couture tombe juste",
    fixed: "Ce bord se règle en glissant ses points, ou par les réglages de la coupe",
    sew: "Coudre",
    finish: "Finition",
    stop: "Arrêter l'outil",
    size: (w: string, h: string) => `${w} × ${h}`,
    edge: "bord",
    rigid: "rigide",
    elastic: (pct: number) => `élastique +${pct} %`,
    gathered: (pct: number) => `fronce −${pct} %`,
    clasp: "Fermoir",
    claspWhat: "Deux points tenus ensemble : une cape fermée au cou.",
    belt: "Ceinture",
    opening: "ouverture · ne pas coudre",
    beltWhat: "Un élastique le long d'un bord (taille, bas, encolure), sur tout son tour.",
    pocket: "Poche",
    pocketWhat: "Une poche plaquée : un rectangle cousu sur une pièce par trois côtés, ouvert en haut.",
    removePocket: (name: string) => `Supprimer ${name}`,
    widen: "Élargir la poche",
    narrow: "Rétrécir la poche",
    other: (a: string, b: string) => `${a} ↔ l'autre ${b}`,
    resetTitle: "Revenir au tracé d'origine (morphologie et coupe conservées)",
    reset: (n: number) => `Rétablir le tracé (${n})`,
    undo: "Annuler (⌘Z)",
    redo: "Rétablir (⇧⌘Z)",
    close: "Fermer l'éditeur",
    editor: "Éditeur de patron",
    piece: "Pièce",
    pieceTitle: "Ajouter une pièce au patron",
    newPiece: "Nouvelle pièce",
    newPieceHelp: "Un rectangle (ou une demi-capuche), posé sur la zone du corps choisie : à retailler ensuite.",
    seam: "Couture",
    seamTitle: "Coudre deux bords, ici ou sur le vêtement en 3D : cliquer un bord, puis celui auquel il se coud",
    invalid: "La 3D garde la dernière version valide.",
    seamSecond: "cliquer le bord auquel il se coud (Maj : plusieurs bords en face de lui)",
    seamMore: (n: number) => `${n} bord${n > 1 ? "s" : ""} en face du premier · Maj-clic : un de plus · clic ou Entrée : coudre`,
    seamFirst: "cliquer un bord, ici ou sur le vêtement",
    claspSecond: "cliquer le point où il se raccroche — sur la même pièce d'une paire (×2), c'est l'autre exemplaire (Alt : le même)",
    claspFirst: "cliquer son point de départ sur une pièce",
    escape: " · Échap : annuler",
    zoomOut: "Dézoomer",
    zoomIn: "Zoomer",
    fit: "Recadrer : afficher toutes les pièces",
    rulers: "Règles de traçage : la position de chaque point, pour reporter la pièce à la main",
    gestures: "Gestes et raccourcis",
    freeGestures: [
      ["Glisser un point", "le déplacer"],
      ["Glisser le milieu d'un bord", "le courber"],
      ["Double-clic sur un bord", "nouveau point"],
      ["Suppr ou double-clic sur un point", "l'enlever"],
    ] as [string, string][],
    draftGestures: [
      ["Glisser un point", "le déplacer, ici ou sur le vêtement en 3D (Maj : un seul axe)"],
      ["Double-clic ou Suppr", "remettre le point à sa place"],
      ["Flèches", "1 mm (Maj : 1 cm)"],
    ] as [string, string][],
    pointGesture: ["Pointer un point ou un repère de courbe", "sa position sur les règles : ↔ depuis le milieu (ou le bord gauche), ↕ depuis le bas"] as [string, string],
    viewGestures: [
      ["Glisser le fond", "déplacer la vue"],
      ["Molette", "zoom"],
      ["⌘Z · ⇧⌘Z", "annuler · rétablir"],
    ] as [string, string][],
    details: "Détails du patron",
    seams: "Coutures",
    pieces: "Pièces",
    accessories: "Accessoires",
    finishes: "Finitions",
    finishPiece: (kind: string) => `${kind} · pièce ajoutée par la finition du bord, à couper en plus. Cliquer pour changer de finition.`,
    mismatch: "Des bords cousus n'ont pas la même longueur",
    fold: "Replier la liste",
    unfold: "Déplier la liste",
    gap: "Écart de longueur entre les deux bords",
    gapEased: "Écart de longueur entre les deux bords : laissé tel quel, il est réparti en embu le long de la couture",
    trim: (by: string) => `Ajuster le bord le plus long : son dernier point recule de ${by}`,
    ease: "embu",
    stretched: "étiré",
    flip: (seam: string) => `Inverser la couture ${seam} (si elle vrille)`,
    twisted: (seam: string) => `${seam} vrille : ses deux bords se croisent sur le vêtement. Inverser pour la redresser`,
    twist: "vrille",
    proposed: "Coutures proposées",
    sewAll: "Tout coudre",
    sewOne: "Coudre",
    sewAllTitle: "Coudre toutes les coutures proposées (fils gris sur le vêtement)",
    sewOneTitle: "Coudre ces deux bords",
    montage: "Monter pas à pas",
    montageTitle: "Monter le vêtement pas à pas : ses coutures se ferment dans l'ordre du montage, une étape à la fois",
    montagePrev: "Étape précédente",
    montageNext: "Étape suivante",
    montageAll: "Tout coudre",
    unpick: (seam: string) => `Découdre ${seam}`,
    freeSeamsNote: "Longueur des deux bords cousus, et leur écart : ils se cousent bien quand il est nul.",
    noSeam: "Aucune couture : toucher un bord dans Dessiner, « Coudre », puis l'autre bord.",
    draftSeamsNote: "Longueur du bord devant / dos, et leur écart. Embu : tête de manche − emmanchure.",
    heightTitle: "Hauteur du haut de la pièce sous la ligne d'épaule : là où elle est dessinée, elle se porte",
    topAt: (h: string) => `haut à ${h}`,
    raise: (piece: string, by: string) => `Monter ${piece} de ${by} sur le corps`,
    lower: (piece: string, by: string) => `Descendre ${piece} de ${by} sur le corps`,
    zoneTitle: "Où la pièce est posée sur le corps avant la couture",
    zoneOf: (piece: string) => `Zone du corps de ${piece}`,
    removePiece: (piece: string) => `Supprimer la pièce ${piece}`,
    tighten: "Serrer la ceinture (moins élastique, puis froncée)",
    loosen: "Rendre la ceinture plus élastique",
    removeBelt: "Supprimer la ceinture",
    removeClasp: (clasp: string) => `Supprimer le fermoir ${clasp}`,
    none: (tools: string) => `Aucun accessoire : toucher un bord ou une pièce du patron, puis ${tools}.`,
    quote: (name: string) => `« ${name} »`,
    or: " ou ",
    dart: "Pince",
    dartWhat: "Une pince : un V pris sur un bord et cousu jusqu'à sa pointe, pour cintrer (taille, poitrine, dos).",
    pleat: "Pli",
    pleatWhat: "Un pli : du tissu plié au bord, bâti ou piqué sur une longueur, qui s'ouvre en dessous.",
    gather: "Fronces",
    gatherWhat: "Des fronces : un bord cousu à un plus court froncé sur la partie choisie, le reste cousu à plat.",
    shaping: "Pinces et plis",
    knife: "Pli couché",
    box: "Pli creux",
    dartOpening: "ouverture",
    depth: "tissu pris",
    length: "longueur",
    stitched: "piqué",
    basted: "bâti",
    narrower: "Moins large",
    wider: "Plus large",
    shorter: "Plus court",
    longer: "Plus long",
    press: "Coucher de l'autre côté",
    toggleStyle: "Pli couché ou creux",
    removeShape: (name: string) => `Supprimer ${name.toLowerCase()}`,
    gatherTo: (from: string, to: string) => `${from} → ${to}`,
    nothing: "rien à froncer",
    nothingTitle: "Ce bord n'est pas plus long que celui auquel il se coud : l'allonger pour avoir des fronces.",
    gathersSeam: "fronces",
    noShaping: "Ni pince ni pli : toucher un bord, puis « Pince », « Pli » ou « Fronces ». Glisser ensuite la pointe, les bords ou le milieu pour les régler ; sur une pièce symétrique ou en double, l'autre côté suit.",
  },
  en: {
    edges: { waist: "waist", hem: "hem", neck: "neckline", arm: "armhole", cf: "front edge", face: "hood edge", side: "side", shoulder: "shoulder", neckFront: "neckline", neckBack: "neckline", crotch: "crotch", inseam: "inseam", bottom: "bottom", top: "top", mouth: "opening", cuff: "cuff", capFront: "sleeve head", capBack: "sleeve head", underFront: "underarm seam", underBack: "underarm seam" },
    draw: "Draw",
    cut: "Cut",
    modes: "What the editor shows",
    hint: "Tap an edge or the piece to see what can be done there",
    sewnTo: (pieces: string) => `sewn to ${pieces}`,
    freeEdge: "free edge",
    closeBubble: "Close",
    shorten: (by: string) => `Shorten by ${by}`,
    lengthen: (by: string) => `Lengthen by ${by}`,
    withMate: "The edge it is sewn to follows, so that the seam still matches",
    fixed: "This edge is set by dragging its points, or with the settings of the cut",
    sew: "Sew",
    finish: "Finish",
    stop: "Stop the tool",
    size: (w: string, h: string) => `${w} × ${h}`,
    edge: "edge",
    rigid: "rigid",
    elastic: (pct: number) => `elastic +${pct} %`,
    gathered: (pct: number) => `gathered −${pct} %`,
    clasp: "Clasp",
    claspWhat: "Two points held together: a cape closed at the neck.",
    belt: "Belt",
    opening: "opening · do not sew",
    beltWhat: "An elastic along an edge (waist, hem, neckline), all the way round.",
    pocket: "Pocket",
    pocketWhat: "A patch pocket: a rectangle sewn onto a piece on three sides, open at the top.",
    removePocket: (name: string) => `Delete ${name}`,
    widen: "Make the pocket bigger",
    narrow: "Make the pocket smaller",
    other: (a: string, b: string) => `${a} ↔ the other ${b}`,
    resetTitle: "Go back to the original drawing (body and fit kept)",
    reset: (n: number) => `Restore the drawing (${n})`,
    undo: "Undo (⌘Z)",
    redo: "Redo (⇧⌘Z)",
    close: "Close the editor",
    editor: "Pattern editor",
    piece: "Piece",
    pieceTitle: "Add a piece to the pattern",
    newPiece: "New piece",
    newPieceHelp: "A rectangle (or half a hood), put on the chosen zone of the body: to be reshaped afterwards.",
    seam: "Seam",
    seamTitle: "Sew two edges, here or on the 3D garment: click an edge, then the one it is sewn to",
    invalid: "The 3D keeps the last valid version.",
    seamSecond: "click the edge it is sewn to (Shift: several edges facing it)",
    seamMore: (n: number) => `${n} edge${n > 1 ? "s" : ""} facing the first · Shift-click: one more · click or Enter: sew`,
    seamFirst: "click an edge, here or on the garment",
    claspSecond: "click the point it hooks onto — on the same piece of a pair (×2), it is the other copy (Alt: the same one)",
    claspFirst: "click its starting point on a piece",
    escape: " · Esc: cancel",
    zoomOut: "Zoom out",
    zoomIn: "Zoom in",
    fit: "Reframe: show every piece",
    rulers: "Tracing rulers: the position of each point, to copy the piece by hand",
    gestures: "Gestures and shortcuts",
    freeGestures: [
      ["Drag a point", "move it"],
      ["Drag the middle of an edge", "curve it"],
      ["Double-click an edge", "new point"],
      ["Delete or double-click a point", "remove it"],
    ],
    draftGestures: [
      ["Drag a point", "move it, here or on the 3D garment (Shift: one axis)"],
      ["Double-click or Delete", "put the point back"],
      ["Arrows", "1 mm (Shift: 1 cm)"],
    ],
    pointGesture: ["Point at a point or a curve handle", "its position on the rulers: ↔ from the middle (or the left edge), ↕ from the bottom"],
    viewGestures: [
      ["Drag the background", "move the view"],
      ["Wheel", "zoom"],
      ["⌘Z · ⇧⌘Z", "undo · redo"],
    ],
    details: "Pattern details",
    seams: "Seams",
    pieces: "Pieces",
    accessories: "Accessories",
    finishes: "Finishes",
    finishPiece: (kind: string) => `${kind} · a piece the edge's finish adds, cut as well. Click to change the finish.`,
    mismatch: "Some sewn edges are not the same length",
    fold: "Fold the list",
    unfold: "Unfold the list",
    gap: "Length difference between the two edges",
    gapEased: "Length difference between the two edges: left as it is, it is eased in along the seam",
    trim: (by: string) => `Fit the longer edge: its last point moves back by ${by}`,
    ease: "ease",
    stretched: "stretched",
    flip: (seam: string) => `Flip the seam ${seam} (if it twists)`,
    twisted: (seam: string) => `${seam} twists: its two edges cross on the garment. Flip it to straighten it`,
    twist: "twists",
    proposed: "Proposed seams",
    sewAll: "Sew all",
    sewOne: "Sew",
    sewAllTitle: "Sew all the proposed seams (grey threads on the garment)",
    sewOneTitle: "Sew these two edges",
    montage: "Assemble step by step",
    montageTitle: "Assemble the garment step by step: its seams close in the order it is made, one step at a time",
    montagePrev: "Previous step",
    montageNext: "Next step",
    montageAll: "Sew everything",
    unpick: (seam: string) => `Unpick ${seam}`,
    freeSeamsNote: "Length of the two sewn edges, and their difference: they sew well when it is zero.",
    noSeam: "No seam: tap an edge in Draw, “Sew”, then the other edge.",
    draftSeamsNote: "Length of the front / back edge, and their difference. Ease: sleeve cap − armhole.",
    heightTitle: "Height of the top of the piece below the shoulder line: where it is drawn is where it is worn",
    topAt: (h: string) => `top at ${h}`,
    raise: (piece: string, by: string) => `Raise ${piece} by ${by} on the body`,
    lower: (piece: string, by: string) => `Lower ${piece} by ${by} on the body`,
    zoneTitle: "Where the piece is put on the body before sewing",
    zoneOf: (piece: string) => `Body zone of ${piece}`,
    removePiece: (piece: string) => `Delete the piece ${piece}`,
    tighten: "Tighten the belt (less elastic, then gathered)",
    loosen: "Make the belt more elastic",
    removeBelt: "Delete the belt",
    removeClasp: (clasp: string) => `Delete the clasp ${clasp}`,
    none: (tools: string) => `No accessory: tap an edge or a piece of the pattern, then ${tools}.`,
    quote: (name: string) => `“${name}”`,
    or: " or ",
    dart: "Dart",
    dartWhat: "A dart: a V taken in from an edge and sewn to its point, to shape the cloth (waist, bust, back).",
    pleat: "Pleat",
    pleatWhat: "A pleat: cloth folded at the edge, basted or stitched down a length, opening below.",
    gather: "Gathers",
    gatherWhat: "Gathers: an edge sewn to a shorter one, gathered on the stretch chosen, the rest sewn flat.",
    shaping: "Darts and pleats",
    knife: "Knife pleat",
    box: "Box pleat",
    dartOpening: "opening",
    depth: "cloth taken",
    length: "length",
    stitched: "stitched",
    basted: "basted",
    narrower: "Narrower",
    wider: "Wider",
    shorter: "Shorter",
    longer: "Longer",
    press: "Press the other way",
    toggleStyle: "Knife or box pleat",
    removeShape: (name: string) => `Delete the ${name.toLowerCase()}`,
    gatherTo: (from: string, to: string) => `${from} → ${to}`,
    nothing: "nothing to gather",
    nothingTitle: "This edge is no longer than the one it is sewn to: lengthen it to get gathers.",
    gathersSeam: "gathers",
    noShaping: "No dart, no pleat: tap an edge, then “Dart”, “Pleat” or “Gathers”. Then drag the point, the sides or the middle to set them; on a symmetric piece or one cut twice, the other side follows.",
  },
  es: {
    edges: { waist: "cintura", hem: "bajo", neck: "escote", arm: "sisa", cf: "borde delantero", face: "borde de la capucha", side: "costado", shoulder: "hombro", neckFront: "escote", neckBack: "escote", crotch: "tiro", inseam: "entrepierna", bottom: "abajo", top: "arriba", mouth: "abertura", cuff: "puño", capFront: "copa de la manga", capBack: "copa de la manga", underFront: "costura de la manga", underBack: "costura de la manga" },
    draw: "Dibujar",
    cut: "Cortar",
    modes: "Lo que muestra el editor",
    hint: "Toca un borde o la pieza para ver qué se puede hacer ahí",
    sewnTo: (pieces: string) => `cosido a ${pieces}`,
    freeEdge: "borde libre",
    closeBubble: "Cerrar",
    shorten: (by: string) => `Acortar ${by}`,
    lengthen: (by: string) => `Alargar ${by}`,
    withMate: "El borde al que va cosido lo sigue, para que la costura coincida",
    fixed: "Este borde se ajusta arrastrando sus puntos, o con los ajustes del corte",
    sew: "Coser",
    finish: "Acabado",
    stop: "Dejar la herramienta",
    size: (w: string, h: string) => `${w} × ${h}`,
    edge: "borde",
    rigid: "rígida",
    elastic: (pct: number) => `elástica +${pct} %`,
    gathered: (pct: number) => `fruncida −${pct} %`,
    clasp: "Cierre",
    claspWhat: "Dos puntos unidos: una capa cerrada en el cuello.",
    belt: "Cinturilla",
    opening: "abertura · no coser",
    beltWhat: "Un elástico a lo largo de un borde (cintura, bajo, escote), en todo su contorno.",
    pocket: "Bolsillo",
    pocketWhat: "Un bolsillo de parche: un rectángulo cosido sobre una pieza por tres lados, abierto arriba.",
    removePocket: (name: string) => `Eliminar ${name}`,
    widen: "Agrandar el bolsillo",
    narrow: "Achicar el bolsillo",
    other: (a: string, b: string) => `${a} ↔ el otro ${b}`,
    resetTitle: "Volver al trazado original (morfología y corte conservados)",
    reset: (n: number) => `Restablecer el trazado (${n})`,
    undo: "Deshacer (⌘Z)",
    redo: "Rehacer (⇧⌘Z)",
    close: "Cerrar el editor",
    editor: "Editor de patrones",
    piece: "Pieza",
    pieceTitle: "Añadir una pieza al patrón",
    newPiece: "Nueva pieza",
    newPieceHelp: "Un rectángulo (o media capucha), colocado en la zona del cuerpo elegida: para recortar después.",
    seam: "Costura",
    seamTitle: "Coser dos bordes, aquí o en la prenda en 3D: haz clic en un borde y luego en aquel al que se cose",
    invalid: "La 3D conserva la última versión válida.",
    seamSecond: "haz clic en el borde al que se cose (Mayús: varios bordes frente a él)",
    seamMore: (n: number) => `${n} borde${n > 1 ? "s" : ""} frente al primero · Mayús-clic: uno más · clic o Intro: coser`,
    seamFirst: "haz clic en un borde, aquí o en la prenda",
    claspSecond: "haz clic en el punto donde se engancha — en la misma pieza de un par (×2), es el otro ejemplar (Alt: el mismo)",
    claspFirst: "haz clic en su punto de partida sobre una pieza",
    escape: " · Esc: cancelar",
    zoomOut: "Alejar",
    zoomIn: "Acercar",
    fit: "Encuadrar: mostrar todas las piezas",
    rulers: "Reglas de trazado: la posición de cada punto, para pasar la pieza a mano",
    gestures: "Gestos y atajos",
    freeGestures: [
      ["Arrastrar un punto", "moverlo"],
      ["Arrastrar el centro de un borde", "curvarlo"],
      ["Doble clic en un borde", "nuevo punto"],
      ["Supr o doble clic en un punto", "quitarlo"],
    ],
    draftGestures: [
      ["Arrastrar un punto", "moverlo, aquí o sobre la prenda en 3D (Mayús: un solo eje)"],
      ["Doble clic o Supr", "devolver el punto a su sitio"],
      ["Flechas", "1 mm (Mayús: 1 cm)"],
    ],
    pointGesture: ["Señalar un punto o una marca de curva", "su posición en las reglas: ↔ desde el centro (o el borde izquierdo), ↕ desde abajo"],
    viewGestures: [
      ["Arrastrar el fondo", "mover la vista"],
      ["Rueda", "zoom"],
      ["⌘Z · ⇧⌘Z", "deshacer · rehacer"],
    ],
    details: "Detalles del patrón",
    seams: "Costuras",
    pieces: "Piezas",
    accessories: "Accesorios",
    finishes: "Acabados",
    finishPiece: (kind: string) => `${kind} · pieza que añade el acabado del borde, a cortar también. Haz clic para cambiar el acabado.`,
    mismatch: "Algunos bordes cosidos no tienen la misma longitud",
    fold: "Plegar la lista",
    unfold: "Desplegar la lista",
    gap: "Diferencia de longitud entre los dos bordes",
    gapEased: "Diferencia de longitud entre los dos bordes: tal cual, se reparte como embebido a lo largo de la costura",
    trim: (by: string) => `Ajustar el borde más largo: su último punto retrocede ${by}`,
    ease: "embebido",
    stretched: "estirado",
    flip: (seam: string) => `Invertir la costura ${seam} (si se retuerce)`,
    twisted: (seam: string) => `${seam} se retuerce: sus dos bordes se cruzan en la prenda. Inviértela para enderezarla`,
    twist: "se retuerce",
    proposed: "Costuras propuestas",
    sewAll: "Coser todas",
    sewOne: "Coser",
    sewAllTitle: "Coser todas las costuras propuestas (hilos grises en la prenda)",
    sewOneTitle: "Coser estos dos bordes",
    montage: "Montar paso a paso",
    montageTitle: "Montar la prenda paso a paso: sus costuras se cierran en el orden del montaje, un paso cada vez",
    montagePrev: "Paso anterior",
    montageNext: "Paso siguiente",
    montageAll: "Coserlo todo",
    unpick: (seam: string) => `Descoser ${seam}`,
    freeSeamsNote: "Longitud de los dos bordes cosidos y su diferencia: se cosen bien cuando es nula.",
    noSeam: "Ninguna costura: toca un borde en Dibujar, «Coser», y luego el otro borde.",
    draftSeamsNote: "Longitud del borde delantero / espalda y su diferencia. Embebido: copa de la manga − sisa.",
    heightTitle: "Altura de la parte alta de la pieza bajo la línea del hombro: donde está dibujada es donde se lleva",
    topAt: (h: string) => `arriba a ${h}`,
    raise: (piece: string, by: string) => `Subir ${piece} ${by} en el cuerpo`,
    lower: (piece: string, by: string) => `Bajar ${piece} ${by} en el cuerpo`,
    zoneTitle: "Dónde se coloca la pieza en el cuerpo antes de coser",
    zoneOf: (piece: string) => `Zona del cuerpo de ${piece}`,
    removePiece: (piece: string) => `Eliminar la pieza ${piece}`,
    tighten: "Apretar la cinturilla (menos elástica, luego fruncida)",
    loosen: "Hacer la cinturilla más elástica",
    removeBelt: "Eliminar la cinturilla",
    removeClasp: (clasp: string) => `Eliminar el cierre ${clasp}`,
    none: (tools: string) => `Ningún accesorio: toca un borde o una pieza del patrón y luego ${tools}.`,
    quote: (name: string) => `«${name}»`,
    or: " o ",
    dart: "Pinza",
    dartWhat: "Una pinza: una V tomada de un borde y cosida hasta su punta, para entallar (cintura, pecho, espalda).",
    pleat: "Pliegue",
    pleatWhat: "Un pliegue: tela doblada en el borde, hilvanada o pespunteada en un largo, que se abre debajo.",
    gather: "Frunces",
    gatherWhat: "Frunces: un borde cosido a otro más corto, fruncido en el tramo elegido, el resto cosido plano.",
    shaping: "Pinzas y pliegues",
    knife: "Pliegue sencillo",
    box: "Pliegue encontrado",
    dartOpening: "abertura",
    depth: "tela tomada",
    length: "largo",
    stitched: "pespunteado",
    basted: "hilvanado",
    narrower: "Más estrecho",
    wider: "Más ancho",
    shorter: "Más corto",
    longer: "Más largo",
    press: "Planchar hacia el otro lado",
    toggleStyle: "Pliegue sencillo o encontrado",
    removeShape: (name: string) => `Eliminar ${name.toLowerCase()}`,
    gatherTo: (from: string, to: string) => `${from} → ${to}`,
    nothing: "nada que fruncir",
    nothingTitle: "Este borde no es más largo que aquel al que se cose: alárgalo para tener frunces.",
    gathersSeam: "frunces",
    noShaping: "Ni pinzas ni pliegues: toca un borde y luego «Pinza», «Pliegue» o «Frunces». Arrastra después la punta, los lados o el centro para ajustarlos; en una pieza simétrica o doble, el otro lado sigue.",
  },
  de: {
    edges: { waist: "Taille", hem: "Saum", neck: "Halsausschnitt", arm: "Armloch", cf: "Vorderkante", face: "Kapuzenkante", side: "Seite", shoulder: "Schulter", neckFront: "Halsausschnitt", neckBack: "Halsausschnitt", crotch: "Schrittnaht", inseam: "Innenbein", bottom: "unten", top: "oben", mouth: "Öffnung", cuff: "Bündchen", capFront: "Armkugel", capBack: "Armkugel", underFront: "Ärmelnaht", underBack: "Ärmelnaht" },
    draw: "Zeichnen",
    cut: "Zuschneiden",
    modes: "Was der Editor zeigt",
    hint: "Auf eine Kante oder das Teil tippen, um zu sehen, was dort möglich ist",
    sewnTo: (pieces: string) => `genäht an ${pieces}`,
    freeEdge: "freie Kante",
    closeBubble: "Schließen",
    shorten: (by: string) => `Um ${by} kürzen`,
    lengthen: (by: string) => `Um ${by} verlängern`,
    withMate: "Die angenähte Kante folgt, damit die Naht weiter passt",
    fixed: "Diese Kante wird durch Ziehen ihrer Punkte oder in den Schnitteinstellungen angepasst",
    sew: "Nähen",
    finish: "Abschluss",
    stop: "Werkzeug beenden",
    size: (w: string, h: string) => `${w} × ${h}`,
    edge: "Kante",
    rigid: "fest",
    elastic: (pct: number) => `elastisch +${pct} %`,
    gathered: (pct: number) => `gekräuselt −${pct} %`,
    clasp: "Verschluss",
    claspWhat: "Zwei zusammengehaltene Punkte: ein am Hals geschlossenes Cape.",
    belt: "Gummizug",
    opening: "Wendeöffnung · nicht nähen",
    beltWhat: "Ein Gummiband entlang einer Kante (Taille, Saum, Ausschnitt), rundherum.",
    pocket: "Tasche",
    pocketWhat: "Eine aufgesetzte Tasche: ein Rechteck, an drei Seiten auf ein Teil genäht, oben offen.",
    removePocket: (name: string) => `Löschen: ${name}`,
    widen: "Tasche vergrößern",
    narrow: "Tasche verkleinern",
    other: (a: string, b: string) => `${a} ↔ das andere ${b}`,
    resetTitle: "Zur Originalzeichnung zurück (Figur und Passform bleiben)",
    reset: (n: number) => `Zeichnung wiederherstellen (${n})`,
    undo: "Rückgängig (⌘Z)",
    redo: "Wiederholen (⇧⌘Z)",
    close: "Editor schließen",
    editor: "Schnittmuster-Editor",
    piece: "Teil",
    pieceTitle: "Dem Schnittmuster ein Teil hinzufügen",
    newPiece: "Neues Teil",
    newPieceHelp: "Ein Rechteck (oder eine halbe Kapuze), auf die gewählte Körperzone gelegt: danach umzuformen.",
    seam: "Naht",
    seamTitle: "Zwei Kanten zusammennähen, hier oder am 3D-Kleidungsstück: eine Kante anklicken, dann die, an die sie genäht wird",
    invalid: "Das 3D behält die letzte gültige Version.",
    seamSecond: "klicken Sie auf die Kante, an die sie genäht wird (Umschalt: mehrere Kanten gegenüber)",
    seamMore: (n: number) => `${n} Kante${n > 1 ? "n" : ""} gegenüber der ersten · Umschalt-Klick: eine mehr · Klick oder Eingabe: nähen`,
    seamFirst: "klicken Sie auf eine Kante, hier oder am Kleidungsstück",
    claspSecond: "klicken Sie auf den Punkt, an dem er einhakt — beim selben Teil eines Paares (×2) ist es die andere Kopie (Alt: dieselbe)",
    claspFirst: "klicken Sie auf seinen Startpunkt auf einem Teil",
    escape: " · Esc: abbrechen",
    zoomOut: "Verkleinern",
    zoomIn: "Vergrößern",
    fit: "Neu ausrichten: alle Teile zeigen",
    rulers: "Abpauslineale: die Position jedes Punkts, um das Teil von Hand abzunehmen",
    gestures: "Gesten und Kürzel",
    freeGestures: [
      ["Einen Punkt ziehen", "verschieben"],
      ["Die Mitte einer Kante ziehen", "biegen"],
      ["Doppelklick auf eine Kante", "neuer Punkt"],
      ["Entf oder Doppelklick auf einen Punkt", "entfernen"],
    ],
    draftGestures: [
      ["Einen Punkt ziehen", "verschieben, hier oder am 3D-Kleidungsstück (Umschalt: eine Achse)"],
      ["Doppelklick oder Entf", "Punkt zurücksetzen"],
      ["Pfeiltasten", "1 mm (Umschalt: 1 cm)"],
    ],
    pointGesture: ["Auf einen Punkt oder Kurvengriff zeigen", "seine Position auf den Linealen: ↔ von der Mitte (oder dem linken Rand), ↕ von unten"],
    viewGestures: [
      ["Den Hintergrund ziehen", "Ansicht verschieben"],
      ["Mausrad", "zoomen"],
      ["⌘Z · ⇧⌘Z", "rückgängig · wiederholen"],
    ],
    details: "Details des Schnittmusters",
    seams: "Nähte",
    pieces: "Teile",
    accessories: "Zubehör",
    finishes: "Abschlüsse",
    finishPiece: (kind: string) => `${kind} · ein Teil, das der Kantenabschluss hinzufügt, zusätzlich zuzuschneiden. Klicken, um den Abschluss zu ändern.`,
    mismatch: "Einige genähte Kanten sind nicht gleich lang",
    fold: "Liste einklappen",
    unfold: "Liste ausklappen",
    gap: "Längenunterschied zwischen den beiden Kanten",
    gapEased: "Längenunterschied zwischen den beiden Kanten: so belassen, wird er entlang der Naht eingehalten",
    trim: (by: string) => `Die längere Kante anpassen: ihr letzter Punkt rückt um ${by} zurück`,
    ease: "Bewegungszugabe",
    stretched: "gedehnt",
    flip: (seam: string) => `Naht ${seam} umdrehen (falls sie sich verdreht)`,
    twisted: (seam: string) => `${seam} verdreht sich: ihre beiden Kanten kreuzen sich am Kleidungsstück. Umdrehen, um sie zu begradigen`,
    twist: "verdreht",
    proposed: "Vorgeschlagene Nähte",
    sewAll: "Alle nähen",
    sewOne: "Nähen",
    sewAllTitle: "Alle vorgeschlagenen Nähte nähen (graue Fäden am Kleidungsstück)",
    sewOneTitle: "Diese beiden Kanten nähen",
    montage: "Schritt für Schritt zusammennähen",
    montageTitle: "Das Kleidungsstück Schritt für Schritt zusammennähen: Die Nähte schließen sich in der Reihenfolge der Verarbeitung, ein Schritt nach dem anderen",
    montagePrev: "Vorheriger Schritt",
    montageNext: "Nächster Schritt",
    montageAll: "Alles nähen",
    unpick: (seam: string) => `Auftrennen: ${seam}`,
    freeSeamsNote: "Länge der beiden genähten Kanten und ihr Unterschied: Sie lassen sich gut nähen, wenn er null ist.",
    noSeam: "Keine Naht: unter Zeichnen auf eine Kante tippen, „Nähen“, dann auf die andere Kante.",
    draftSeamsNote: "Länge der vorderen / hinteren Kante und ihr Unterschied. Mehrweite: Armkugel − Armloch.",
    heightTitle: "Höhe der Oberkante des Teils unter der Schulterlinie: Wo es gezeichnet ist, wird es getragen",
    topAt: (h: string) => `Oberkante bei ${h}`,
    raise: (piece: string, by: string) => `Anheben: ${piece} um ${by} am Körper`,
    lower: (piece: string, by: string) => `Absenken: ${piece} um ${by} am Körper`,
    zoneTitle: "Wo das Teil vor dem Nähen auf den Körper gelegt wird",
    zoneOf: (piece: string) => `Körperzone von ${piece}`,
    removePiece: (piece: string) => `Teil löschen: ${piece}`,
    tighten: "Gummizug enger machen (weniger elastisch, dann gekräuselt)",
    loosen: "Gummizug elastischer machen",
    removeBelt: "Gummizug löschen",
    removeClasp: (clasp: string) => `Verschluss löschen: ${clasp}`,
    none: (tools: string) => `Kein Zubehör: Tippen Sie auf eine Kante oder ein Teil des Schnittmusters, dann ${tools}.`,
    quote: (name: string) => `„${name}“`,
    or: " oder ",
    dart: "Abnäher",
    dartWhat: "Ein Abnäher: ein V, von einer Kante abgenommen und bis zur Spitze genäht, zum Formen (Taille, Brust, Rücken).",
    pleat: "Falte",
    pleatWhat: "Eine Falte: Stoff an der Kante gelegt, geheftet oder ein Stück abgesteppt, darunter offen.",
    gather: "Kräuseln",
    gatherWhat: "Kräuseln: eine Kante, an eine kürzere genäht, auf dem gewählten Stück eingekräuselt, der Rest glatt genäht.",
    shaping: "Abnäher und Falten",
    knife: "Einfache Falte",
    box: "Kellerfalte",
    dartOpening: "Öffnung",
    depth: "Stoffzugabe",
    length: "Länge",
    stitched: "abgesteppt",
    basted: "geheftet",
    narrower: "Schmaler",
    wider: "Breiter",
    shorter: "Kürzer",
    longer: "Länger",
    press: "Zur anderen Seite bügeln",
    toggleStyle: "Einfache Falte oder Kellerfalte",
    removeShape: (name: string) => `${name} löschen`,
    gatherTo: (from: string, to: string) => `${from} → ${to}`,
    nothing: "nichts zu kräuseln",
    nothingTitle: "Diese Kante ist nicht länger als die, an die sie genäht wird: sie verlängern, um Kräuselfalten zu bekommen.",
    gathersSeam: "gekräuselt",
    noShaping: "Weder Abnäher noch Falten: auf eine Kante tippen, dann „Abnäher“, „Falte“ oder „Kräuseln“. Danach Spitze, Seiten oder Mitte ziehen, um sie einzustellen; bei einem symmetrischen oder doppelten Teil folgt die andere Seite.",
  },
});
/** A belt's elasticity in words: "rigide", "élastique +10 %", "fronce −15 %". */
const stretchLabel = (stretch: number) => {
  const pct = Math.round(stretch * 100), t = tr(M);
  return pct === 0 ? t.rigid : pct > 0 ? t.elastic(pct) : t.gathered(-pct);
};

/**
 * The accessories that can be put on a pattern, as the bubble of an edge or of a piece offers
 * them. To add one: an entry here, what places it below, and what the simulation makes of it
 * (lib/pattern/mesh.ts).
 */
type Accessory = "clasp" | "belt" | "pocket";
const accessoriesOf = (garment: GarmentDef) => ACCESSORIES.filter((a) => hasFeature(garment, a.id));
const ACCESSORIES: { id: Accessory; name: "clasp" | "belt" | "pocket"; what: "claspWhat" | "beltWhat" | "pocketWhat"; icon: React.ReactNode }[] = [
  {
    id: "clasp",
    name: "clasp",
    what: "claspWhat",
    icon: (
      <>
        <circle cx="7" cy="12" r="3.2" />
        <circle cx="17" cy="12" r="3.2" />
        <path d="M10.2 12h3.6" />
      </>
    ),
  },
  {
    id: "belt",
    name: "belt",
    what: "beltWhat",
    icon: (
      <>
        <path d="M2.5 9.5h19v5h-19z" />
        <rect x="9.5" y="8" width="5" height="8" rx="1" />
        <path d="M12 12h3" />
      </>
    ),
  },
  {
    id: "pocket",
    name: "pocket",
    what: "pocketWhat",
    icon: (
      <>
        <path d="M5 5.5h14v10.5l-7 3-7-3z" />
        <path d="M5 8.5h14" strokeDasharray="1.6 1.6" />
      </>
    ),
  },
];


const SEAM_ICON = (
  <>
    <path d="M3.5 8c5 3.5 12 3.5 17 0M3.5 16c5-3.5 12-3.5 17 0" />
    <path d="M8 10.5v3M12 11v2M16 10.5v3" />
  </>
);
const CLOSURE_ICON = (
  <>
    <path d="M12 3.5v17" />
    <circle cx="8" cy="7" r="1.6" />
    <circle cx="8" cy="12" r="1.6" />
    <circle cx="8" cy="17" r="1.6" />
    <path d="M15 6h3M15 10h3M15 14h3M15 18h3" />
  </>
);

/** What shapes the cloth from an edge (lib/pattern/shaping.ts): a dart, a pleat, gathers. */
const SHAPERS: { id: Shaping["kind"]; what: "dartWhat" | "pleatWhat" | "gatherWhat"; icon: React.ReactNode }[] = [
  { id: "dart", what: "dartWhat", icon: <path d="M4 5h16M8 5l4 14 4-14" /> },
  { id: "pleat", what: "pleatWhat", icon: <path d="M4 5h16M6 5v14M10 5l3 14M14 5v14M18 5l-3 14" /> },
  { id: "gather", what: "gatherWhat", icon: <path d="M3 9c1.5-3 3 3 4.5 0s3 3 4.5 0 3 3 4.5 0 3 3 4.5 0M3 16h18" /> },
];
/** What is put on in several clicks, from one piece to another: the drawing waits for them. */
type Tool = "clasp" | "seam" | "fastener";
/** What of a dart, pleat or gathers a handle drags: its middle, a side of its opening, its point (a pleat: how far it is stitched down), an end of gathers. */
type ShapePart = "mid" | "a" | "b" | "apex" | "from" | "to";

/** What was clicked on the drawing, whose bubble is open: an edge of a piece, or the piece itself (null), and where (piece cm). */
interface Spot {
  piece: string;
  edge: string | null;
  pos: P2;
}

interface View {
  /** Top-left corner (sheet cm) and zoom (px per cm). */
  x: number;
  y: number;
  s: number;
}

/** What the panel under the drawing lists. */
type Dock = "seams" | "pieces" | "shaping" | "extras" | "finishes";

type Drag =
  | { kind: "handle"; key: string; axis: Handle["axis"]; ox: number; oy: number; start: P2; startDelta: P2; moved: boolean }
  | { kind: "pan"; startClient: P2; startView: View; moved: boolean }
  // The "Couture" tool pressed on an edge: a click, or a drag along it that chooses a stretch (cm along it, from where it started).
  | { kind: "stretch"; piece: string; edge: string; from: number; startClient: P2; moved: boolean };


/** How far along a polyline (cm) its point nearest to `p` lies. */
function arcAt(pts: P2[], p: P2): number {
  let run = 0, best = 0, bestD = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
    const f = l2 ? Math.min(1, Math.max(0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / l2)) : 0;
    const d = Math.hypot(ax + f * dx - p[0], ay + f * dy - p[1]);
    if (d < bestD) [bestD, best] = [d, run + f * l];
    run += l;
  }
  return best;
}

/** The part of a polyline from `s0` to `s1` cm along it. */
function stretchOf(pts: P2[], s0: number, s1: number): P2[] {
  const out: P2[] = [];
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], l = Math.hypot(pts[i][0] - ax, pts[i][1] - ay);
    const at = (s: number): P2 => [ax + ((pts[i][0] - ax) * (s - run)) / (l || 1), ay + ((pts[i][1] - ay) * (s - run)) / (l || 1)];
    if (run + l >= s0 && run <= s1) {
      if (!out.length) out.push(at(Math.max(s0, run)));
      out.push(at(Math.min(s1, run + l)));
    }
    run += l;
  }
  return out;
}

function bounds(pts: P2[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Lengths of both sides of each seam the pattern asks to compare ("match": equal; "ease": b − a),
 * as they are sewn: without what their darts and pleats take in. A side gathered takes up what it
 * has over the other (`gathers`): that is no mismatch.
 */
function seamChecks(pattern: Pattern) {
  return pattern.checks.map((row) => {
    const seam = pattern.seams.find((s) => s.id === row.seam)!;
    const shaped = !!pattern.shaping?.length;
    const length = (side: typeof seam.a) => (shaped ? sewnLength(pattern, side.piece, side.edge) : seamSideLength(pattern, side));
    const a = length(seam.a), b = length(seam.b);
    const diff = b - a;
    const gathers = !!pattern.shaping?.some((g) => g.kind === "gather" && [seam.a, seam.b].some((side) => side.piece === g.piece && side.edge === g.edge));
    // A rib band ("stretch") is shorter than its edge, stretched on it: not longer.
    const warn = !gathers && (row.kind === "match" ? Math.abs(diff) > 0.3 : row.kind === "stretch" ? diff < -0.1 : diff < -0.1 || diff > 1.5);
    return { ...row, id: row.seam.replace(/[+-]$/, ""), a, b, diff, warn, gathers };
  });
}

/** The pieces cut with the pattern's: those its free edges' finishes add, and its belts' bands. */
const addedPieces = (pattern: Pattern, finishes: readonly Finish[] | undefined): Piece[] => [...finishPieces(pattern, finishes), ...beltPieces(pattern, (edges) => ringLabelOf(pattern, edges))].map((f) => f.piece);

/** One drawn piece per name (twin / mirrored pieces are edited once), handles grouped by piece. */
function shownPieces(pattern: Pattern) {
  const seen = new Set<string>();
  return pattern.pieces.filter((p) => !seen.has(p.name) && seen.add(p.name));
}

/** A segment of a piece: the edges it is made of (one, or two halves), named by the first. */
interface Segment {
  id: string;
  edges: string[];
  pts: P2[];
}

/**
 * The segments of a piece whose length is written along them: its edges — a free edge that the
 * centre line of a symmetric piece cuts in two (a hem, a neckline) being one. Halves that are
 * sewn (`sewn`: a sleeve head's, each to its armhole) are told apart, as their seams are.
 */
function segments(piece: Piece, sewn: (edge: string) => boolean): Segment[] {
  const E = piece.edges, n = E.length;
  const half = (id: string) => /[+-]$/.test(id) && !sewn(id);
  const halves = (a: string, b: string) => piece.symmetric && a !== b && half(a) && half(b) && a.slice(0, -1) === b.slice(0, -1);
  // The loop may start between the two halves of an edge (a hem's): from the first of them, then.
  const start = n > 1 && halves(E[n - 1].id, E[0].id) ? n - 1 : 0;
  const out: Segment[] = [];
  for (let k = 0; k < n; k++) {
    const e = E[(start + k) % n], next = E[(start + k + 1) % n];
    if (k < n - 1 && halves(e.id, next.id)) {
      out.push({ id: e.id, edges: [e.id, next.id], pts: [...e.pts, ...next.pts.slice(1)] });
      k++;
    } else out.push({ id: e.id, edges: [e.id], pts: e.pts });
  }
  return out;
}

/** A leg of a dart the pattern is drafted with (skirt.ts, trousers.ts). */
const isDartLeg = (edge: string) => /^dart\d+[ab][+-]?$/.test(edge);
/** An edge's own name, without its side and its number: "waist2+" is a waist. */
const edgeBase = (edge: string) => edge.replace(/[+-]$/, "").replace(/\d+$/, "");

/** Whether a point is inside a closed outline. */
function within(loop: P2[], [x, y]: P2): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [ax, ay] = loop[i], [bx, by] = loop[j];
    if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) inside = !inside;
  }
  return inside;
}

/**
 * Where the length of a segment is written (piece cm, and the angle on the sheet in degrees):
 * at its middle, along it, `off` inside the piece — outside where the piece is too narrow
 * there. Null when the segment is shorter than `room`, what is written.
 */
function lengthMark(pts: P2[], loop: P2[], off: number, room: number): { x: number; y: number; angle: number; inside: boolean } | null {
  if (pts.length < 2 || polylineLength(pts) < room) return null;
  const r = resample(pts, 20), [mx, my] = r[10];
  const tx = r[11][0] - r[9][0], ty = r[11][1] - r[9][1], l = Math.hypot(tx, ty);
  if (l < 1e-9) return null;
  const nx = -ty / l, ny = tx / l;
  // The side with room for the figures; with none on either (a band), the one that is outside.
  const roomy = [1, -1].find((side) => within(loop, [mx + side * 2.4 * off * nx, my + side * 2.4 * off * ny]));
  const side = roomy ?? (within(loop, [mx + 0.2 * off * nx, my + 0.2 * off * ny]) ? -1 : 1);
  // Read from the left, or from the bottom on an upright edge (the sheet's y runs down).
  let angle = (Math.atan2(-ty, tx) * 180) / Math.PI;
  if (angle > 89.5) angle -= 180;
  else if (angle < -90.5) angle += 180;
  return { x: mx + side * off * nx, y: my + side * off * ny, angle, inside: roomy !== undefined };
}

/** A point a piece is traced through: a corner of its outline, or a mark along a curve. */
interface TracePoint {
  x: number;
  y: number;
  corner: boolean;
}

/**
 * The points to place to trace a piece by hand, in the order of its outline: its corners, and
 * along each curve as few marks as keep the line drawn through them near the curve
 * (TRACE.tolerance) — each time the point of the curve farthest from that line.
 */
function tracePoints(piece: Piece): TracePoint[] {
  const out: TracePoint[] = [];
  const offLine = ([x, y]: P2, [ax, ay]: P2, [bx, by]: P2) => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
  };
  for (const { pts } of piece.edges) {
    if (pts.length < 2) continue;
    const a = pts[0], b = pts[pts.length - 1];
    const tolerance = Math.max(TRACE.tolerance, TRACE.span * Math.hypot(b[0] - a[0], b[1] - a[1]));
    const between = (i: number, j: number) => {
      let far = -1, most = tolerance;
      for (let k = i + 1; k < j; k++) {
        const d = offLine(pts[k], pts[i], pts[j]);
        if (d > most) [most, far] = [d, k];
      }
      if (far < 0) return;
      between(i, far);
      out.push({ x: pts[far][0], y: pts[far][1], corner: false });
      between(far, j);
    };
    out.push({ x: a[0], y: a[1], corner: true });
    between(0, pts.length - 1);
  }
  return out;
}

/**
 * The marks of a ruler: one at each position (`values`, and both ends of the piece), those
 * told as one put together, each with its distance to `origin` — where there is room to write
 * it (`room`: what a figure takes along the ruler): the ends first, the far one with the unit
 * (`symbol`, if any).
 */
function rulerMarks(values: number[], lo: number, hi: number, origin: number, room: (label: string) => number, number: (cm: number) => string, symbol?: string): { at: number; label: string | null }[] {
  const marks: { at: number; label: string | null }[] = [];
  for (const at of [...values, lo, hi, origin].sort((a, b) => a - b)) if (!marks.length || at - marks[marks.length - 1].at > TRACE.same) marks.push({ at, label: null });
  const taken: [number, number][] = [];
  const write = (m: { at: number; label: string | null }, unit = false) => {
    if (m.label) return;
    const off = Math.abs(m.at - origin);
    const label = off <= TRACE.same ? "0" : unit && symbol ? `${number(off)} ${symbol}` : number(off);
    const half = room(label) / 2;
    if (taken.some(([from, to]) => m.at + half > from && m.at - half < to)) return;
    taken.push([m.at - half, m.at + half]);
    m.label = label;
  };
  write(marks[marks.length - 1], true);
  write(marks[0]);
  for (const m of marks) write(m);
  return marks;
}

/**
 * The rulers of a piece: one under it for how far across each of its points is, one on its
 * left for how high — from the bottom left corner of the piece, or from its centre line when
 * it is symmetric (`centred`). `pin`: the point pointed at (piece cm), led to both rulers,
 * read on them and written by the point. `box`: the piece's own bounds; `clear`: what the rulers stay off (the cutting line).
 */
function Rulers({ points, box, clear, ox, oy, centred, px, number, symbol, pin }: {
  points: TracePoint[];
  box: ReturnType<typeof bounds>;
  clear: ReturnType<typeof bounds>;
  ox: number;
  oy: number;
  centred: boolean;
  px: (v: number) => number;
  number: (cm: number) => string;
  symbol: string;
  pin: P2 | null;
}) {
  const off = Math.min(px(TRACE.off), TRACE.maxOff), font = Math.min(px(TRACE.font), TRACE.maxFont), tick = 0.4 * font;
  const x0 = centred ? 0 : box.minX, y0 = box.minY;
  const under = oy - clear.minY + off, left = ox + clear.minX - off;
  const across = rulerMarks(points.map((p) => p.x), box.minX, box.maxX, x0, (label) => (label.length * TRACE.figure + 0.8) * font, number, symbol);
  // The unit is written once, under the piece: the upright ruler's figures are kept short, between the pieces.
  const up = rulerMarks(points.map((p) => p.y), box.minY, box.maxY, y0, () => 1.35 * font, number);
  const figures = { fontSize: font, fill: "var(--color-muted)", stroke: "none", className: "tabular-nums" };
  const read = { ...figures, fill: "#c0643e", fontWeight: 600, stroke: "var(--color-canvas)", strokeWidth: 0.45 * font, strokeLinejoin: "round" as const, paintOrder: "stroke" };
  return (
    <g pointerEvents="none" fill="none" stroke="var(--color-muted)" strokeWidth={Math.min(px(1), font / 8)}>
      <line x1={ox + box.minX} y1={under} x2={ox + box.maxX} y2={under} />
      {across.map((m) => (
        <g key={m.at}>
          <line x1={ox + m.at} y1={under - tick} x2={ox + m.at} y2={under + tick} />
          {m.label && (
            <text x={ox + m.at} y={under + tick + 0.3 * font} textAnchor="middle" dominantBaseline="hanging" {...figures}>
              {m.label}
            </text>
          )}
        </g>
      ))}
      <line x1={left} y1={oy - box.maxY} x2={left} y2={oy - box.minY} />
      {up.map((m) => (
        <g key={m.at}>
          <line x1={left - tick} y1={oy - m.at} x2={left + tick} y2={oy - m.at} />
          {m.label && (
            <text x={left - tick - 0.4 * font} y={oy - m.at} textAnchor="end" dominantBaseline="central" {...figures}>
              {m.label}
            </text>
          )}
        </g>
      ))}
      {pin && (
        <g stroke="#c0643e">
          <path d={`M${left} ${oy - pin[1]}H${ox + pin[0]}V${under}`} strokeDasharray={`${0.35 * font} ${0.3 * font}`} />
          <line x1={ox + pin[0]} y1={under - tick} x2={ox + pin[0]} y2={under + tick} />
          <line x1={left - tick} y1={oy - pin[1]} x2={left + tick} y2={oy - pin[1]} />
          <text x={ox + pin[0]} y={under + tick + 0.3 * font} textAnchor="middle" dominantBaseline="hanging" {...read}>
            {number(Math.abs(pin[0] - x0))}
          </text>
          <text x={left - tick - 0.4 * font} y={oy - pin[1]} textAnchor="end" dominantBaseline="central" {...read}>
            {number(Math.abs(pin[1] - y0))}
          </text>
          {/* And by the point itself: zoomed in, the rulers may be out of sight. */}
          <text x={ox + pin[0] + 1.1 * font} y={oy - pin[1] - 1.1 * font} {...read} stroke="white">
            ↔ {number(Math.abs(pin[0] - x0))} · ↕ {number(Math.abs(pin[1] - y0))} {symbol}
          </text>
        </g>
      )}
    </g>
  );
}

/**
 * Interactive 2D pattern editor: drag the draft's points and curve handles (on the right half).
 * The same points can be dragged on the garment in 3D (lib/viewer/PatternOverlay.ts): the edits
 * of a drag under way are shared (`live`), whichever side it happens on.
 * Memoised: the studio re-renders with the simulation progress, the editor need not.
 */
export const PatternEditor = memo(function PatternEditor({ garment, measures, params, edits, live, onLive, focusKey, onFocus, onHighlight, hoverEdge, hoverPiece, onPieces, onCommit, clasps, onClasps, belts, onBelts, pockets, onPockets, shaping, onShaping, free, onFree, onSeamTool, seamPickRef, seamStretch, orientSeam, seamPlan, montage, proposals, twisted, seamAim, onUndo, onRedo, canUndo, canRedo, cutting, reduce, worn: made, textile, colors, fabric, onFabric, onFinishes, onClose }: Props) {
  const { allowances } = cutting;
  // Lengths are written in the unit of the settings; the pattern itself stays in cm.
  const u = useUnits();
  const t = useT(M);
  const signed = (cm: number) => `${cm > 0.04 ? "+" : cm < -0.04 ? "−" : "±"}${u.number(Math.abs(cm))}`;
  const liveRef = useRef<PatternEdits | null>(null);
  const shown = live ?? edits;
  const drafted = useMemo(() => garment.draft(measures, params, shown), [garment, measures, params, shown]);
  // The darts, pleats and gathers being dragged (what they are now: committed once let go), or as they are.
  const [movingShapes, setMovingShapes] = useState<readonly Shaping[] | null>(null);
  const shapes = movingShapes ?? shaping;
  // With them placed on it: mirrored on a symmetric piece, copied on a piece's twin (lib/pattern/shaping.ts).
  // And its belts, whose edges take no other finish, and its rib bands, pieces of their own sewn on its free edges (lib/pattern/finish.ts withRibBands).
  const pattern = useMemo(() => {
    const placed = placeShaping(drafted, shapes);
    return withRibBands(withBelts(placed.length ? { ...drafted, shaping: placed } : drafted, belts), allowances.finishes);
  }, [drafted, shapes, belts, allowances.finishes]);
  // Piece placement follows the committed pattern only: nothing shifts under the pointer while dragging.
  const committed = useMemo(() => withRibBands(withBelts(garment.draft(measures, params, edits), belts), allowances.finishes), [garment, measures, params, edits, belts, allowances.finishes]);
  const colorOf = useMemo(() => edgeColorer(pattern), [pattern]);
  const issues = useMemo(() => patternIssues(pattern), [pattern]);
  const traces = useMemo(() => new Map(pattern.pieces.map((p) => [p.id, tracePoints(p)])), [pattern]);
  const checks = useMemo(() => seamChecks(pattern), [pattern]);
  const cuts = useMemo(
    () => (allowances.seam > 0 || allowances.hem > 0 ? cutPieces(pattern, allowances, { fold: false }) : []),
    [pattern, allowances],
  );

  const extras = useMemo(() => new Map(addedPieces(pattern, allowances.finishes).map((piece) => [piece.id, piece])), [pattern, allowances.finishes]);
  const rings = useMemo(() => finishesOf(pattern, allowances.finishes), [pattern, allowances.finishes]);
  // The ring a finish's piece is cut for: its id is `kind:ringKey…` (lib/pattern/finish.ts finishPieces).
  const ringOf = (id: string) => rings.find((r) => r.ring.key === id.split(":")[1]);
  const finishCount = rings.filter((r, i) => rings.findIndex((o) => ringPair(o.ring) === ringPair(r.ring)) === i).length;

  // ---- View (pan / zoom), sized to the container.
  const boxRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    const el = boxRef.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Where each piece is drawn: in rows, as many as shows them largest in the room there is —
  // one above the other in a tall panel, side by side in a wide one (in one row they were a
  // strip across a tall panel, most of it empty).
  const room = size && size.w > 0 && size.h > 0 ? size.w / Math.max(size.h - INSET.top - INSET.bottom, size.h / 2) : 1;
  // The pieces the free edges' finishes add (a neckline's rib band, a bias strip, a facing): cut
  // with the pattern's, drawn after them (CLO 3D shows a rib band as a pattern piece of its own).
  // A finish's piece sewn on as one of the pattern's (a rib band) is drawn as such.
  const committedExtras = useMemo(() => addedPieces(committed, allowances.finishes).filter((p) => !committed.pieces.some((q) => q.id === p.id)), [committed, allowances.finishes]);
  // One piece at a time, the one chosen in the strip (null: all of them; undefined: none chosen yet, the first)
  // — or all of them while a tool that goes from one piece to another is on.
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  const [spread, setSpread] = useState(false);
  const drawnPieces = useMemo(() => [...shownPieces(committed).map((piece) => ({ piece, extra: false })), ...committedExtras.map((piece) => ({ piece, extra: true }))], [committed, committedExtras]);
  const current = chosen === null ? null : (drawnPieces.find(({ piece }) => piece.id === chosen) ?? drawnPieces[0])?.piece.id ?? null;
  const alone = spread ? null : current;
  const layout = useMemo(() => {
    const boxes = drawnPieces.filter(({ piece }) => alone === null || piece.id === alone).map(({ piece, extra }) => {
      const b = bounds(outline(piece));
      return { piece, extra, b, w: b.maxX - b.minX, h: b.maxY - b.minY };
    });
    // Every way to cut the pieces, in their order, into rows (a break or not after each: a handful of pieces).
    let best: { rows: (typeof boxes)[]; width: number; height: number; scale: number } | null = null;
    for (let breaks = 0; breaks < 1 << Math.max(0, Math.min(boxes.length, 12) - 1); breaks++) {
      const rows: (typeof boxes)[] = [[]];
      boxes.forEach((box, i) => {
        rows[rows.length - 1].push(box);
        if (i < boxes.length - 1 && (breaks >> i) & 1) rows.push([]);
      });
      const width = Math.max(...rows.map((row) => row.reduce((w, box) => w + box.w, 0) + GAP * (row.length - 1)));
      const height = rows.reduce((h, row) => h + Math.max(...row.map((box) => box.h)), 0) + ROW_GAP * (rows.length - 1);
      const scale = Math.min(room / (width + PAD.left + PAD.right), 1 / (height + PAD.top + PAD.bottom));
      // Fewer rows when it makes no difference: the pieces read from left to right.
      if (!best || scale > best.scale * 1.03) best = { rows, width, height, scale };
    }
    const slots = [];
    let top = 0;
    for (const row of best?.rows ?? []) {
      // Each row centred under the widest.
      let x = (best!.width - (row.reduce((w, box) => w + box.w, 0) + GAP * (row.length - 1))) / 2;
      for (const { piece, extra, b, w, h } of row) {
        slots.push({ id: piece.id, name: piece.name, extra, left: x, top, ox: x - b.minX, oy: top + b.maxY, w, h });
        x += w + GAP;
      }
      top += Math.max(...row.map((box) => box.h)) + ROW_GAP;
    }
    return { slots, rows: `${alone ?? ""}/${best?.rows.map((row) => row.length).join("+") ?? ""}` };
  }, [drawnPieces, alone, room]);

  // Framing: the pieces that carry editable points (a cape's 2 m panels would shrink its hood
  // to a few pixels); the others stay a pan or a zoom away.
  // A rib band (no points of its own: it follows its edge) is framed with them.
  const editable = useMemo(() => new Set([...committed.handles.map((h) => h.piece), ...committed.pieces.filter((p) => p.finish).map((p) => p.id)]), [committed]);
  const fit = useCallback((): View | null => {
    if (!size || size.w === 0 || size.h === 0) return null;
    const focus = layout.slots.filter((sl) => editable.has(sl.id) || sl.extra);
    const slots = focus.length ? focus : layout.slots;
    const left = Math.min(...slots.map((sl) => sl.left)), right = Math.max(...slots.map((sl) => sl.left + sl.w));
    const top = Math.min(...slots.map((sl) => sl.top)), bottom = Math.max(...slots.map((sl) => sl.top + sl.h));
    const bw = right - left + PAD.left + PAD.right, bh = bottom - top + PAD.top + PAD.bottom;
    const h = Math.max(size.h - INSET.top - INSET.bottom, size.h / 2), above = (size.h - h) * (INSET.top / (INSET.top + INSET.bottom));
    const s = Math.min(size.w / bw, h / bh);
    return { s, x: left - PAD.left - (size.w / s - bw) / 2, y: top - PAD.top - (h / s - bh) / 2 - above / s };
  }, [size, layout, editable]);
  // The size of the panel the pieces were framed for, as long as the view is not moved by hand
  // (null then): while the panel opens (Studio widens it in a transition) or the window is
  // resized, they are framed again, the whole way.
  const [fitted, setFitted] = useState<{ w: number; h: number } | null>(null);
  if (!view && size && fit()) {
    setView(fit());
    setFitted(size);
  } else if (view && size && fitted && (fitted.w !== size.w || fitted.h !== size.h) && fit()) {
    setView(fit());
    setFitted(size);
  }
  // The pieces put in other rows (the panel changed shape): framed again, they are elsewhere.
  const [rows, setRows] = useState(layout.rows);
  if (rows !== layout.rows) {
    setRows(layout.rows);
    setView(fit());
    setFitted(size);
  }

  /** Zooms about the middle of the drawing. */
  const zoomBy = (factor: number) => {
    setFitted(null);
    setView((v) => {
      if (!v || !size) return v;
      const s = Math.min(ZOOM.max, Math.max(ZOOM.min, v.s * factor));
      const cx = v.x + size.w / 2 / v.s, cy = v.y + size.h / 2 / v.s;
      return { s, x: cx - size.w / 2 / s, y: cy - size.h / 2 / s };
    });
  };

  const toSheet = useCallback(
    (clientX: number, clientY: number): P2 => {
      const r = svgRef.current!.getBoundingClientRect();
      return [view!.x + (clientX - r.left) / view!.s, view!.y + (clientY - r.top) / view!.s];
    },
    [view],
  );

  const hasView = view !== null;
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !hasView) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setFitted(null);
      const r = svg.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      setView((v) => {
        if (!v) return v;
        const s = Math.min(ZOOM.max, Math.max(ZOOM.min, v.s * Math.exp(-e.deltaY * 0.0015)));
        const px = v.x + mx / v.s, py = v.y + my / v.s;
        return { s, x: px - mx / s, y: py - my / s };
      });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [hasView]);

  // ---- Selection, hover, drag.
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [hoverSeam, setHoverSeam] = useState<string | null>(null);
  // The piece under the pointer, on the drawing or in the list of pieces (its id).
  const [hotPiece, setHotPiece] = useState<string | null>(null);
  // The ring of a finish pointed at (its key), on its piece or in the list of finishes: its edges are shown, here and on the garment.
  const [hotRing, setHotRing] = useState<string | null>(null);
  // The rulers round each piece (where its points are, to trace it by hand), and the mark pointed at: read on them.
  const [tracing, setTracing] = useState(true);
  const [probe, setProbe] = useState<{ piece: string; index: number } | null>(null);
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState<string | "pan" | null>(null);
  // The "Fermoir" tool: null when off; `a`: its first end, once clicked.
  const [placing, setPlacing] = useState<{ a: PiecePoint | null } | null>(null);
  const [hotClasp, setHotClasp] = useState<number | null>(null);
  const [selectedClasp, setSelectedClasp] = useState<number | null>(null);
  // The belt pointed at or selected.
  const [hotBelt, setHotBelt] = useState<number | null>(null);
  const [selectedBelt, setSelectedBelt] = useState<number | null>(null);
  // The pocket pointed at, and the one being dragged (where it is now: committed once let go).
  const [hotPocket, setHotPocket] = useState<number | null>(null);
  const [movingPocket, setMovingPocket] = useState<{ index: number; pocket: Pocket } | null>(null);
  const pocketDrag = useRef<{ index: number; start: P2; at: P2 } | null>(null);
  // The dart, pleat or gathers pointed at or selected (its index in the list), and what of it is dragged.
  const [hotShape, setHotShape] = useState<number | null>(null);
  const [selectedShape, setSelectedShape] = useState<number | null>(null);
  const shapeDrag = useRef<{ index: number; part: ShapePart } | null>(null);
  // What the panel under the drawing lists (null: folded away), and the list of gestures, asked for.
  const [dock, setDock] = useState<Dock | null>(null);
  const [help, setHelp] = useState(false);
  // A drawn pattern's own tools: "Couture" (`a`: its first edge, once clicked) and the menu of new pieces.
  const [seaming, setSeaming] = useState<{ a: SeamPick | null; more: SeamPick[] } | null>(null);
  // A stretch of an edge being chosen with the "Couture" tool by dragging along it (cm, from where the drag started), and the pointer.
  // The seam proposed pointed at in the list (its index).
  const [hotProposal, setHotProposal] = useState<number | null>(null);
  const [stretching, setStretching] = useState<{ piece: string; edge: string; from: number; to: number; x: number; y: number } | null>(null);
  // The edge under the pointer while a tool that takes edges is on (belt, seam): shown as what a click would make.
  const [aimed, setAimed] = useState<{ piece: string; edge: string } | null>(null);
  // Where the pointer is on the drawing (px, in the window) while the "Couture" tool aims at an edge: the gap between the two edges is told there.
  const [aimAt, setAimAt] = useState<{ x: number; y: number } | null>(null);
  const [adding, setAdding] = useState(false);
  // The "Fermeture" tool (FastenerTool.tsx): buttons, snaps or a zip, chosen from its menu.
  const fastener = useFastenerTool(pattern, clasps, onClasps);
  const ft = useFastenerWords();
  // The kinds of closures, listed in the bubble.
  const [closures, setClosures] = useState(false);
  // "Dessiner" or "Couper", and the bubble open on the drawing.
  const [mode, setMode] = useState<"draw" | "cut">("draw");
  const [spot, setSpot] = useState<Spot | null>(null);
  const crossing = !!(placing || seaming || fastener.kind);
  if (spread !== crossing) setSpread(crossing);
  const tool: Tool | null = placing ? "clasp" : seaming ? "seam" : fastener.kind ? "fastener" : null;
  // The accessories this product takes (lib/pattern/garments.ts Feature): a cushion none, a garment both.
  const accessories = accessoriesOf(garment);
  // Darts, pleats and gathers: on a worn garment, or a drawing.
  const shapers = hasFeature(garment, "body") ? SHAPERS : [];
  const openSpot = (at: Spot | null) => {
    setSpot(at);
    setClosures(false);
  };
  const chooseTool = (next: Tool | null) => {
    setPlacing(next === "clasp" ? { a: null } : null);
    fastener.stop();
    setSeaming(next === "seam" ? { a: null, more: [] } : null);
    setHelp(false);
    setAdding(false);
    setAimed(null);
    openSpot(null);
  };
  const choosePiece = (id: string | null) => {
    chooseTool(null);
    setSelected(null);
    setSelectedShape(null);
    setSelectedBelt(null);
    setSelectedClasp(null);
    setProbe(null);
    setHotPiece(null);
    setHotRing(null);
    setChosen(id);
  };
  const chooseMode = (next: "draw" | "cut") => {
    // A pocket chosen on the fabric is drawn on the piece it is sewn on.
    choosePiece(made?.pieces.find((p) => p.id === chosen)?.patch ?? current);
    setMode(next);
  };

  const setLiveEdits = (e: PatternEdits | null) => {
    liveRef.current = e;
    onLive(e);
  };

  const startHandleDrag = (e: React.PointerEvent, h: Handle, ox: number, oy: number) => {
    if (tool) return; // an accessory tool takes the click, even on a point of the draft
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    const [sx, sy] = toSheet(e.clientX, e.clientY);
    drag.current = { kind: "handle", key: h.key, axis: h.axis, ox, oy, start: [sx - ox, oy - sy], startDelta: edits[h.key] ?? [0, 0], moved: false };
    setDragging(h.key);
    setSelected(h.key);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!view) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    // The "Couture" tool on an edge: a click chooses it, a drag along it a stretch of it.
    const onEdge = seaming && free ? edgeAt(e.clientX, e.clientY) : null;
    const pts = onEdge && pattern.pieces.find((p) => p.id === onEdge.piece)?.edges.find((x) => x.id === onEdge.edge)?.pts;
    if (onEdge && pts) {
      drag.current = { kind: "stretch", piece: onEdge.piece, edge: onEdge.edge, from: snapStretch(onEdge, Infinity, arcAt(pts, onEdge.pos)), startClient: [e.clientX, e.clientY], moved: false };
      return;
    }
    drag.current = { kind: "pan", startClient: [e.clientX, e.clientY], startView: view, moved: false };
    setDragging("pan");
    setAdding(false);
    setHelp(false);
    setSelected(null);
    setSelectedClasp(null);
    setSelectedBelt(null);
    setSelectedShape(null);
  };

  /** The drawn piece under the pointer, or within a clasp's reach of it, and the place pointed at on it. */
  const pieceAt = (clientX: number, clientY: number): { piece: Piece; pos: P2 } | null => {
    if (!view) return null;
    const [sx, sy] = toSheet(clientX, clientY);
    let hit: { piece: Piece; pos: P2; d: number } | null = null;
    for (const slot of layout.slots) {
      const piece = pattern.pieces.find((p) => p.id === slot.id);
      if (!piece) continue;
      const pos: P2 = [sx - slot.ox, slot.oy - sy];
      const d = distanceToPiece(piece, pos);
      if (d <= CLASP.reach / view.s && (!hit || d < hit.d)) hit = { piece, pos, d };
    }
    return hit;
  };
  /** A click of the "Fermeture" tool (FastenerTool.tsx). */
  const placeFastener = (clientX: number, clientY: number, alt: boolean) => {
    const hit = pieceAt(clientX, clientY);
    if (hit && view && fastener.click(hit.piece, hit.pos, CLASP.snap / view.s, alt)) setDock("extras");
  };
  /**
   * A click of the "Fermoir" tool: the first one sets where the clasp starts, the second one
   * where it fastens. On a piece cut twice, of which one is drawn, a second click on the piece
   * of the first means its twin — the other front of a cape — unless `sameCopy`.
   */
  const placeClasp = (clientX: number, clientY: number, sameCopy: boolean) => {
    if (!placing || !view) return;
    const hit = pieceAt(clientX, clientY);
    if (!hit) return;
    const point = piecePointAt(hit.piece, hit.pos, CLASP.snap / view.s);
    if (!placing.a) return setPlacing({ a: point });
    const b = placing.a.piece === point.piece && !sameCopy ? (twinPoint(pattern, point) ?? point) : point;
    const [clasp] = validClasps(pattern, [{ a: placing.a, b }]);
    if (!clasp) return; // both ends on the same spot: wait for another click
    onClasps([...clasps, clasp]);
    setPlacing(null);
    setDock("extras");
  };
  /** A pocket of the usual size centred at a place of a piece (not on another pocket), moved up or down to lie whole on it if it can; null where it cannot. */
  const pocketAt = (piece: string, pos: P2): Pocket | null => {
    for (const dy of [0, -3, 3, -6, 6, -9, 9]) {
      const pocket: Pocket = { piece, at: [Math.round(pos[0] * 2) / 2, Math.round((pos[1] + POCKET.height / 2 + dy) * 2) / 2], width: POCKET.width, height: POCKET.height };
      if (validPockets(pattern, [pocket]).length) return pocket;
    }
    return null;
  };
  /** The edge of a drawn piece under the pointer (within the belts' reach), and the place pointed at on its piece. */
  const edgeAt = (clientX: number, clientY: number): { piece: string; edge: string; pos: P2 } | null => {
    if (!view) return null;
    const [sx, sy] = toSheet(clientX, clientY);
    let hit: { piece: Piece; pos: P2; d: number } | null = null;
    for (const slot of layout.slots) {
      const piece = pattern.pieces.find((p) => p.id === slot.id);
      if (!piece) continue;
      const pos: P2 = [sx - slot.ox, slot.oy - sy];
      const d = distanceToPiece(piece, pos);
      if (d <= BELT.reach / view.s && (!hit || d < hit.d)) hit = { piece, pos, d };
    }
    if (!hit) return null;
    const point = piecePointAt(hit.piece, hit.pos, BELT.reach / view.s);
    // Inside the piece, away from its edges: none.
    return point.offset[0] === 0 && point.offset[1] === 0 ? { piece: point.piece, edge: point.edge, pos: hit.pos } : null;
  };
  /** The length of an edge of the pattern (cm). */
  const edgeLength = (side: { piece: string; edge: string }) => {
    const e = pattern.pieces.find((p) => p.id === side.piece)?.edges.find((x) => x.id === side.edge);
    return e ? polylineLength(e.pts) : null;
  };
  /** A click of the "Couture" tool of a drawn pattern: an edge, then the edge it is sewn to (Maj: several, sewn to the first one). */
  const placeSeam = (clientX: number, clientY: number, add: boolean) => {
    const at = edgeAt(clientX, clientY);
    if (at) seamEdge({ piece: at.piece, edge: at.edge }, null, add);
  };
  /**
   * An edge for the "Couture" tool, clicked here or on the 3D garment (or a stretch of it,
   * dragged along it: `range`): the first one, then the one it is sewn to — the way the two lie
   * on the garment (`reverse`, else read there now: a seam does not twist), else as they run
   * on the sheet. With `add` (Maj), one edge more facing the first, which is sewn to them all
   * once the last is clicked without Maj (or Entrée): 1:N. The tool stays on for the next seam.
   */
  const seamEdge = (side: SeamPick, reverse: boolean | null, add: boolean) => {
    if (!free || !seaming) return;
    if (!seaming.a) return setSeaming({ a: side, more: [] });
    const same = (x: SeamPick) => x.piece === side.piece && x.edge === side.edge;
    if (same(seaming.a) || seaming.more.some(same)) return; // an edge chosen already: wait for another
    if (add) return setSeaming({ a: seaming.a, more: [...seaming.more, side] });
    if (!seaming.more.length) sewTwo(seaming.a, side, reverse);
    else sewMany(seaming.a, [...seaming.more, side]);
    setSeaming({ a: null, more: [] });
  };
  /** The length of what is chosen of an edge (cm): the stretch dragged, or the whole edge. */
  const pickLength = (side: SeamPick) => (side.range ? side.range[1] - side.range[0] : edgeLength(side));
  /** The stretch chosen, as shares of the way along its edge (for the garment); null: the whole edge. */
  const shares = (side: SeamPick): [number, number] | null => {
    const l = edgeLength(side);
    return side.range && l ? [side.range[0] / l, side.range[1] / l] : null;
  };
  /** The stretch chosen cut out of its edge (points put in at its ends): the drawing then, and the part's id. */
  const cutOut = (drawing: FreePattern, side: SeamPick): { free: FreePattern; edge: string } => {
    const l = edgeLength(side);
    if (!side.range || !l) return { free: drawing, edge: side.edge };
    const [lo, hi] = side.range;
    const parts = [lo, hi - lo, l - hi];
    // Its ends at the edge's own (within SEAM_STRETCH.end): no part there.
    const kept = parts.map((p, k) => (k === 1 || p > SEAM_STRETCH.end ? p : 0));
    const sel = kept[0] ? 1 : 0;
    const split = splitEdge(drawing, side.piece, side.edge, kept.filter((p) => p > 0));
    return { free: split.free, edge: split.parts[sel] };
  };
  /** Two edges (or stretches of edges) sewn together. */
  const sewTwo = (a: SeamPick, b: SeamPick, reverse: boolean | null) => {
    if (!free) return;
    const way = (!a.range && !b.range ? reverse : null) ?? orientSeam(sideKey(a), sideKey(b), shares(a), shares(b));
    const ca = cutOut(free, a), cb = cutOut(ca.free, b);
    onFree(addSeam(cb.free, { piece: a.piece, edge: ca.edge }, { piece: b.piece, edge: cb.edge }, way ?? undefined));
  };
  /**
   * One edge sewn to several (1:N): it is cut into as many parts, as long as the edges in
   * proportion, each sewn to the edge facing it — in the order they lie along it on the
   * garment and the way they lie there; without the garment, in the order they were clicked.
   */
  const sewMany = (a: SeamPick, bs: SeamPick[]) => {
    if (!free) return;
    const plan = seamPlan(sideKey(a), bs.map(sideKey));
    const order = plan
      ? plan.map((p) => ({ side: bs.find((b) => sideKey(b) === p.b)!, reverse: p.reverse as boolean | undefined }))
      : bs.map((side) => ({ side, reverse: undefined as boolean | undefined }));
    let next = free;
    // The stretches chosen cut out first, then the first edge (or its stretch) in parts.
    const facing = order.map((o) => {
      const c = cutOut(next, o.side);
      next = c.free;
      return { side: { piece: o.side.piece, edge: c.edge }, reverse: o.side.range ? undefined : o.reverse };
    });
    const ca = cutOut(next, a);
    const split = splitEdge(ca.free, a.piece, ca.edge, order.map((o) => pickLength(o.side) ?? 1));
    next = split.free;
    facing.forEach((o, k) => (next = addSeam(next, { piece: a.piece, edge: split.parts[k] }, o.side, o.reverse)));
    onFree(next);
  };
  const finishSeams = () => {
    if (!seaming?.a || !seaming.more.length) return;
    if (seaming.more.length === 1) sewTwo(seaming.a, seaming.more[0], null);
    else sewMany(seaming.a, seaming.more);
    setSeaming({ a: null, more: [] });
  };
  /** Where along an edge a stretch ends (cm): at the edge's ends within SEAM_STRETCH.end, else on the half centimetre — and, for the stretch facing the first edge, as long as it within SEAM_STRETCH.magnet. */
  const snapStretch = (side: { piece: string; edge: string }, from: number, s: number): number => {
    const l = edgeLength(side) ?? 0;
    if (s < SEAM_STRETCH.end) return 0;
    if (s > l - SEAM_STRETCH.end) return l;
    const first = seaming?.a && !(seaming.a.piece === side.piece && seaming.a.edge === side.edge) ? pickLength(seaming.a) : null;
    if (first !== null && Math.abs(Math.abs(s - from) - first) < SEAM_STRETCH.magnet) {
      const to = from + Math.sign(s - from) * first;
      if (to >= 0 && to <= l) return to;
    }
    return Math.round(s * 2) / 2;
  };
  // Edges clicked on the 3D garment (or a stretch of one, `range`: shares of the way along it); a click on nothing there lets the first edge go.
  const onSeamPick = useEffectEvent((key: string | null, reverse: boolean | null, add: boolean, range: [number, number] | null) => {
    if (!seaming) return;
    if (!key) return setSeaming({ a: null, more: [] });
    const slash = key.indexOf("/");
    const side = { piece: key.slice(0, slash), edge: key.slice(slash + 1) };
    const l = edgeLength(side);
    if (!range || !l) return seamEdge(side, reverse, add);
    // Its start where it snaps, then its end, which the first edge's length draws.
    const lo = snapStretch(side, Infinity, range[0] * l), hi = snapStretch(side, lo, range[1] * l);
    seamEdge(hi - lo >= l - 0.01 ? side : { ...side, range: [lo, hi] }, null, add);
  });
  useEffect(() => {
    seamPickRef.current = (key, reverse, add, range) => onSeamPick(key, reverse, add, range);
    return () => {
      seamPickRef.current = null;
    };
  }, [seamPickRef]);
  // The tool, on the 3D garment too: its first edge, and the edges to sew to it (told as one string: the effect runs when they change).
  const seamFrom = seaming ? (seaming.a ? sideKey(seaming.a) : null) : undefined;
  const seamMore = seaming?.more.map(sideKey).join(" ") ?? "";
  useEffect(() => {
    onSeamTool(seamFrom === undefined ? null : { from: seamFrom, more: seamMore ? seamMore.split(" ") : [] });
  }, [seamFrom, seamMore, onSeamTool]);
  useEffect(() => () => onSeamTool(null), [onSeamTool]);
  /** A drawn pattern: what Suppr or a double click does to a handle — a point goes, a bent edge is straight again. */
  const freeRemove = (key: string) => {
    if (!free) return;
    const dot = key.indexOf("."), piece = key.slice(0, dot), what = key.slice(dot + 1);
    onFree(what.startsWith("c:") ? straighten(free, piece, what.slice(2)) : removePoint(free, piece, Number(what.slice(1))));
    setSelected(null);
  };
  /**
   * A belt on a free edge of a piece — not a seam: null then —, all the way round the garment
   * (lib/pattern/belt.ts). One per tour: a second one replaces the first.
   */
  const beltAt = (piece: string, edge: string) => {
    const belt: Belt = { piece, edge, stretch: BELT_STRETCH.initial };
    const [added] = validBelts(pattern, [belt]);
    return added ? { belt, replaces: belts.filter((b) => added.ring.some((r) => r.piece === b.piece && r.edge === b.edge)) } : null;
  };
  const removeBelt = (index: number) => {
    onBelts(belts.filter((_, i) => i !== index));
    setSelectedBelt(null);
    setHotBelt(null);
  };
  const removeClasp = (index: number) => {
    onClasps(clasps.filter((_, i) => i !== index));
    setSelectedClasp(null);
    setHotClasp(null);
  };
  /** The place of an edge pointed at, as a fraction of its length. */
  const edgeFraction = (piece: string, edge: string, pos: P2) => {
    const pts = drafted.pieces.find((p) => p.id === piece)?.edges.find((e) => e.id === edge)?.pts;
    return pts ? nearestArc(pts, pos) / (polylineLength(pts) || 1) : 0;
  };
  /**
   * A dart, a pleat or gathers of the usual size at a place of an edge — sewn, for gathers —
   * (lib/pattern/shaping.ts newShaping); null where it does not fit: an edge too short, gathers
   * on a free edge, over another one.
   */
  const shapeAt = (kind: Shaping["kind"], piece: string, edge: string, pos: P2): Shaping | null => {
    const fits = (t: number) => {
      const item = newShaping(drafted, kind, piece, edge, t);
      return item && placeShaping(drafted, [...shaping, item]).some((p) => p.source === shaping.length) ? item : null;
    };
    return fits(edgeFraction(piece, edge, pos)) ?? fits(0.5);
  };
  const removeShape = (index: number) => {
    onShaping(shaping.filter((_, i) => i !== index));
    setSelectedShape(null);
    setHotShape(null);
  };
  /** One changed (a button of the list), if it still lies on the pattern so. */
  const adjustShape = (index: number, next: Shaping) => {
    if (shapingFits(drafted, next)) onShaping(shaping.map((x, i) => (i === index ? next : x)));
  };
  /**
   * A handle of the selected dart, pleat or gathers dragged: its middle along its edge, a side of
   * its opening (how wide it is), its point (how long, how far off the perpendicular), how far a
   * pleat is stitched down, an end of gathers. Snapped to the millimetre; where it would no longer
   * fit, it stays as it was.
   */
  const dragShape = (clientX: number, clientY: number) => {
    const d = shapeDrag.current;
    const item = d && shapes[d.index];
    const slot = item && layout.slots.find((sl) => sl.id === item.piece);
    const edge = item && drafted.pieces.find((p) => p.id === item.piece)?.edges.find((e) => e.id === item.edge);
    if (!d || !item || !slot || !edge) return;
    const [sx, sy] = toSheet(clientX, clientY);
    const pos: P2 = [sx - slot.ox, slot.oy - sy];
    const L = polylineLength(edge.pts), s = nearestArc(edge.pts, pos);
    const mm = (v: number) => Math.round(v * 10) / 10;
    const within = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    let next: Shaping = item;
    if (item.kind === "gather") {
      const least = 3 / L;
      next = d.part === "from" ? { ...item, from: within(mm(s) / L, 0, item.to - least) } : { ...item, to: within(mm(s) / L, item.from + least, 1) };
    } else {
      const size = item.kind === "dart" ? DART : PLEAT;
      const o = openingOf(edge, item, 0);
      if (!o) return;
      const v: P2 = [pos[0] - o.mid[0], pos[1] - o.mid[1]];
      const down = v[0] * o.normal[0] + v[1] * o.normal[1], across = v[0] * o.tangent[0] + v[1] * o.tangent[1];
      if (d.part === "mid") next = { ...item, t: mm(s) / L };
      else if (d.part === "a" || d.part === "b") next = { ...item, width: within(mm(2 * Math.abs(s - item.t * L)), size.min.width, size.max.width) };
      else if (item.kind === "dart") next = { ...item, length: within(mm(down), DART.min.length, DART.max.length), shift: mm(within(across, -down / 2, down / 2)) };
      // A pleat drawn back up to the edge is only basted there.
      else next = { ...item, length: down < 2 ? 0 : within(mm(down), PLEAT.min.length, PLEAT.max.length) };
    }
    if (shapingFits(drafted, next)) setMovingShapes(shapes.map((x, i) => (i === d.index ? next : x)));
  };
  const dropShape = () => {
    const moved = movingShapes;
    shapeDrag.current = null;
    setMovingShapes(null);
    if (moved && moved !== shaping) onShaping(moved);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d?.kind === "stretch") {
      if (!d.moved && Math.hypot(e.clientX - d.startClient[0], e.clientY - d.startClient[1]) < 5) return;
      d.moved = true;
      const slot = layout.slots.find((sl) => sl.id === d.piece);
      const pts = pattern.pieces.find((p) => p.id === d.piece)?.edges.find((x) => x.id === d.edge)?.pts;
      if (!slot || !pts) return;
      const [sx, sy] = toSheet(e.clientX, e.clientY);
      const to = snapStretch(d, d.from, arcAt(pts, [sx - slot.ox, slot.oy - sy]));
      setStretching({ piece: d.piece, edge: d.edge, from: d.from, to, x: e.clientX, y: e.clientY });
      return;
    }
    if (!d && seaming) {
      // What a click here would take: an edge to sew.
      const at = edgeAt(e.clientX, e.clientY);
      const next = at && { piece: at.piece, edge: at.edge };
      if (next?.piece !== aimed?.piece || next?.edge !== aimed?.edge) setAimed(next);
      setAimAt(seaming.a && next ? { x: e.clientX, y: e.clientY } : null);
    }
    if (!d) return;
    if (d.kind === "pan") {
      const v = d.startView;
      if (Math.hypot(e.clientX - d.startClient[0], e.clientY - d.startClient[1]) > 4) d.moved = true;
      if (d.moved) setFitted(null);
      setView({ ...v, x: v.x - (e.clientX - d.startClient[0]) / v.s, y: v.y - (e.clientY - d.startClient[1]) / v.s });
      return;
    }
    const [sx, sy] = toSheet(e.clientX, e.clientY);
    let mx = sx - d.ox - d.start[0], my = d.oy - sy - d.start[1];
    if (e.shiftKey) {
      if (Math.abs(mx) > Math.abs(my)) my = 0;
      else mx = 0;
    }
    const next = constrain([d.startDelta[0] + mx, d.startDelta[1] + my], d.axis);
    d.moved = true;
    setLiveEdits(withDelta(edits, d.key, next));
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    setDragging(null);
    if (d?.kind === "stretch") {
      const st = stretching;
      setStretching(null);
      if (e.type !== "pointerup") return;
      const side = { piece: d.piece, edge: d.edge }, l = edgeLength(side) ?? 0;
      if (!d.moved || !st) return seamEdge(side, null, e.shiftKey);
      const lo = Math.min(st.from, st.to), hi = Math.max(st.from, st.to);
      if (hi - lo < 0.5) return;
      return seamEdge(hi - lo >= l - 0.01 ? side : { ...side, range: [lo, hi] }, null, e.shiftKey);
    }
    if (d?.kind === "handle" && d.moved && liveRef.current) onCommit(liveRef.current);
    setLiveEdits(null);
    // A click (not a pan) with the clasp tool on.
    if (d?.kind !== "pan" || d.moved || e.type !== "pointerup") return;
    if (placing) placeClasp(e.clientX, e.clientY, e.altKey);
    else if (seaming) placeSeam(e.clientX, e.clientY, e.shiftKey);
    else if (fastener.kind) placeFastener(e.clientX, e.clientY, e.altKey);
    else openBubble(e.clientX, e.clientY);
  };

  /** The bubble of what is under the pointer: an edge, else the piece, or the piece a finish adds; none on the background. */
  const openBubble = (clientX: number, clientY: number) => {
    const edge = edgeAt(clientX, clientY);
    // A drafted dart's legs are no edges to work on.
    if (edge && !isDartLeg(edge.edge) && !extras.has(edge.piece)) return openSpot(edge);
    if (!view) return;
    const [sx, sy] = toSheet(clientX, clientY);
    for (const slot of layout.slots) {
      const piece = pattern.pieces.find((p) => p.id === slot.id) ?? extras.get(slot.id);
      const pos: P2 = [sx - slot.ox, slot.oy - sy];
      if (piece && distanceToPiece(piece, pos) <= 0) return openSpot({ piece: slot.id, edge: null, pos });
    }
    openSpot(null);
  };

  const resetHandle = useCallback((key: string) => onCommit(withDelta(edits, key, [0, 0])), [edits, onCommit]);

  // ---- Keyboard: undo / redo, nudge the selected point, reset it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) onRedo();
        else onUndo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        onRedo();
        return;
      }
      // Laid on the fabric, there is nothing to move nor to remove.
      if (mode === "cut") return;
      if (spot && e.key === "Escape") return setSpot(null);
      // Échap: the "Couture" tool's first edge is let go, then the tool.
      if (seaming?.a && e.key === "Escape") return setSeaming({ a: null, more: [] });
      if (seaming?.more.length && e.key === "Enter") return finishSeams();
      if ((placing || help || seaming || adding || fastener.kind) && e.key === "Escape") return chooseTool(null);
      if (selectedShape !== null && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        onShaping(shaping.filter((_, i) => i !== selectedShape));
        setSelectedShape(null);
        return;
      }
      if (selectedShape !== null && e.key === "Escape") return setSelectedShape(null);
      if (selectedBelt !== null && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        onBelts(belts.filter((_, i) => i !== selectedBelt));
        setSelectedBelt(null);
        return;
      }
      if (selectedBelt !== null && e.key === "Escape") return setSelectedBelt(null);
      if (selectedClasp !== null && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        onClasps(clasps.filter((_, i) => i !== selectedClasp));
        setSelectedClasp(null);
        return;
      }
      if (selectedClasp !== null && e.key === "Escape") return setSelectedClasp(null);
      if (!selected) return;
      const h = pattern.handles.find((x) => x.key === selected);
      if (!h) return;
      if (e.key === "Escape") setSelected(null);
      else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        if (free) freeRemove(selected);
        else resetHandle(selected);
      } else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const step = e.shiftKey ? 1 : SNAP;
        const dir: P2 = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key] as P2;
        const cur = edits[selected] ?? [0, 0];
        const next = constrain([cur[0] + dir[0] * step, cur[1] + dir[1] * step], h.axis);
        if (next[0] !== cur[0] || next[1] !== cur[1]) onCommit(withDelta(edits, selected, next));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // chooseTool and freeRemove are made anew at each render: what they read is listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, pattern, edits, onCommit, onUndo, onRedo, resetHandle, placing, help, seaming, adding, free, onFree, selectedClasp, clasps, onClasps, selectedBelt, belts, onBelts, fastener.kind, selectedShape, shaping, onShaping, mode, spot]);

  // The "Couture" tool's two edges, their lengths: the second one pointed at here, or on the garment.
  const seamGap = (() => {
    if (!seaming) return null;
    const first = seaming.a;
    // A stretch being dragged along an edge, here or on the garment: its length (against the first edge's, once there is one).
    const slash3 = seamStretch?.key.indexOf("/") ?? -1;
    const dragged: { side: SeamPick; at: { x: number; y: number } } | null = stretching
      ? { side: { piece: stretching.piece, edge: stretching.edge, range: [Math.min(stretching.from, stretching.to), Math.max(stretching.from, stretching.to)] }, at: stretching }
      : seamStretch && slash3 > 0
        ? (() => {
            const side = { piece: seamStretch.key.slice(0, slash3), edge: seamStretch.key.slice(slash3 + 1) }, l = edgeLength(side) ?? 0;
            return { side: { ...side, range: [Math.min(...seamStretch.range) * l, Math.max(...seamStretch.range) * l] as [number, number] }, at: seamStretch };
          })()
        : null;
    if (!first) return dragged ? { a: null, b: pickLength(dragged.side) ?? 0, x: dragged.at.x, y: dragged.at.y } : null;
    const slash = hoverEdge?.indexOf("/") ?? -1;
    const there = dragged ?? (aimed && aimAt ? { side: aimed as SeamPick, at: aimAt } : hoverEdge && seamAim && slash > 0 ? { side: { piece: hoverEdge.slice(0, slash), edge: hoverEdge.slice(slash + 1) } as SeamPick, at: seamAim } : null);
    if (!there || (there.side.piece === first.piece && there.side.edge === first.edge)) return null;
    if (seaming.more.some((m) => m.piece === there.side.piece && m.edge === there.side.edge)) return null;
    // With edges chosen with Maj, the first one is sewn to them all: their lengths add up.
    const a = pickLength(first), bs = [there.side, ...seaming.more].map(pickLength);
    if (a === null || bs.some((l) => l === null)) return null;
    return { a, b: bs.reduce<number>((sum, l) => sum + l!, 0), x: there.at.x, y: there.at.y };
  })();

  // ---- Drawing.
  const s = view?.s ?? 1;
  const px = (v: number) => v / s; // screen pixels → cm
  // The seam shown: the one pointed at in the list, or the one the edge pointed at on the 3D garment belongs to.
  const seamBase = (id: string) => id.replace(/[+-]$/, "");
  const seam3d = hoverEdge ? pattern.seams.find((seam) => sideKey(seam.a) === hoverEdge || sideKey(seam.b) === hoverEdge) : undefined;
  const shownSeam = hoverSeam ?? (seam3d ? seamBase(seam3d.id) : null);
  const highlighted = useMemo(() => {
    // A finish's piece or a finish pointed at: the edges it is sewn along (both sleeves' hems for a pair).
    const ring = hotRing ? rings.find((r) => r.ring.key === hotRing) : undefined;
    if (ring) return new Set(rings.filter((r) => ringPair(r.ring) === ringPair(ring.ring)).flatMap((r) => r.ring.edges.map(sideKey)));
    // A free edge pointed at in 3D (a hem, a neckline) is shown on its own.
    // A seam proposed pointed at in the list: its two edges.
    if (!shownSeam && !hoverEdge && hotProposal !== null && proposals[hotProposal]) return new Set([sideKey(proposals[hotProposal].a), sideKey(proposals[hotProposal].b)]);
    // Assembled step by step: the seams of the step shown (their basting threads with them on the garment).
    if (!shownSeam && !hoverEdge && montage.step !== null) return new Set(montage.stages[montage.step].seams.flatMap((seam) => [sideKey(seam.a), sideKey(seam.b)]));
    if (!shownSeam) return hoverEdge ? new Set([hoverEdge]) : NO_HIGHLIGHT;
    const out = new Set<string>();
    for (const seam of pattern.seams) if (seamBase(seam.id) === shownSeam) for (const sd of [seam.a, seam.b]) out.add(sideKey(sd));
    return out;
  }, [shownSeam, hoverEdge, pattern, montage, proposals, hotProposal, hotRing, rings]);
  // The same edges on the garment in 3D, as long as the seam is pointed at (and the editor is there).
  useEffect(() => {
    onHighlight(highlighted);
    return () => onHighlight(NO_HIGHLIGHT);
  }, [highlighted, onHighlight]);
  // The piece shown: the one pointed at here, or on the 3D garment — by its name: a piece cut
  // twice is drawn once, and both its copies are tinted on the garment.
  const shownPiece = pattern.pieces.find((p) => p.id === (hotPiece ?? hoverPiece))?.name ?? null;
  const tinted = useMemo(() => {
    const ids = shownPiece === null ? [] : pattern.pieces.filter((p) => p.name === shownPiece).map((p) => p.id);
    return ids.length ? new Set(ids) : NO_HIGHLIGHT;
  }, [shownPiece, pattern]);
  useEffect(() => {
    onPieces(tinted);
    return () => onPieces(NO_HIGHLIGHT);
  }, [tinted, onPieces]);
  const badPieces = new Set(issues.map((i) => i.piece));
  const editCount = Object.keys(edits).length;
  const dragged = dragging && dragging !== "pan" ? dragging : null;
  const focus = pattern.handles.find((h) => h.key === (dragged ?? focusKey ?? hovered ?? selected));
  const own = dragged ?? hovered ?? selected;
  useEffect(() => onFocus(own), [own, onFocus]);
  const focusDelta = focus ? (shown[focus.key] ?? [0, 0]) : null;
  const pieceName = (h: Handle) => term(pattern.pieces.find((p) => p.id === h.piece)?.name ?? "");

  // ---- Clasps: where their ends are drawn. An end on the twin of a drawn piece (the other
  // front of a cape) is shown at the same place of the drawn one, as a ring.
  const claspMark = (end: PiecePoint) => {
    let point: PiecePoint | null = end, slot = layout.slots.find((sl) => sl.id === end.piece);
    const twin = !slot;
    if (!slot) {
      point = twinPoint(pattern, end);
      slot = point ? layout.slots.find((sl) => sl.id === point!.piece) : undefined;
    }
    const pos = point && slot ? piecePointPosition(pattern, point) : null;
    return pos && slot ? { x: pos[0] + slot.ox, y: slot.oy - pos[1], twin } : null;
  };
  const claspName = (c: Clasp) => {
    const name = (id: string) => term(pattern.pieces.find((p) => p.id === id)?.name ?? "?");
    const a = name(c.a.piece), b = name(c.b.piece);
    return a === b && c.a.piece !== c.b.piece ? t.other(a, b.toLowerCase()) : `${a} ↔ ${b}`;
  };
  const pending = placing?.a ? claspMark(placing.a) : null;
  // ---- Belts: the edges each runs along, and the one it was put on.
  const worn = validBelts(pattern, belts);
  // The opening left in the seam of a thing sewn shut, to turn it (lib/pattern/opening.ts).
  const opening = turningOpening(pattern);
  const beltIndex = (b: Belt) => belts.indexOf(b);
  // A drawn pattern's own edges have no name ("e12"): "bord".
  const beltName = (b: Belt) => t.edges[b.edge.replace(/[+-]$/, "")] ?? (/^e\d+$/.test(b.edge) ? t.edge : b.edge);

  // ---- The bubble: what was clicked, and what can be done there.
  const spotSlot = spot && !tool ? layout.slots.find((sl) => sl.id === spot.piece) : undefined;
  const spotPiece = spot && spotSlot ? (pattern.pieces.find((p) => p.id === spot.piece) ?? extras.get(spot.piece)) : undefined;
  const spotSegment = spot?.edge && spotPiece ? segments(spotPiece, (edge) => colorOf(spotPiece.id, edge) !== null).find((seg) => seg.edges.includes(spot.edge!)) : undefined;
  const nameOfEdge = (edge: string) => t.edges[edgeBase(edge)] ?? t.edge;
  /** The other sides of the seams an edge is in: the pieces it is sewn to (a finish's band aside). */
  const matesOf = (piece: string, edges: readonly string[]) =>
    pattern.seams.flatMap((seam) => ([[seam.a, seam.b], [seam.b, seam.a]] as const).filter(([own]) => own.piece === piece && edges.includes(own.edge)).map(([, other]) => other)).filter((m) => !pattern.pieces.find((p) => p.id === m.piece)?.finish);
  const edgeSpot = (() => {
    if (!spot?.edge || !spotPiece || !spotSegment || extras.has(spotPiece.id)) return null;
    // The points are on the right half: a left edge is set by its mirror image.
    const right = (e: string) => (spotPiece.symmetric && e.endsWith("-") && spotSegment.edges.length === 1 ? `${e.slice(0, -1)}+` : e);
    const edges = spotSegment.edges.map(right);
    const mates = matesOf(spotPiece.id, edges);
    const by = (cm: number) => (live ? null : resizeStretch((e) => garment.draft(measures, params, e), edits, { piece: spotPiece.id, edges }, cm, mates.map((m) => ({ piece: m.piece, edges: [m.edge] }))));
    return { pts: spotSegment.pts, length: polylineLength(spotSegment.pts), mates: mates.length > 0, shorter: by(-EDGE_STEP[u.units]), longer: by(EDGE_STEP[u.units]) };
  })();
  // The finish of a free edge, or the one that adds the piece.
  const spotRing = !spot || !spotPiece ? undefined : extras.has(spot.piece) || spotPiece.finish ? rings.find((r) => r.ring.key === (spotPiece.finish ?? spot.piece.split(":")[1])) : spot.edge ? rings.find((r) => r.ring.edges.some((e) => e.piece === spot.piece && spotSegment?.edges.includes(e.edge))) : undefined;
  const spotAt = (() => {
    if (!spot || !spotSlot || !spotPiece || !view) return null;
    const b = bounds(outline(spotPiece));
    const names = spot.edge ? [...new Set(matesOf(spot.piece, spotSegment?.edges ?? []).map((m) => term(pattern.pieces.find((p) => p.id === m.piece)?.name ?? "")))].filter(Boolean) : [];
    return {
      x: (spot.pos[0] + spotSlot.ox - view.x) * s,
      y: (spotSlot.oy - spot.pos[1] - view.y) * s,
      title: spot.edge ? nameOfEdge(spot.edge) : term(spotPiece.name),
      about: spot.edge ? `${term(spotPiece.name)} · ${names.length ? t.sewnTo(names.join(", ")) : t.freeEdge}` : `${t.size(u.number(b.maxX - b.minX), u.length(b.maxY - b.minY))}${spotPiece.quantity > 1 ? ` · ×${spotPiece.quantity}` : ""}`,
    };
  })();
  interface SpotAction {
    id: string;
    label: string;
    title?: string;
    icon: React.ReactNode;
    active?: boolean;
    run: () => void;
  }
  const actions: SpotAction[] = [];
  if (spot && spotPiece && !extras.has(spot.piece) && !spotPiece.finish) {
    const { piece, edge, pos } = spot;
    const accessory = (id: Accessory) => accessories.find((a) => a.id === id);
    if (edge) {
      if (free) actions.push({ id: "seam", label: t.sew, title: t.seamTitle, icon: SEAM_ICON, run: () => { chooseTool("seam"); setSeaming({ a: { piece, edge }, more: [] }); } });
      for (const { id, what, icon } of shapers) {
        const item = shapeAt(id, piece, edge, pos);
        if (item)
          actions.push({
            id,
            label: t[id],
            title: t[what],
            icon,
            run: () => {
              onShaping([...shaping, item]);
              setSpot(null);
              setSelectedShape(shaping.length);
              setDock("shaping");
            },
          });
      }
      const belt = accessory("belt") ? beltAt(piece, edge) : null;
      if (belt) {
        const on = belt.replaces.length > 0, others = belts.filter((b) => !belt.replaces.includes(b));
        actions.push({
          id: "belt",
          label: t.belt,
          title: on ? t.removeBelt : t.beltWhat,
          icon: accessory("belt")!.icon,
          active: on,
          run: () => {
            onBelts(on ? others : [...others, belt.belt]);
            if (!on) setDock("extras");
          },
        });
      }
    } else if (accessory("pocket") && !spotPiece.patch) {
      const pocket = pocketAt(piece, pos);
      if (pocket)
        actions.push({
          id: "pocket",
          label: t.pocket,
          title: t.pocketWhat,
          icon: accessory("pocket")!.icon,
          run: () => {
            onPockets([...pockets, pocket]);
            setSpot(null);
            setDock("extras");
          },
        });
    }
    if (accessory("clasp")) {
      actions.push({ id: "clasp", label: t.clasp, title: t.claspWhat, icon: accessory("clasp")!.icon, run: () => { chooseTool("clasp"); setPlacing({ a: piecePointAt(spotPiece, pos, CLASP.snap / s) }); } });
      actions.push({ id: "closure", label: ft.closure, title: ft.closureWhat, icon: CLOSURE_ICON, active: closures, run: () => setClosures((open) => !open) });
    }
  }
  const strip: StripPiece[] = [...shownPieces(pattern), ...[...extras.values()].filter((p) => !pattern.pieces.some((q) => q.id === p.id))].map((piece) => ({ piece, added: !!piece.finish || extras.has(piece.id) }));
  const heading = term((alone !== null && strip.find(({ piece }) => piece.id === alone)?.piece.name) || garment.name);

  return (
    <div className="flex h-full min-h-0 flex-col bg-canvas">
      {/* One line: the piece drawn, the two modes, the history, the way out. What can be done to an edge is offered where it is clicked. */}
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1.5 border-b border-line bg-panel px-4 py-2 md:grid md:grid-cols-[1fr_auto_1fr]">
        <h2 className="mr-auto min-w-0 truncate font-serif text-xl leading-tight md:text-2xl" title={term(garment.name)}>
          {heading}
        </h2>
        <div className="flex rounded-full border border-line bg-canvas p-0.5" role="group" aria-label={t.modes}>
          {(["draw", "cut"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => chooseMode(m)} className="rounded-full px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-white aria-pressed:bg-ink aria-pressed:text-white md:px-4">
              {t[m]}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-end gap-1">
          {editCount > 0 && (
            <button
              type="button"
              onClick={() => onCommit(NO_EDITS)}
              title={t.resetTitle}
              className="mr-1 shrink-0 rounded-full px-2.5 py-1 text-xs text-muted underline-offset-2 transition-colors hover:text-ink hover:underline"
            >
              {t.reset(editCount)}
            </button>
          )}
          <IconButton label={t.undo} onClick={onUndo} disabled={!canUndo}>
            <path d="M7 5 3.5 8.5 7 12M4 8.5h7.5a4.5 4.5 0 0 1 0 9H8" />
          </IconButton>
          <IconButton label={t.redo} onClick={onRedo} disabled={!canRedo}>
            <path d="M13 5l3.5 3.5L13 12M16 8.5H8.5a4.5 4.5 0 0 0 0 9H12" />
          </IconButton>
          <span className="mx-1 h-4 w-px shrink-0 bg-line" aria-hidden />
          <IconButton label={t.close} onClick={onClose}>
            <path d="M5 5l10 10M15 5L5 15" />
          </IconButton>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
      <PieceStrip pieces={strip} current={alone} lit={shownPiece} marks={highlighted} onPick={choosePiece}>
        {free && mode === "draw" && (
          <button
            type="button"
            title={t.pieceTitle}
            aria-expanded={adding}
            onClick={() => { chooseTool(null); setAdding(!adding); }}
            className="flex shrink-0 items-center justify-center gap-1 rounded-xl border border-dashed border-muted px-2 py-2.5 text-[11px] font-medium transition-colors hover:border-ink aria-expanded:border-ink aria-expanded:bg-white md:w-full"
          >
            <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
              <path d="M10 4.5v11M4.5 10h11" />
            </svg>
            {t.piece}
          </button>
        )}
      </PieceStrip>
      {free && adding && (
        <div className="absolute left-2 top-28 z-20 w-56 rounded-xl border border-line bg-panel p-2 shadow-lg md:left-30 md:top-3" role="menu" aria-label={t.newPiece}>
          <p className="mb-1.5 px-0.5 text-[11px] leading-snug text-muted">{t.newPieceHelp}</p>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(ZONES) as HumanZone[]).map((zone) => (
              <button
                key={zone}
                type="button"
                role="menuitem"
                onClick={() => {
                  const next = addPiece(free, zone, measures);
                  onFree(next);
                  // The one added is the one drawn.
                  choosePiece(next.pieces[next.pieces.length - 1].id);
                  setDock("pieces");
                }}
                className="rounded-lg border border-line bg-white/70 px-2 py-1.5 text-left text-xs font-medium transition-colors hover:border-ink"
              >
                {ZONES[zone]}
              </button>
            ))}
          </div>
        </div>
      )}
      {mode === "cut" && (
        <CutTable pattern={made} cutting={cutting} reduce={reduce} textile={textile} colors={colors} fabric={fabric} onFabric={onFabric} current={chosen === undefined ? current : chosen} onCurrent={choosePiece} onDraw={() => chooseMode("draw")} />
      )}
      <div ref={boxRef} className={`relative min-h-0 min-w-0 flex-1 overflow-hidden ${mode === "cut" ? "hidden" : ""}`}>
        {view && size && (
          <svg
            ref={svgRef}
            width={size.w}
            height={size.h}
            viewBox={`${view.x} ${view.y} ${size.w / s} ${size.h / s}`}
            className="absolute inset-0 touch-none select-none"
            style={{ cursor: tool ? "crosshair" : dragging === "pan" ? "grabbing" : "grab" }}
            onPointerDown={onPointerDown}
            onDoubleClick={(e) => {
              // A drawn pattern: a double click on an edge puts a point there.
              const at = free && !tool ? edgeAt(e.clientX, e.clientY) : null;
              if (at && free) {
                setSpot(null);
                onFree(insertPoint(free, at.piece, at.edge, at.pos));
              }
            }}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onPointerLeave={() => setAimAt(null)}
            role="application"
            aria-label={t.editor}
          >
            <defs>
              <pattern id="grid1" width={1} height={1} patternUnits="userSpaceOnUse">
                <path d="M1 0H0V1" fill="none" stroke="#000" strokeOpacity={0.05} strokeWidth={px(1)} />
              </pattern>
              <pattern id="grid10" width={10} height={10} patternUnits="userSpaceOnUse">
                {s > 6 && <rect width={10} height={10} fill="url(#grid1)" />}
                <path d="M10 0H0V10" fill="none" stroke="#000" strokeOpacity={0.1} strokeWidth={px(1)} />
              </pattern>
            </defs>
            <rect x={view.x} y={view.y} width={size.w / s} height={size.h / s} fill="url(#grid10)" />

            {layout.slots.map((slot) => {
              if (slot.extra) {
                // A finish's piece (a rib band, a bias strip, a facing): cut, not simulated, nor edited
                // point by point — its size follows the edge it finishes. Pointed at, that edge is shown;
                // clicked, the finishes open below, to change it.
                const piece = extras.get(slot.id);
                if (!piece) return null;
                const ring = ringOf(slot.id);
                const cut = cuts.find((c) => c.id === piece.id);
                const T = ([x, y]: P2) => `${(x + slot.ox).toFixed(3)},${(slot.oy - y).toFixed(3)}`;
                const b = bounds(outline(piece));
                const hot = !!ring && hotRing === ring.ring.key;
                const fill = hot ? PIECE_TINT : "#faf7f2";
                const [kind, ...rest] = term(piece.name).split(" · ");
                const name = rest.length ? [kind, rest.join(" · ")] : [kind];
                return (
                  <g
                    key={slot.id}
                    style={{ cursor: tool ? undefined : "pointer" }}
                    onPointerEnter={() => ring && setHotRing(ring.ring.key)}
                    onPointerLeave={() => setHotRing((k) => (ring && k === ring.ring.key ? null : k))}
                  >
                    {ring && <title>{t.finishPiece(finishLabel(ring.kind))}</title>}
                    {/* Its name on a line per part ("Parementure", "Encolure · Dos"): narrower than the piece's, beside its neighbours'. */}
                    <text y={slot.oy - b.maxY - px(14) - (name.length - 1) * px(13)} textAnchor="middle" fontSize={px(12)} fill={hot ? "#c0643e" : "var(--color-muted)"} fontWeight={600}>
                      {name.map((line, i) => (
                        <tspan key={i} x={slot.ox + (b.minX + b.maxX) / 2} dy={i ? px(13) : 0}>
                          {line}
                          {i === name.length - 1 && piece.quantity > 1 ? ` ×${piece.quantity}` : ""}
                        </tspan>
                      ))}
                    </text>
                    {cut && <polygon points={cut.cutLine.map(T).join(" ")} fill="none" stroke="#b5ada0" strokeWidth={px(1)} strokeDasharray={`${px(4)} ${px(3)}`} />}
                    <polygon points={outline(piece).map(T).join(" ")} fill={fill} stroke="var(--color-ink)" strokeWidth={px(1.25)} strokeLinejoin="round" />
                    {/* The grain line, as on the cutting sheet: a rib band's ribs run across it. */}
                    <line x1={piece.grain[0][0] + slot.ox} y1={slot.oy - piece.grain[0][1]} x2={piece.grain[1][0] + slot.ox} y2={slot.oy - piece.grain[1][1]} stroke="var(--color-muted)" strokeWidth={px(1)} />
                    {/* A strip's length and width once each (under it, at its end): its name is written above it. */}
                    {segments(piece, () => false).filter((seg) => piece.id.startsWith("facing:") || seg.id === "bottom" || seg.id === "left").map((seg) => {
                      const label = u.length(polylineLength(seg.pts));
                      const at = lengthMark(seg.pts, outline(piece), px(LENGTHS.off), label.length * px(LENGTHS.figure));
                      return at ? (
                        <text
                          key={`${seg.id}-l`}
                          x={slot.ox + at.x}
                          y={slot.oy - at.y}
                          transform={`rotate(${at.angle} ${slot.ox + at.x} ${slot.oy - at.y})`}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize={px(LENGTHS.font)}
                          fill="var(--color-muted)"
                          stroke={at.inside ? fill : "var(--color-canvas)"}
                          strokeWidth={px(4)}
                          strokeLinejoin="round"
                          paintOrder="stroke"
                          pointerEvents="none"
                          className="tabular-nums"
                        >
                          {label}
                        </text>
                      ) : null;
                    })}
                  </g>
                );
              }
              const piece = pattern.pieces.find((p) => p.id === slot.id);
              if (!piece) return null;
              // A rib band is cut twice as wide, folded (lib/pattern/finish.ts finishPieces): its cutting line is not round it.
              const cut = piece.finish ? undefined : cuts.find((c) => c.name === piece.name);
              const T = ([x, y]: P2) => `${(x + slot.ox).toFixed(3)},${(slot.oy - y).toFixed(3)}`;
              const handles = pattern.handles.filter((h) => h.piece === slot.id);
              const bad = badPieces.has(piece.name);
              const b = bounds(outline(piece));
              // Pointed at, here or on the garment in 3D: tinted, as it is there.
              const hot = piece.name === shownPiece;
              const fill = bad ? "#fdecea" : hot ? PIECE_TINT : "white";
              // The point read on the rulers: the mark pointed at, or the point of the draft pointed at, dragged or selected.
              const trace = traces.get(slot.id) ?? [];
              const marked = probe?.piece === slot.id ? trace[probe.index] : undefined;
              const pin: P2 | null = marked ? [marked.x, marked.y] : focus && !focus.anchor && focus.piece === slot.id ? focus.pos : null;
              return (
                <g key={slot.id} onPointerEnter={() => setHotPiece(slot.id)} onPointerLeave={() => setHotPiece((id) => (id === slot.id ? null : id))}>
                  <text x={slot.ox} y={slot.oy - b.maxY - px(14)} textAnchor="middle" fontSize={px(12)} fill={hot ? "#c0643e" : "var(--color-muted)"} fontWeight={600}>
                    {term(piece.name)}
                    {piece.quantity > 1 ? ` ×${piece.quantity}` : ""}
                  </text>
                  {cut && (
                    <polygon points={cut.cutLine.map(T).join(" ")} fill="none" stroke="#b5ada0" strokeWidth={px(1)} strokeDasharray={`${px(4)} ${px(3)}`} />
                  )}
                  <polygon
                    points={outline(piece).map(T).join(" ")}
                    fill={fill}
                    stroke={bad ? "#c0392b" : "var(--color-ink)"}
                    strokeWidth={px(1.25)}
                    strokeLinejoin="round"
                  />
                  {opening?.pieces.includes(slot.id) &&
                    (() => {
                      const gap = loopBetween(stitchLoop(piece), opening.from, opening.to);
                      const mid = gap[Math.floor(gap.length / 2)];
                      return (
                        <g pointerEvents="none">
                          <polyline points={gap.map(T).join(" ")} fill="none" stroke="white" strokeWidth={px(4)} strokeLinecap="butt" />
                          <polyline points={gap.map(T).join(" ")} fill="none" stroke="var(--color-ink)" strokeWidth={px(1.25)} strokeDasharray={`${px(2)} ${px(3)}`} />
                          <text x={mid[0] + slot.ox} y={slot.oy - mid[1] - px(8)} fontSize={px(11)} textAnchor="middle" fill="var(--color-ink)" stroke="white" strokeWidth={px(3)} paintOrder="stroke" fontWeight={600}>
                            {t.opening} · {u.length(opening.length, 0)}
                          </text>
                        </g>
                      );
                    })()}
                  {/* Centre line: the left half mirrors the right one. */}
                  {piece.symmetric && <line x1={slot.ox} y1={slot.oy - b.maxY - px(6)} x2={slot.ox} y2={slot.oy - b.minY + px(6)} stroke="var(--color-muted)" strokeWidth={px(1)} strokeDasharray={`${px(6)} ${px(3)} ${px(1)} ${px(3)}`} />}
                  {piece.edges.map((e) => {
                    const c = colorOf(piece.id, e.id);
                    const hi = highlighted.has(`${piece.id}/${e.id}`);
                    // A free edge (a hem, an opening) is only drawn over the outline when it is the one pointed at on the 3D garment.
                    return c || hi ? (
                      <polyline key={e.id} data-edge={`${piece.id}/${e.id}`} points={e.pts.map(T).join(" ")} fill="none" stroke={c ?? "#c0643e"} strokeWidth={px(hi ? 6 : 2.5)} strokeLinecap="round" strokeOpacity={highlighted.size && !hi ? 0.35 : 1} />
                    ) : null;
                  })}
                  {/* Where each point is, to trace the piece by hand: read on the rulers, clear of the cutting line. */}
                  {tracing && (
                    <Rulers
                      points={trace}
                      box={b}
                      clear={cut ? bounds([...outline(piece), ...cut.cutLine]) : b}
                      ox={slot.ox}
                      oy={slot.oy}
                      centred={piece.symmetric}
                      px={px}
                      number={u.number}
                      symbol={u.symbol}
                      pin={pin}
                    />
                  )}
                  {tracing &&
                    trace.map((p, i) => (
                      <g key={`m${i}`} onPointerEnter={() => setProbe({ piece: slot.id, index: i })} onPointerLeave={() => setProbe((at) => (at?.piece === slot.id && at.index === i ? null : at))}>
                        <circle cx={p.x + slot.ox} cy={slot.oy - p.y} r={px(TRACE.reach)} fill="transparent" />
                        {/* A mark along a curve: the curve is drawn through them. */}
                        {!p.corner && <circle cx={p.x + slot.ox} cy={slot.oy - p.y} r={px(2.5)} fill="var(--color-muted)" stroke="white" strokeWidth={px(1)} />}
                      </g>
                    ))}
                  {/* The length of each segment (the finished edge, without its allowance), along it. */}
                  {segments(piece, (edge) => colorOf(piece.id, edge) !== null).map((seg) => {
                    // A drafted dart's length is told once: its legs are alike, and so are the two halves of the piece.
                    if (isDartLeg(seg.id) && !/a\+?$/.test(seg.id)) return null;
                    const length = u.length(polylineLength(seg.pts)), name = t.edges[edgeBase(seg.id)];
                    // Drawn alone, there is room for the edge's name too: a label to click, which opens its bubble.
                    if (alone !== null && !isDartLeg(seg.id)) {
                      const pill = (label: string) => {
                        const width = px(label.length * LENGTHS.figure + 2 * LENGTHS.pill);
                        const at = lengthMark(seg.pts, outline(piece), px(LENGTHS.off + 5), width + px(8));
                        return at && { at, label, width };
                      };
                      const p = (name && pill(`${name[0].toUpperCase()}${name.slice(1)} · ${length}`)) || pill(length);
                      if (!p) return null;
                      const x = slot.ox + p.at.x, y = slot.oy - p.at.y, height = px(LENGTHS.font + 9);
                      const open = () => openSpot({ piece: piece.id, edge: seg.id, pos: [p.at.x, p.at.y] });
                      return (
                        <g
                          key={`${seg.id}-l`}
                          transform={`rotate(${p.at.angle} ${x} ${y})`}
                          role="button"
                          tabIndex={tool ? -1 : 0}
                          aria-label={p.label}
                          pointerEvents={tool ? "none" : "auto"}
                          className="group cursor-pointer outline-none"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={open}
                          onKeyDown={(e) => {
                            if (e.key !== "Enter" && e.key !== " ") return;
                            e.preventDefault();
                            open();
                          }}
                        >
                          <rect x={x - p.width / 2} y={y - height / 2} width={p.width} height={height} rx={height / 2} strokeWidth={px(1)} className="fill-white stroke-line transition-colors group-hover:stroke-ink group-focus-visible:stroke-[#a84f2b]" />
                          <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={px(LENGTHS.font)} fill="var(--color-ink)" className="tabular-nums">
                            {p.label}
                          </text>
                        </g>
                      );
                    }
                    const label = length;
                    const at = lengthMark(seg.pts, outline(piece), px(LENGTHS.off), label.length * px(LENGTHS.figure));
                    return at ? (
                      <text
                        key={`${seg.id}-l`}
                        x={slot.ox + at.x}
                        y={slot.oy - at.y}
                        transform={`rotate(${at.angle} ${slot.ox + at.x} ${slot.oy - at.y})`}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={px(LENGTHS.font)}
                        fill="var(--color-muted)"
                        stroke={at.inside ? fill : "var(--color-canvas)"}
                        strokeWidth={px(4)}
                        strokeLinejoin="round"
                        paintOrder="stroke"
                        pointerEvents="none"
                        className="tabular-nums"
                      >
                        {label}
                      </text>
                    ) : null;
                  })}
                  {handles.map((h) =>
                    h.anchor ? (
                      <line key={`${h.key}-t`} x1={h.anchor[0] + slot.ox} y1={slot.oy - h.anchor[1]} x2={h.pos[0] + slot.ox} y2={slot.oy - h.pos[1]} stroke="var(--color-muted)" strokeWidth={px(1)} />
                    ) : null,
                  )}
                  {handles.map((h) => {
                    const cx = h.pos[0] + slot.ox, cy = slot.oy - h.pos[1];
                    const edited = !!shown[h.key];
                    // Under the pointer (here or on the garment in 3D) or dragged: filled with the outline's colour.
                    const hot = hovered === h.key || focusKey === h.key || dragged === h.key;
                    const sel = hot || selected === h.key;
                    const common = {
                      fill: hot ? "#c0643e" : edited ? "var(--color-ink)" : "white",
                      stroke: sel ? "#c0643e" : "var(--color-ink)",
                      strokeWidth: px(sel ? 2.5 : 1.5),
                      style: { cursor: h.axis === "vertical" ? "ns-resize" : h.axis === "horizontal" ? "ew-resize" : "move" },
                      onPointerDown: (e: React.PointerEvent) => startHandleDrag(e, h, slot.ox, slot.oy),
                      onPointerEnter: () => setHovered(h.key),
                      onPointerLeave: () => setHovered((k) => (k === h.key ? null : k)),
                      onDoubleClick: (e: React.MouseEvent) => {
                        e.stopPropagation(); // not a double click on the edge under it
                        if (tool) return;
                        if (free) freeRemove(h.key);
                        else resetHandle(h.key);
                      },
                    };
                    const r = px(h.anchor ? 4.5 : 5.5);
                    return (
                      <g key={h.key}>
                        {/* Larger invisible target for touch / imprecise pointers. */}
                        <circle cx={cx} cy={cy} r={px(12)} {...common} fill="transparent" stroke="none" />
                        {h.anchor ? <circle cx={cx} cy={cy} r={r} {...common} /> : <rect x={cx - r} y={cy - r} width={2 * r} height={2 * r} {...common} />}
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* Pockets: over the piece they are sewn on, the stitched sides solid, the opening dashed; tinted when pointed at, as a piece is, and dragged to move them on it. */}
            {pockets.map((kept, i) => {
              const pocket = movingPocket?.index === i ? movingPocket.pocket : kept;
              if (!validPockets(pattern, [pocket]).length) return null;
              const slot = layout.slots.find((sl) => sl.id === pocket.piece);
              if (!slot) return null;
              const [x, y] = pocket.at, w = pocket.width / 2;
              const to = (px0: number, py0: number) => `${px0 + slot.ox},${slot.oy - py0}`;
              const hot = hotPocket === i || movingPocket?.index === i;
              const color = hot ? "#c0643e" : "var(--color-ink)";
              return (
                <g
                  key={`pocket${i}`}
                  style={{ cursor: tool ? undefined : movingPocket?.index === i ? "grabbing" : "grab" }}
                  pointerEvents={tool ? "none" : "auto"}
                  onPointerEnter={() => setHotPocket(i)}
                  onPointerLeave={() => setHotPocket((k) => (k === i ? null : k))}
                  onPointerDown={(e) => {
                    if (tool || !view) return;
                    e.stopPropagation();
                    (e.currentTarget as Element).setPointerCapture(e.pointerId);
                    pocketDrag.current = { index: i, start: toSheet(e.clientX, e.clientY), at: kept.at };
                    setMovingPocket({ index: i, pocket: kept });
                  }}
                  onPointerMove={(e) => {
                    const d = pocketDrag.current;
                    if (!d || d.index !== i) return;
                    const [sx, sy] = toSheet(e.clientX, e.clientY);
                    // Moved by half centimetres, and only where it still lies whole on its piece.
                    const moved: Pocket = { ...kept, at: [Math.round((d.at[0] + sx - d.start[0]) * 2) / 2, Math.round((d.at[1] - (sy - d.start[1])) * 2) / 2] };
                    if (validPockets(pattern, [moved]).length) setMovingPocket({ index: i, pocket: moved });
                  }}
                  onPointerUp={() => {
                    const d = pocketDrag.current;
                    pocketDrag.current = null;
                    if (!d || !movingPocket || movingPocket.index !== i) return setMovingPocket(null);
                    const moved = movingPocket.pocket;
                    setMovingPocket(null);
                    if (moved.at[0] !== kept.at[0] || moved.at[1] !== kept.at[1]) onPockets(pockets.map((p, k) => (k === i ? moved : p)));
                  }}
                >
                  <polygon points={[to(x - w, y), to(x - w, y - pocket.height), to(x + w, y - pocket.height), to(x + w, y)].join(" ")} fill={hot ? PIECE_TINT : "white"} stroke="none" />
                  <polyline points={[to(x - w, y), to(x - w, y - pocket.height), to(x + w, y - pocket.height), to(x + w, y)].join(" ")} fill="none" stroke={color} strokeWidth={px(1.5)} strokeLinejoin="round" />
                  <polyline points={[to(x + w, y), to(x - w, y)].join(" ")} fill="none" stroke={color} strokeWidth={px(1.5)} strokeDasharray={`${px(4)} ${px(3)}`} />
                </g>
              );
            })}

            {/* Darts, pleats and gathers: drawn as on a printed pattern, the cloth a dart or a pleat takes in tinted; the one put on (not its copy on the other half) is pointed at, selected, and set by its handles. */}
            {(pattern.shaping ?? []).map((p, k) => {
              const slot = layout.slots.find((sl) => sl.id === p.piece);
              const marks = slot && shapingMarks(pattern, p);
              const own = shapes[p.source];
              if (!slot || !marks || !own) return null;
              const T = ([x, y]: P2) => `${x + slot.ox},${slot.oy - y}`;
              const original = own.piece === p.piece && own.edge === p.edge;
              const hot = original && (hotShape === p.source || selectedShape === p.source);
              const color = SHAPE[p.kind];
              const width = px(hot ? 2.2 : 1.5);
              const edge = pattern.pieces.find((q) => q.id === p.piece)?.edges.find((e) => e.id === p.edge);
              const o = edge && p.kind !== "gather" ? openingOf(edge, p, 0) : null;
              const head = (from: P2, to: P2) => {
                const dx = to[0] - from[0], dy = to[1] - from[1], l = Math.hypot(dx, dy) || 1, h = Math.min(0.6, l * 0.4);
                const ux = dx / l, uy = dy / l;
                return [to, [to[0] - ux * h - uy * h * 0.45, to[1] - uy * h + ux * h * 0.45], [to[0] - ux * h + uy * h * 0.45, to[1] - uy * h - ux * h * 0.45]] as P2[];
              };
              const select = (e: React.PointerEvent) => {
                if (tool || !original) return;
                e.stopPropagation();
                setSelected(null);
                setSelectedClasp(null);
                setSelectedBelt(null);
                setSelectedShape(p.source);
                setDock("shaping");
              };
              // The handles of the one selected: its middle on the edge, the sides of its opening, its point; the ends of gathers.
              const handles: { part: ShapePart; at: P2 }[] =
                !original || selectedShape !== p.source || tool
                  ? []
                  : p.kind === "gather"
                    ? marks.notches.map((n, i) => ({ part: i ? ("to" as const) : ("from" as const), at: n.p }))
                    : o
                      ? [
                          { part: "mid", at: o.mid },
                          { part: "a", at: o.legA[0] },
                          { part: "b", at: o.legB[o.legB.length - 1] },
                          { part: "apex", at: p.kind === "dart" ? o.apex : [o.mid[0] + o.normal[0] * Math.max(p.length, 1.5), o.mid[1] + o.normal[1] * Math.max(p.length, 1.5)] },
                        ]
                      : [];
              return (
                <g key={`shape${k}`} style={{ cursor: original && !tool ? "pointer" : undefined }} pointerEvents={tool ? "none" : "auto"} onPointerDown={select} onPointerEnter={() => original && setHotShape(p.source)} onPointerLeave={() => setHotShape((i) => (i === p.source ? null : i))}>
                  {o && <polygon points={[...o.legA, ...o.legB.slice(1)].map(T).join(" ")} fill={color} fillOpacity={hot ? 0.22 : 0.12} stroke="none" />}
                  {/* A wider invisible line to point at it. */}
                  {[...marks.lines, ...marks.dashed, ...(marks.wave ? [marks.wave] : [])].map((l, i) => (
                    <polyline key={`h${i}`} points={l.map(T).join(" ")} fill="none" stroke="transparent" strokeWidth={px(12)} />
                  ))}
                  {marks.lines.map((l, i) => (
                    <polyline key={`l${i}`} points={l.map(T).join(" ")} fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" />
                  ))}
                  {marks.dashed.map((l, i) => (
                    <polyline key={`d${i}`} points={l.map(T).join(" ")} fill="none" stroke={color} strokeWidth={width} strokeDasharray={`${px(5)} ${px(3)}`} />
                  ))}
                  {marks.wave && <polyline points={marks.wave.map(T).join(" ")} fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" />}
                  {marks.arrows.map(([from, to], i) => (
                    <g key={`a${i}`} pointerEvents="none">
                      <polyline points={[from, to].map(T).join(" ")} fill="none" stroke={color} strokeWidth={px(1.2)} />
                      <polygon points={head(from, to).map(T).join(" ")} fill={color} />
                    </g>
                  ))}
                  {marks.holes.map((h, i) => (
                    <circle key={`o${i}`} cx={h[0] + slot.ox} cy={slot.oy - h[1]} r={px(2.5)} fill="white" stroke={color} strokeWidth={px(1.2)} pointerEvents="none" />
                  ))}
                  {marks.notches.map(({ p: at, tangent }, i) => {
                    const out: P2 = [tangent[1], -tangent[0]];
                    return <line key={`n${i}`} x1={at[0] + slot.ox} y1={slot.oy - at[1]} x2={at[0] + out[0] * px(9) + slot.ox} y2={slot.oy - at[1] - out[1] * px(9)} stroke={color} strokeWidth={px(2)} pointerEvents="none" />;
                  })}
                  {handles.map(({ part, at }) => (
                    <circle
                      key={part}
                      cx={at[0] + slot.ox}
                      cy={slot.oy - at[1]}
                      r={px(part === "mid" ? SHAPE.handle + 1 : SHAPE.handle)}
                      fill={part === "apex" || part === "mid" ? color : "white"}
                      stroke={color}
                      strokeWidth={px(1.5)}
                      style={{ cursor: part === "mid" || part === "a" || part === "b" || part === "from" || part === "to" ? "ew-resize" : "move" }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        (e.currentTarget as Element).setPointerCapture(e.pointerId);
                        shapeDrag.current = { index: p.source, part };
                      }}
                      onPointerMove={(e) => shapeDrag.current && dragShape(e.clientX, e.clientY)}
                      onPointerUp={dropShape}
                      onPointerCancel={dropShape}
                    />
                  ))}
                </g>
              );
            })}

            {/* Belts: their edges drawn over, and their elasticity written by the edge they were put on. */}
            {worn.map(({ belt, ring }) => {
              const i = beltIndex(belt), hot = hotBelt === i || selectedBelt === i;
              return (
                <g
                  key={`belt${i}`}
                  style={{ cursor: "pointer" }}
                  onPointerDown={(e) => {
                    if (tool) return;
                    e.stopPropagation();
                    setSelected(null);
                    setSelectedClasp(null);
                    setSelectedBelt(i);
                    setDock("extras");
                  }}
                  onPointerEnter={() => setHotBelt(i)}
                  onPointerLeave={() => setHotBelt((k) => (k === i ? null : k))}
                >
                  {ring.map(({ piece, edge }) => {
                    const slot = layout.slots.find((sl) => sl.id === piece);
                    const pts = slot && pattern.pieces.find((q) => q.id === piece)?.edges.find((q) => q.id === edge)?.pts;
                    if (!slot || !pts) return null;
                    const d = pts.map(([x, y]) => `${x + slot.ox},${slot.oy - y}`).join(" ");
                    const mid = pts[Math.floor(pts.length / 2)];
                    return (
                      <g key={`${piece}/${edge}`}>
                        <polyline points={d} fill="none" stroke="transparent" strokeWidth={px(14)} />
                        <polyline points={d} fill="none" stroke={BELT.color} strokeWidth={px(hot ? 5.5 : 4)} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
                        <polyline points={d} fill="none" stroke="white" strokeWidth={px(1)} strokeDasharray={`${px(4)} ${px(4)}`} pointerEvents="none" />
                        {piece === belt.piece && edge === belt.edge && (
                          <text x={mid[0] + slot.ox} y={slot.oy - mid[1] + px(18)} fontSize={px(11)} textAnchor="middle" fill={BELT.color} stroke="white" strokeWidth={px(3)} paintOrder="stroke" pointerEvents="none" fontWeight={600}>
                            {t.belt} · {stretchLabel(belt.stretch)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* Clasps: a dot where each starts, a ring where it fastens on the piece's twin, a dashed line between the two. */}
            {clasps.map((c, i) => {
              const a = claspMark(c.a), b = claspMark(c.b);
              if (!a || !b || isRow(c)) return null;
              const hot = hotClasp === i || selectedClasp === i;
              const events = {
                style: { cursor: "pointer" },
                onPointerDown: (e: React.PointerEvent) => {
                  if (tool) return;
                  e.stopPropagation();
                  setSelected(null);
                  setSelectedBelt(null);
                  setSelectedClasp(i);
                  setDock("extras");
                },
                onPointerEnter: () => setHotClasp(i),
                onPointerLeave: () => setHotClasp((k) => (k === i ? null : k)),
              };
              return (
                <g key={i}>
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={CLASP.color} strokeWidth={px(hot ? 2.5 : 1.5)} strokeDasharray={`${px(5)} ${px(3)}`} pointerEvents="none" />
                  {[a, b].map((m, k) => (
                    <g key={k} {...events}>
                      <circle cx={m.x} cy={m.y} r={px(12)} fill="transparent" />
                      {m.twin ? (
                        <circle cx={m.x} cy={m.y} r={px(hot ? 9.5 : 8.5)} fill="none" stroke={CLASP.color} strokeWidth={px(2)} />
                      ) : (
                        <circle cx={m.x} cy={m.y} r={px(hot ? 6 : 5)} fill={CLASP.color} stroke="white" strokeWidth={px(1.5)} />
                      )}
                    </g>
                  ))}
                </g>
              );
            })}
            {pending && <circle cx={pending.x} cy={pending.y} r={px(5)} fill={CLASP.color} stroke="white" strokeWidth={px(1.5)} pointerEvents="none" />}
            {/* Closures: buttonholes, buttons, snaps and zips where they go (FastenerTool.tsx). */}
            <FastenerLayer
              pattern={pattern}
              clasps={clasps}
              slots={layout.slots}
              px={px}
              hot={hotClasp}
              selected={selectedClasp}
              pending={fastener.pending}
              busy={!!tool}
              onHot={setHotClasp}
              onSelect={(i) => {
                if (tool) return;
                setSelected(null);
                setSelectedBelt(null);
                setSelectedClasp(i);
                setDock("extras");
              }}
            />
            {/* The edge whose bubble is open. */}
            {edgeSpot &&
              (() => {
                const slot = layout.slots.find((sl) => sl.id === spot!.piece);
                return slot ? <polyline points={edgeSpot.pts.map(([x, y]) => `${x + slot.ox},${slot.oy - y}`).join(" ")} fill="none" stroke="#c0643e" strokeWidth={px(5)} strokeLinecap="round" strokeLinejoin="round" strokeOpacity={0.75} pointerEvents="none" /> : null;
              })()}
            {/* What a click would take: the edge to sew. */}
            {aimed &&
              (seaming ? [aimed] : []).map(({ piece, edge }) => {
                const slot = layout.slots.find((sl) => sl.id === piece);
                const pts = slot && pattern.pieces.find((q) => q.id === piece)?.edges.find((q) => q.id === edge)?.pts;
                return slot && pts ? (
                  <polyline key={`aim/${piece}/${edge}`} points={pts.map(([x, y]) => `${x + slot.ox},${slot.oy - y}`).join(" ")} fill="none" stroke="#c0643e" strokeWidth={px(5)} strokeLinecap="round" strokeLinejoin="round" strokeOpacity={0.75} pointerEvents="none" />
                ) : null;
              })}
            {seaming &&
              [...(seaming.a ? [seaming.a, ...seaming.more] : []), ...(stretching ? [{ piece: stretching.piece, edge: stretching.edge, range: [Math.min(stretching.from, stretching.to), Math.max(stretching.from, stretching.to)] as [number, number] }] : [])].map((side, k) => {
                const slot = layout.slots.find((sl) => sl.id === side.piece);
                const whole = slot && pattern.pieces.find((q) => q.id === side.piece)?.edges.find((q) => q.id === side.edge)?.pts;
                // A stretch of the edge only, when one was dragged along it.
                const pts = whole && side.range ? stretchOf(whole, side.range[0], side.range[1]) : whole;
                // The first edge, then those to sew to it (Maj), dashed.
                return slot && pts && pts.length > 1 ? <polyline key={`seam/${k}`} points={pts.map(([x, y]) => `${x + slot.ox},${slot.oy - y}`).join(" ")} fill="none" stroke="#c0643e" strokeWidth={px(6)} strokeLinecap="round" strokeOpacity={0.7} strokeDasharray={k && k <= seaming.more.length ? `${px(10)} ${px(6)}` : undefined} pointerEvents="none" /> : null;
              })}
          </svg>
        )}

        {/* What can be done where the drawing was clicked. */}
        {spot && spotAt && size && (
          <Bubble x={spotAt.x} y={spotAt.y} room={size} label={spotAt.title}>
            <div className="flex items-start gap-2">
              <p className="mr-auto min-w-0">
                <span className="block text-sm font-semibold first-letter:uppercase">{spotAt.title}</span>
                <span className="block text-[11px] leading-snug text-muted">{spotAt.about}</span>
              </p>
              <IconButton small label={t.closeBubble} onClick={() => setSpot(null)}>
                <path d="M5 5l10 10M15 5L5 15" />
              </IconButton>
            </div>
            {edgeSpot && (
              <div className="mt-2 flex items-center gap-1 rounded-full border border-line bg-white p-0.5" title={edgeSpot.shorter || edgeSpot.longer ? (edgeSpot.mates ? t.withMate : undefined) : t.fixed}>
                <IconButton label={t.shorten(u.length(EDGE_STEP[u.units]))} disabled={!edgeSpot.shorter} onClick={() => edgeSpot.shorter && onCommit(edgeSpot.shorter)}>
                  <path d="M4.5 10h11" />
                </IconButton>
                <span className="flex-1 text-center text-base font-semibold tabular-nums" aria-live="polite">{u.length(edgeSpot.length)}</span>
                <IconButton label={t.lengthen(u.length(EDGE_STEP[u.units]))} disabled={!edgeSpot.longer} onClick={() => edgeSpot.longer && onCommit(edgeSpot.longer)}>
                  <path d="M10 4.5v11M4.5 10h11" />
                </IconButton>
              </div>
            )}
            {spotRing && (
              <label className="mt-2 flex items-center justify-between gap-3">
                <span className="font-medium">{t.finish}</span>
                <FinishSelect pattern={pattern} finishes={allowances.finishes} ring={spotRing.ring} kind={spotRing.kind} onFinishes={onFinishes} />
              </label>
            )}
            {actions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {actions.map((a) => (
                  <BubbleAction key={a.id} label={a.label} title={a.title} icon={a.icon} active={a.active} onClick={a.run} />
                ))}
              </div>
            )}
            {closures && (
              <FastenerMenu
                onPick={(kind) => {
                  chooseTool(null);
                  fastener.start(kind);
                }}
              />
            )}
          </Bubble>
        )}

        {issues.length > 0 && (
          <div className="absolute inset-x-3 top-3 rounded-lg border border-[#e6b4ae] bg-[#fdecea]/95 px-3 py-2 text-xs text-[#8f2a1f] shadow-sm" role="alert">
            {issues.map((i) => (
              <p key={i.message}>{i.message}</p>
            ))}
            <p className="mt-0.5 text-[11px] opacity-80">{t.invalid}</p>
          </div>
        )}

        {/* The "Couture" tool's second edge pointed at, here or on the garment: how the two lengths compare, by the pointer. */}
        {seamGap && <SeamGap {...seamGap} />}

        {/* What the tool chosen waits for, or the point under the pointer. */}
        {(tool || (focus && focusDelta)) ? (
          <p className="pointer-events-none absolute bottom-3 left-3 max-w-[calc(100%-13rem)] rounded-lg border border-line bg-white/95 px-2.5 py-1.5 text-xs leading-snug shadow-sm">
            {seaming ? (
              <>
                <span className="font-semibold">{t.seam}</span> · {seaming.more.length ? t.seamMore(seaming.more.length) : seaming.a ? t.seamSecond : t.seamFirst}
              </>
            ) : placing ? (
              <>
                <span className="font-semibold">{t.clasp}</span> · {placing.a ? t.claspSecond : t.claspFirst}
              </>
            ) : fastener.status ? (
              <>
                <span className="font-semibold">{fastener.status.name}</span> · {fastener.status.help}
              </>
            ) : (
              focus &&
              focusDelta && (
                <>
                  <span className="font-semibold">{term(focus.label)}</span> · {pieceName(focus)} · <span className="tabular-nums">Δ {signed(focusDelta[0])} / {signed(focusDelta[1])} {u.symbol}</span>
                </>
              )
            )}
            {tool && (
              <>
                <span className="text-muted">{t.escape}</span>
                <button type="button" onClick={() => chooseTool(null)} title={t.stop} aria-label={t.stop} className="pointer-events-auto ml-1.5 inline-grid size-5 place-items-center rounded-full align-middle text-muted transition-colors hover:bg-canvas hover:text-ink">
                  <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                    <path d="M5 5l10 10M15 5L5 15" />
                  </svg>
                </button>
              </>
            )}
          </p>
        ) : (
          !spot && <p className="pointer-events-none absolute bottom-3 left-3 hidden max-w-[calc(100%-13rem)] px-1 py-1.5 text-xs leading-snug text-muted md:block">{t.hint}</p>
        )}

        {/* The view, and the gestures for whoever asks. */}
        <div className="absolute bottom-3 right-3 z-10 flex items-center gap-0.5 rounded-full border border-line bg-panel/95 p-1 shadow-sm backdrop-blur">
          <IconButton label={t.zoomOut} onClick={() => zoomBy(1 / 1.3)}>
            <path d="M4.5 10h11" />
          </IconButton>
          <IconButton label={t.zoomIn} onClick={() => zoomBy(1.3)}>
            <path d="M10 4.5v11M4.5 10h11" />
          </IconButton>
          <IconButton
            label={t.fit}
            onClick={() => {
              setView(fit());
              setFitted(size);
            }}
          >
            <path d="M4 7.5V4h3.5M12.5 4H16v3.5M16 12.5V16h-3.5M7.5 16H4v-3.5" />
          </IconButton>
          <IconButton label={t.rulers} aria-pressed={tracing} active={tracing} onClick={() => setTracing((on) => !on)}>
            <path d="M3 13 13 3l4 4L7 17zM6.5 9.5 8 11M9 7l1.5 1.5M11.5 4.5 13 6" />
          </IconButton>
          <span className="mx-0.5 h-4 w-px shrink-0 bg-line" aria-hidden />
          <IconButton label={t.gestures} aria-expanded={help} active={help} onClick={() => { setAdding(false); setHelp((h) => !h); }}>
            <path d="M7.5 7.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8" />
            <path d="M10 14.6v.1" />
          </IconButton>
          {help && (
            <dl className="absolute bottom-full right-0 mb-2 grid w-80 grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 rounded-xl border border-line bg-panel p-3 text-xs shadow-lg">
              {(free ? t.freeGestures : t.draftGestures)
                .concat([t.pointGesture])
                .concat(t.viewGestures)
                .map(([gesture, effect]) => (
                  <div key={gesture} className="contents">
                    <dt className="font-medium">{gesture}</dt>
                    <dd className="text-muted">{effect}</dd>
                  </div>
                ))}
            </dl>
          )}
        </div>
      </div>

      </div>

      {/* Under the drawing, across the panel: the seams, the pieces of a drawn pattern, the accessories — one list at a time, or none. */}
      <div className={`border-t border-line bg-panel ${mode === "cut" ? "hidden" : ""}`}>
        <div className="flex items-center gap-5 px-4" role="tablist" aria-label={t.details}>
          {(
            [
              { id: "seams", label: t.seams, count: checks.length, warn: checks.some((c) => c.warn || (!!free && twisted.has(c.seam))) },
              ...(free ? [{ id: "pieces", label: t.pieces, count: free.pieces.length, warn: false }] : []),
              ...(shapers.length ? [{ id: "shaping", label: t.shaping, count: shaping.length, warn: false }] : []),
              ...(accessories.length ? [{ id: "extras", label: t.accessories, count: clasps.length + belts.length + pockets.length, warn: false }] : []),
              ...(finishCount ? [{ id: "finishes", label: t.finishes, count: finishCount, warn: false }] : []),
            ] as { id: Dock; label: string; count: number; warn: boolean }[]
          ).map((d) => (
            <button
              key={d.id}
              type="button"
              role="tab"
              aria-selected={dock === d.id}
              onClick={() => setDock(dock === d.id ? null : d.id)}
              className="flex items-center gap-1.5 border-b-2 border-transparent py-2 text-xs font-medium text-muted transition-colors hover:text-ink aria-selected:border-ink aria-selected:text-ink"
            >
              {d.label}
              <span className={`rounded-full px-1.5 py-px text-[10px] tabular-nums ${d.warn ? "bg-[#fdecea] font-semibold text-[#b2442f]" : "bg-canvas text-muted"}`} title={d.warn ? t.mismatch : undefined}>
                {d.count}
              </span>
            </button>
          ))}
          <IconButton label={dock ? t.fold : t.unfold} className="ml-auto" onClick={() => setDock(dock ? null : "seams")}>
            <path d={dock ? "M5 8l5 5 5-5" : "M5 12l5-5 5 5"} />
          </IconButton>
        </div>

        {dock && (
          <div className="max-h-56 overflow-y-auto border-t border-line px-4 py-2 text-xs" role="tabpanel">
            {dock === "seams" && (
              <>
                {/* The seams proposed for the free edges (grey threads on the garment): all at once, or one by one. */}
                {free && proposals.length > 0 && (
                  <div className="-mx-2 mb-1.5 rounded-md border border-dashed border-line px-2 py-1.5">
                    <div className="flex items-center gap-2">
                      <span className="flex-1 text-[11px] font-semibold">
                        {t.proposed} <span className="font-normal tabular-nums text-muted">{proposals.length}</span>
                      </span>
                      <button
                        type="button"
                        title={t.sewAllTitle}
                        onClick={() => onFree(proposals.reduce((drawing, p) => addSeam(drawing, p.a, p.b, p.reverse), free))}
                        className="rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-medium text-white transition-opacity hover:opacity-85"
                      >
                        {t.sewAll}
                      </button>
                    </div>
                    <ul className="mt-1">
                      {proposals.map((p, k) => {
                        const name = (id: string) => pattern.pieces.find((q) => q.id === id)?.name ?? "?";
                        const la = edgeLength(p.a), lb = edgeLength(p.b);
                        return (
                          <li key={`${sideKey(p.a)}-${sideKey(p.b)}`} className="flex items-center gap-2 py-0.5 text-[11px]" onPointerEnter={() => setHotProposal(k)} onPointerLeave={() => setHotProposal((h) => (h === k ? null : h))}>
                            <span className="h-px w-4 shrink-0 border-t border-dashed border-muted" aria-hidden />
                            <span className="min-w-0 flex-1 truncate">
                              {name(p.a.piece)} ↔ {name(p.b.piece)}
                            </span>
                            {la !== null && lb !== null && (
                              <span className="shrink-0 tabular-nums text-muted">
                                {u.number(la)} / {u.length(lb)}
                              </span>
                            )}
                            <button type="button" title={t.sewOneTitle} onClick={() => onFree(addSeam(free, p.a, p.b, p.reverse))} className="shrink-0 rounded-full border border-line px-2 text-[11px] transition-colors hover:border-ink">
                              {t.sewOne}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
                {/* "Monter pas à pas": the garment sewn again up to one step of its assembly, then the next. */}
                {montage.stages.length > 1 &&
                  (montage.step === null ? (
                    <button type="button" title={t.montageTitle} onClick={() => montage.go(0)} className="mb-1.5 rounded-full border border-line px-2.5 py-1 text-[11px] font-medium text-muted transition-colors hover:border-ink hover:text-ink">
                      {t.montage}
                    </button>
                  ) : (
                    <div className="-mx-2 mb-1.5 flex items-center gap-1 rounded-md bg-white px-2 py-1.5" role="status">
                      <IconButton small label={t.montagePrev} disabled={montage.step === 0} onClick={() => montage.go(montage.step! - 1)}>
                        <path d="M12 5l-5 5 5 5" />
                      </IconButton>
                      <span className="min-w-0 flex-1 text-[11px] leading-snug">
                        <span className="tabular-nums text-muted">
                          {montage.step + 1}/{montage.stages.length} ·{" "}
                        </span>
                        {montage.stages[montage.step].text.replace(/^\d+\.\s*/, "")}
                      </span>
                      <IconButton small label={montage.step + 1 < montage.stages.length ? t.montageNext : t.montageAll} onClick={() => montage.go(montage.step! + 1 < montage.stages.length ? montage.step! + 1 : null)}>
                        <path d="M8 5l5 5-5 5" />
                      </IconButton>
                      <IconButton small label={t.montageAll} onClick={() => montage.go(null)}>
                        <path d="M5 5l10 10M15 5L5 15" />
                      </IconButton>
                    </div>
                  ))}
                {checks.length > 0 && (
                  <ul className="divide-y divide-line">
                    {checks.map((c) => {
                      const seam = pattern.seams.find((x) => x.id === c.seam);
                      const drawn = free ? freeSeams(free).find((x) => x.id === c.seam)?.seam : undefined;
                      return (
                        <li
                          key={c.id}
                          className={`-mx-2 flex cursor-default items-center gap-3 rounded-md px-2 py-1.5 ${shownSeam === c.id ? "bg-white" : ""}`}
                          onPointerEnter={() => setHoverSeam(c.id)}
                          onPointerLeave={() => setHoverSeam(null)}
                        >
                          <span className="h-1 w-4 shrink-0 rounded-full" style={{ background: (seam && colorOf(seam.a.piece, seam.a.edge)) ?? "var(--color-muted)" }} aria-hidden />
                          <span className="min-w-0 flex-1 truncate" title={term(c.label)}>
                            {term(c.label)}
                          </span>
                          <span className="shrink-0 tabular-nums text-muted">
                            {u.number(c.a)} / {u.length(c.b)}
                          </span>
                          <span
                            className={`w-20 shrink-0 text-right tabular-nums ${c.warn ? "font-semibold" : "text-muted"} ${c.warn && !(free && c.kind === "match") ? "text-[#b2442f]" : ""}`}
                            // A drawing's seam: green, orange where the longer edge is eased in, red beyond (as the "Couture" tool tells it).
                            style={free && c.kind === "match" && c.warn ? { color: GAP_COLORS[seamGapTone(c.diff)].ink } : undefined}
                            title={c.kind === "match" ? (free && c.warn ? t.gapEased : t.gap) : undefined}
                          >
                            {c.gathers ? (
                              t.gathersSeam
                            ) : (
                              <>
                                {c.kind === "ease" && <Term id="embu">{t.ease}</Term>}
                                {c.kind === "stretch" && t.stretched}
                                {c.kind !== "match" && " "}
                                {signed(c.diff)}
                              </>
                            )}
                          </span>
                          {free && drawn && (
                            <span className="flex shrink-0 items-center">
                              {c.kind === "match" && c.warn && (
                                // The longer edge made as long as the other: its last point goes back.
                                <IconButton
                                  small
                                  label={t.trim(u.length(Math.abs(c.diff)))}
                                  onClick={() => {
                                    const longer = c.diff > 0 ? drawn.b : drawn.a;
                                    onFree(trimEdge(free, longer.piece, longer.edge, Math.abs(c.diff)));
                                  }}
                                >
                                  <path d="M3 10h10M10 7l3 3-3 3M16 5v10" />
                                </IconButton>
                              )}
                              {twisted.has(c.seam) ? (
                                // Its edges cross on the garment: flipping it straightens it.
                                <button
                                  type="button"
                                  title={t.twisted(term(c.label))}
                                  aria-label={t.twisted(term(c.label))}
                                  onClick={() => onFree(flipSeam(free, drawn))}
                                  className="mr-0.5 flex h-6 items-center gap-1 rounded-full bg-[#fdecea] px-2 text-[11px] font-semibold text-[#b2442f] transition-colors hover:bg-[#f9d9d4]"
                                >
                                  <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                    <path d="M4 7.5h11M12 4.5l3 3-3 3M16 12.5H5M8 9.5l-3 3 3 3" />
                                  </svg>
                                  {t.twist}
                                </button>
                              ) : (
                                <IconButton small label={t.flip(term(c.label))} onClick={() => onFree(flipSeam(free, drawn))}>
                                  <path d="M4 7.5h11M12 4.5l3 3-3 3M16 12.5H5M8 9.5l-3 3 3 3" />
                                </IconButton>
                              )}
                              <IconButton small label={t.unpick(term(c.label))} onClick={() => onFree(removeSeam(free, drawn))}>
                                <path d="M5 5l10 10M15 5L5 15" />
                              </IconButton>
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
                <p className="pt-1.5 text-[11px] leading-snug text-muted">
                  <Gloss>
                    {free ? (checks.length ? t.freeSeamsNote : t.noSeam) : t.draftSeamsNote}
                  </Gloss>
                </p>
              </>
            )}

            {dock === "finishes" && (
              <div className="py-1">
                <FinishList pattern={pattern} finishes={allowances.finishes} onFinishes={onFinishes} active={hotRing} onHover={(ring) => setHotRing(ring?.key ?? null)} />
              </div>
            )}
            {dock === "pieces" && free && (
              <ul className="divide-y divide-line">
                {free.pieces.map((piece) => (
                  <li
                    key={piece.id}
                    className={`-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 ${piece.name === shownPiece ? "bg-white" : ""}`}
                    onPointerEnter={() => setHotPiece(piece.id)}
                    onPointerLeave={() => setHotPiece((id) => (id === piece.id ? null : id))}
                  >
                    <span className="min-w-0 flex-1 truncate font-medium" title={piece.name}>
                      {piece.name}
                    </span>
                    {/* Where it is worn: the height of its top under the shoulder line (or the top of the arm). */}
                    <span className="flex shrink-0 items-center gap-0.5 text-muted" title={t.heightTitle}>
                      <span className="mr-1 tabular-nums">
                        {t.topAt(u.length(Math.max(0, -Math.max(...(pattern.pieces.find((q) => q.id === piece.id)?.edges.flatMap((e) => e.pts.map((pt) => pt[1])) ?? [0]))), 0))}
                      </span>
                      <IconButton small label={t.raise(piece.name, u.length(5, 0))} onClick={() => onFree(movePiece(free, piece.id, 5))}>
                        <path d="M10 15.5v-11M5.5 9 10 4.5 14.5 9" />
                      </IconButton>
                      <IconButton small label={t.lower(piece.name, u.length(5, 0))} onClick={() => onFree(movePiece(free, piece.id, -5))}>
                        <path d="M10 4.5v11M5.5 11l4.5 4.5 4.5-4.5" />
                      </IconButton>
                    </span>
                    <select
                      value={piece.zone}
                      onChange={(e) => onFree(setZone(free, piece.id, e.target.value as HumanZone))}
                      title={t.zoneTitle}
                      aria-label={t.zoneOf(piece.name)}
                      className="w-36 shrink-0 rounded-md border border-line bg-white px-1.5 py-1 text-xs"
                    >
                      {(Object.keys(ZONES) as HumanZone[]).map((zone) => (
                        <option key={zone} value={zone}>
                          {ZONES[zone]}
                        </option>
                      ))}
                    </select>
                    <IconButton small label={t.removePiece(piece.name)} disabled={free.pieces.length <= 1} onClick={() => { onFree(removePiece(free, piece.id)); setView(null); }}>
                      <path d="M5 5l10 10M15 5L5 15" />
                    </IconButton>
                  </li>
                ))}
              </ul>
            )}

            {dock === "shaping" && (
              <>
                <ul className="divide-y divide-line">
                  {shaping.map((item, i) => {
                    const lies = (pattern.shaping ?? []).some((p) => p.source === i);
                    const name = item.kind === "dart" ? t.dart : item.kind === "pleat" ? (item.style === "box" ? t.box : t.knife) : t.gather;
                    const host = term(pattern.pieces.find((p) => p.id === item.piece)?.name ?? item.piece);
                    const how = item.kind === "gather" && lies ? gathered(pattern, item) : null;
                    const step = (key: "width" | "length", by: number) => {
                      if (item.kind === "gather") return;
                      const size = item.kind === "dart" ? DART : PLEAT;
                      const v = Math.round(Math.min(size.max[key], Math.max(size.min[key], item[key] + by)) * 10) / 10;
                      adjustShape(i, { ...item, [key]: v });
                    };
                    return (
                      <li
                        key={`shape${i}`}
                        className={`-mx-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-2 py-1.5 ${hotShape === i || selectedShape === i ? "bg-white" : ""} ${lies ? "" : "opacity-50"}`}
                        onPointerEnter={() => setHotShape(i)}
                        onPointerLeave={() => setHotShape((k) => (k === i ? null : k))}
                        onClick={() => {
                          setSelectedShape(i);
                          // Its handles are on its piece.
                          if (current !== null && drawnPieces.some(({ piece }) => piece.id === item.piece)) setChosen(item.piece);
                        }}
                      >
                        <span className="h-1 w-4 shrink-0 rounded-full" style={{ background: SHAPE[item.kind] }} aria-hidden />
                        <span className="min-w-0 flex-1 truncate">
                          <span className="font-medium">{name}</span> · {host}
                        </span>
                        {item.kind === "gather" ? (
                          <span className="shrink-0 tabular-nums text-muted" title={how ? undefined : t.nothingTitle}>
                            {how ? t.gatherTo(u.length(how.length), u.length(how.to)) : t.nothing}
                          </span>
                        ) : (
                          <>
                            <Stepper
                              title={item.kind === "dart" ? t.dartOpening : t.depth}
                              value={u.length(item.width)}
                              less={t.narrower}
                              more={t.wider}
                              onLess={() => step("width", -(item.kind === "dart" ? DART : PLEAT).step)}
                              onMore={() => step("width", (item.kind === "dart" ? DART : PLEAT).step)}
                            />
                            <Stepper
                              title={item.kind === "dart" ? t.length : t.stitched}
                              value={item.kind === "pleat" && item.length === 0 ? t.basted : u.length(item.length)}
                              less={t.shorter}
                              more={t.longer}
                              onLess={() => step("length", -1)}
                              onMore={() => step("length", item.kind === "pleat" && item.length === 0 ? 3 : 1)}
                            />
                            {item.kind === "pleat" && (
                              <IconButton small label={t.toggleStyle} onClick={() => adjustShape(i, { ...item, style: item.style === "box" ? "knife" : "box" })}>
                                <path d={item.style === "box" ? "M3 6h14M6 6v9M10 6v9M14 6v9" : "M3 6h14M6 6v9M10 6l3 9M14 6v9"} />
                              </IconButton>
                            )}
                            {(item.kind === "dart" || item.style === "knife") && (
                              <IconButton small label={t.press} onClick={() => adjustShape(i, { ...item, press: item.press > 0 ? -1 : 1 })}>
                                <path d="M4 7.5h11M12 4.5l3 3-3 3M16 12.5H5M8 9.5l-3 3 3 3" />
                              </IconButton>
                            )}
                          </>
                        )}
                        <IconButton small label={t.removeShape(name)} onClick={() => removeShape(i)}>
                          <path d="M5 5l10 10M15 5L5 15" />
                        </IconButton>
                      </li>
                    );
                  })}
                </ul>
                {shaping.length === 0 && <p className="py-1 text-[11px] leading-snug text-muted">{t.noShaping}</p>}
              </>
            )}

            {dock === "extras" && (
              <>
                <ul className="divide-y divide-line">
                  {worn.map(({ belt: b, ring }) => {
                    const i = beltIndex(b);
                    const length = ringLength(pattern, ring) * (1 + Math.min(0, b.stretch));
                    const stretch = (by: number) =>
                      onBelts(belts.map((x) => (x === b ? { ...x, stretch: Math.round(Math.max(BELT_STRETCH.min, Math.min(BELT_STRETCH.max, x.stretch + by)) * 100) / 100 } : x)));
                    return (
                      <li
                        key={`belt${i}`}
                        className={`-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 ${hotBelt === i || selectedBelt === i ? "bg-white" : ""}`}
                        onPointerEnter={() => setHotBelt(i)}
                        onPointerLeave={() => setHotBelt(null)}
                      >
                        <span className="h-1 w-4 shrink-0 rounded-full" style={{ background: BELT.color }} aria-hidden />
                        <span className="min-w-0 flex-1 truncate">
                          <span className="font-medium">{t.belt}</span> · {beltName(b)}
                        </span>
                        <span className="shrink-0 tabular-nums text-muted">{u.length(length)}</span>
                        <span className="flex shrink-0 items-center rounded-full border border-line bg-white">
                          <IconButton small label={t.tighten} onClick={() => stretch(-BELT_STRETCH.step)}>
                            <path d="M4.5 10h11" />
                          </IconButton>
                          <span className="w-24 text-center tabular-nums">
                            <Gloss>{stretchLabel(b.stretch)}</Gloss>
                          </span>
                          <IconButton small label={t.loosen} onClick={() => stretch(BELT_STRETCH.step)}>
                            <path d="M10 4.5v11M4.5 10h11" />
                          </IconButton>
                        </span>
                        <IconButton small label={t.removeBelt} onClick={() => removeBelt(i)}>
                          <path d="M5 5l10 10M15 5L5 15" />
                        </IconButton>
                      </li>
                    );
                  })}
                  {clasps.map((c, i) =>
                    isRow(c) ? (
                      <FastenerItem
                        key={i}
                        pattern={pattern}
                        row={c}
                        lit={hotClasp === i || selectedClasp === i}
                        onHot={(on) => setHotClasp(on ? i : null)}
                        onChange={(row) => onClasps(clasps.map((x, k) => (k === i ? row : x)))}
                        onRemove={() => removeClasp(i)}
                      />
                    ) : (
                    <li
                      key={i}
                      className={`-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 ${hotClasp === i || selectedClasp === i ? "bg-white" : ""}`}
                      onPointerEnter={() => setHotClasp(i)}
                      onPointerLeave={() => setHotClasp(null)}
                    >
                      <span className="grid w-4 shrink-0 place-items-center" aria-hidden>
                        <span className="size-2 rounded-full" style={{ background: CLASP.color }} />
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-medium">{t.clasp}</span> · {claspName(c)}
                      </span>
                      <IconButton small label={t.removeClasp(claspName(c))} onClick={() => removeClasp(i)}>
                        <path d="M5 5l10 10M15 5L5 15" />
                      </IconButton>
                    </li>
                    ),
                  )}
                  {pockets.map((pocket, i) => {
                    const name = pockets.length > 1 ? `${t.pocket} ${i + 1}` : t.pocket;
                    const host = term(pattern.pieces.find((p) => p.id === pocket.piece)?.name ?? pocket.piece);
                    // Bigger or smaller by a centimetre each way, its opening where it is — as long as it still lies on its piece.
                    const resize = (by: number) => {
                      const next = { ...pocket, width: pocket.width + by, height: pocket.height + by };
                      if (next.width < POCKET_SIZE.min || next.width > POCKET_SIZE.max || !validPockets(pattern, [next]).length) return;
                      onPockets(pockets.map((x) => (x === pocket ? next : x)));
                    };
                    return (
                      <li
                        key={`pocket${i}`}
                        className={`-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 ${hotPocket === i ? "bg-white" : ""}`}
                        onPointerEnter={() => setHotPocket(i)}
                        onPointerLeave={() => setHotPocket((k) => (k === i ? null : k))}
                      >
                        <span className="grid w-4 shrink-0 place-items-center" aria-hidden>
                          <span className="size-2.5 rounded-[2px] border border-ink" />
                        </span>
                        <span className="min-w-0 flex-1 truncate">
                          <span className="font-medium">{name}</span> · {host}
                        </span>
                        <span className="flex shrink-0 items-center rounded-full border border-line bg-white">
                          <IconButton small label={t.narrow} onClick={() => resize(-1)}>
                            <path d="M4.5 10h11" />
                          </IconButton>
                          <span className="w-24 text-center tabular-nums">
                            {u.length(pocket.width, 0)} × {u.length(pocket.height, 0)}
                          </span>
                          <IconButton small label={t.widen} onClick={() => resize(1)}>
                            <path d="M10 4.5v11M4.5 10h11" />
                          </IconButton>
                        </span>
                        <IconButton small label={t.removePocket(name)} onClick={() => onPockets(pockets.filter((x) => x !== pocket))}>
                          <path d="M5 5l10 10M15 5L5 15" />
                        </IconButton>
                      </li>
                    );
                  })}
                </ul>
                {clasps.length + belts.length + pockets.length === 0 && <p className="py-1 text-[11px] leading-snug text-muted">{t.none(accessories.map((a) => t.quote(t[a.name])).join(t.or))}</p>}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

/** A value with a button on either side to make it less or more (a dart's opening, its length). */
function Stepper({ title, value, less, more, onLess, onMore }: { title: string; value: string; less: string; more: string; onLess: () => void; onMore: () => void }) {
  return (
    <span className="flex shrink-0 items-center rounded-full border border-line bg-white" title={title}>
      <IconButton small label={`${less} (${title})`} onClick={onLess}>
        <path d="M4.5 10h11" />
      </IconButton>
      <span className="w-14 text-center tabular-nums">{value}</span>
      <IconButton small label={`${more} (${title})`} onClick={onMore}>
        <path d="M10 4.5v11M4.5 10h11" />
      </IconButton>
    </span>
  );
}

/** A round button that is only an icon (20 × 20, drawn in lines): its label is its tooltip. */
function IconButton({ label, small, active, className, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; small?: boolean; active?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...rest}
      className={`grid shrink-0 place-items-center rounded-full transition-colors hover:bg-white hover:text-ink disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-muted ${small ? "size-6" : "size-7"} ${active ? "bg-white text-ink" : "text-muted"} ${className ?? ""}`}
    >
      <svg viewBox="0 0 20 20" className={small ? "size-3.5" : "size-4"} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}
