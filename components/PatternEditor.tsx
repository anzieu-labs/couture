"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BELT_STRETCH, ringLength, validBelts } from "@/lib/pattern/belt";
import { distanceToPiece, piecePointAt, piecePointPosition, twinPoint, validClasps } from "@/lib/pattern/clasp";
import { polylineLength, resample, type P2 } from "@/lib/pattern/curves";
import { constrain, SNAP, withDelta } from "@/lib/pattern/edit";
import { addPiece, addSeam, flipSeam, freeSeams, insertPoint, movePiece, removePiece, removePoint, removeSeam, setZone, straighten, ZONES, type FreePattern } from "@/lib/pattern/free";
import { cutPieces, type Allowances } from "@/lib/pattern/markings";
import { hasFeature, type GarmentDef, type GarmentParams } from "@/lib/pattern/garments";
import { POCKET, POCKET_SIZE, validPockets } from "@/lib/pattern/pocket";
import { NO_EDITS, seamSideLength, type Belt, type BodyMeasures, type Clasp, type Handle, type Pattern, type PatternEdits, type Piece, type PiecePoint, type Pocket, type Zone } from "@/lib/pattern/types";
import { outline, patternIssues } from "@/lib/pattern/validate";
import { messages, tr } from "@/lib/i18n";
import { term } from "@/lib/i18n/terms";
import { useUnits } from "./hooks/useSettings";
import { useT } from "./hooks/useT";
import { edgeColorer } from "./seamColors";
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
  /**
   * The user's own drawing when that is what is edited (lib/pattern/free.ts), and how this
   * editor changes it: points added and removed, edges bent, seams, pieces. Null for a draft.
   */
  free: FreePattern | null;
  onFree: (free: FreePattern) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  allowances: Allowances;
  onClose: () => void;
}

const NO_HIGHLIGHT: ReadonlySet<string> = new Set();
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
 * than its length written out has none, until the drawing is zoomed in.
 */
const LENGTHS = { off: 12, font: 11, figure: 6.5 };
const ZOOM = { min: 0.6, max: 80 }; // px per cm
/** Room left to the toolbar above the pieces and to the view's buttons under them, when they are framed (px). */
const INSET = { top: 48, bottom: 48 };
/** Clasps: their colour, and (screen px) how close to a piece a click counts and to its outline it snaps. */
const CLASP = { color: "#b83280", reach: 12, snap: 8 };
/** Belts: their colour, how close to an edge a click takes it (screen px), and what their edges are called. */
const BELT = { color: "#8a5a2b", reach: 12 };
/** The editor's words, in the three languages. */
const M = messages({
  fr: {
    edges: { waist: "taille", hem: "bas", neck: "encolure", arm: "emmanchure", cf: "bord devant", face: "bord de capuche" } as Record<string, string>,
    edge: "bord",
    rigid: "rigide",
    elastic: (pct: number) => `élastique +${pct} %`,
    gathered: (pct: number) => `fronce −${pct} %`,
    clasp: "Fermoir",
    claspWhat: "Deux points tenus ensemble : une cape fermée au cou.",
    belt: "Ceinture",
    beltWhat: "Un élastique le long d'un bord (taille, bas, encolure), sur tout son tour.",
    pocket: "Poche",
    pocketWhat: "Une poche plaquée : un rectangle cousu sur une pièce par trois côtés, ouvert en haut.",
    pocketHelp: "cliquer sur une pièce, là où va la poche",
    removePocket: (name: string) => `Supprimer ${name}`,
    widen: "Élargir la poche",
    narrow: "Rétrécir la poche",
    other: (a: string, b: string) => `${a} ↔ l'autre ${b}`,
    title: "Patron 2D",
    resetTitle: "Revenir au tracé d'origine (morphologie et coupe conservées)",
    reset: (n: number) => `Rétablir le tracé (${n})`,
    undo: "Annuler (⌘Z)",
    redo: "Rétablir (⇧⌘Z)",
    close: "Fermer l'éditeur",
    editor: "Éditeur de patron",
    tools: "Outils",
    piece: "Pièce",
    pieceTitle: "Ajouter une pièce au patron",
    newPiece: "Nouvelle pièce",
    newPieceHelp: "Un rectangle (ou une demi-capuche), posé sur la zone du corps choisie : à retailler ensuite.",
    seam: "Couture",
    seamTitle: "Coudre deux bords : cliquer un bord, puis celui auquel il se coud",
    invalid: "La 3D garde la dernière version valide.",
    seamSecond: "cliquer le bord auquel il se coud",
    seamFirst: "cliquer un bord",
    beltHelp: "cliquer un bord libre (taille, bas, encolure… pas une couture) : il devient élastique sur tout son tour",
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
    mismatch: "Des bords cousus n'ont pas la même longueur",
    fold: "Replier la liste",
    unfold: "Déplier la liste",
    gap: "Écart de longueur entre les deux bords",
    ease: "embu",
    flip: (seam: string) => `Inverser la couture ${seam} (si elle vrille)`,
    unpick: (seam: string) => `Découdre ${seam}`,
    freeSeamsNote: "Longueur des deux bords cousus, et leur écart : ils se cousent bien quand il est nul.",
    noSeam: "Aucune couture : outil « Couture », puis deux bords.",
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
    none: (tools: string) => `Aucun accessoire : choisir ${tools} dans les outils, puis cliquer sur le patron pour le poser.`,
    quote: (name: string) => `« ${name} »`,
    or: " ou ",
  },
  en: {
    edges: { waist: "waist", hem: "hem", neck: "neckline", arm: "armhole", cf: "front edge", face: "hood edge" },
    edge: "edge",
    rigid: "rigid",
    elastic: (pct: number) => `elastic +${pct} %`,
    gathered: (pct: number) => `gathered −${pct} %`,
    clasp: "Clasp",
    claspWhat: "Two points held together: a cape closed at the neck.",
    belt: "Belt",
    beltWhat: "An elastic along an edge (waist, hem, neckline), all the way round.",
    pocket: "Pocket",
    pocketWhat: "A patch pocket: a rectangle sewn onto a piece on three sides, open at the top.",
    pocketHelp: "click on a piece, where the pocket goes",
    removePocket: (name: string) => `Delete ${name}`,
    widen: "Make the pocket bigger",
    narrow: "Make the pocket smaller",
    other: (a: string, b: string) => `${a} ↔ the other ${b}`,
    title: "2D pattern",
    resetTitle: "Go back to the original drawing (body and fit kept)",
    reset: (n: number) => `Restore the drawing (${n})`,
    undo: "Undo (⌘Z)",
    redo: "Redo (⇧⌘Z)",
    close: "Close the editor",
    editor: "Pattern editor",
    tools: "Tools",
    piece: "Piece",
    pieceTitle: "Add a piece to the pattern",
    newPiece: "New piece",
    newPieceHelp: "A rectangle (or half a hood), put on the chosen zone of the body: to be reshaped afterwards.",
    seam: "Seam",
    seamTitle: "Sew two edges: click an edge, then the one it is sewn to",
    invalid: "The 3D keeps the last valid version.",
    seamSecond: "click the edge it is sewn to",
    seamFirst: "click an edge",
    beltHelp: "click a free edge (waist, hem, neckline… not a seam): it becomes elastic all the way round",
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
    mismatch: "Some sewn edges are not the same length",
    fold: "Fold the list",
    unfold: "Unfold the list",
    gap: "Length difference between the two edges",
    ease: "ease",
    flip: (seam: string) => `Flip the seam ${seam} (if it twists)`,
    unpick: (seam: string) => `Unpick ${seam}`,
    freeSeamsNote: "Length of the two sewn edges, and their difference: they sew well when it is zero.",
    noSeam: "No seam: the “Seam” tool, then two edges.",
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
    none: (tools: string) => `No accessory: choose ${tools} in the tools, then click on the pattern to put it on.`,
    quote: (name: string) => `“${name}”`,
    or: " or ",
  },
  es: {
    edges: { waist: "cintura", hem: "bajo", neck: "escote", arm: "sisa", cf: "borde delantero", face: "borde de la capucha" },
    edge: "borde",
    rigid: "rígida",
    elastic: (pct: number) => `elástica +${pct} %`,
    gathered: (pct: number) => `fruncida −${pct} %`,
    clasp: "Cierre",
    claspWhat: "Dos puntos unidos: una capa cerrada en el cuello.",
    belt: "Cinturilla",
    beltWhat: "Un elástico a lo largo de un borde (cintura, bajo, escote), en todo su contorno.",
    pocket: "Bolsillo",
    pocketWhat: "Un bolsillo de parche: un rectángulo cosido sobre una pieza por tres lados, abierto arriba.",
    pocketHelp: "haz clic en una pieza, donde va el bolsillo",
    removePocket: (name: string) => `Eliminar ${name}`,
    widen: "Agrandar el bolsillo",
    narrow: "Achicar el bolsillo",
    other: (a: string, b: string) => `${a} ↔ el otro ${b}`,
    title: "Patrón 2D",
    resetTitle: "Volver al trazado original (morfología y corte conservados)",
    reset: (n: number) => `Restablecer el trazado (${n})`,
    undo: "Deshacer (⌘Z)",
    redo: "Rehacer (⇧⌘Z)",
    close: "Cerrar el editor",
    editor: "Editor de patrones",
    tools: "Herramientas",
    piece: "Pieza",
    pieceTitle: "Añadir una pieza al patrón",
    newPiece: "Nueva pieza",
    newPieceHelp: "Un rectángulo (o media capucha), colocado en la zona del cuerpo elegida: para recortar después.",
    seam: "Costura",
    seamTitle: "Coser dos bordes: haz clic en un borde y luego en aquel al que se cose",
    invalid: "La 3D conserva la última versión válida.",
    seamSecond: "haz clic en el borde al que se cose",
    seamFirst: "haz clic en un borde",
    beltHelp: "haz clic en un borde libre (cintura, bajo, escote… no una costura): se vuelve elástico en todo su contorno",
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
    mismatch: "Algunos bordes cosidos no tienen la misma longitud",
    fold: "Plegar la lista",
    unfold: "Desplegar la lista",
    gap: "Diferencia de longitud entre los dos bordes",
    ease: "embebido",
    flip: (seam: string) => `Invertir la costura ${seam} (si se retuerce)`,
    unpick: (seam: string) => `Descoser ${seam}`,
    freeSeamsNote: "Longitud de los dos bordes cosidos y su diferencia: se cosen bien cuando es nula.",
    noSeam: "Ninguna costura: herramienta «Costura» y luego dos bordes.",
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
    none: (tools: string) => `Ningún accesorio: elige ${tools} en las herramientas y luego haz clic en el patrón para colocarlo.`,
    quote: (name: string) => `«${name}»`,
    or: " o ",
  },
  de: {
    edges: { waist: "Taille", hem: "Saum", neck: "Halsausschnitt", arm: "Armloch", cf: "Vorderkante", face: "Kapuzenkante" },
    edge: "Kante",
    rigid: "fest",
    elastic: (pct: number) => `elastisch +${pct} %`,
    gathered: (pct: number) => `gekräuselt −${pct} %`,
    clasp: "Verschluss",
    claspWhat: "Zwei zusammengehaltene Punkte: ein am Hals geschlossenes Cape.",
    belt: "Gummizug",
    beltWhat: "Ein Gummiband entlang einer Kante (Taille, Saum, Ausschnitt), rundherum.",
    pocket: "Tasche",
    pocketWhat: "Eine aufgesetzte Tasche: ein Rechteck, an drei Seiten auf ein Teil genäht, oben offen.",
    pocketHelp: "klicken Sie auf ein Teil, wo die Tasche hin soll",
    removePocket: (name: string) => `Löschen: ${name}`,
    widen: "Tasche vergrößern",
    narrow: "Tasche verkleinern",
    other: (a: string, b: string) => `${a} ↔ das andere ${b}`,
    title: "2D-Schnittmuster",
    resetTitle: "Zur Originalzeichnung zurück (Figur und Passform bleiben)",
    reset: (n: number) => `Zeichnung wiederherstellen (${n})`,
    undo: "Rückgängig (⌘Z)",
    redo: "Wiederholen (⇧⌘Z)",
    close: "Editor schließen",
    editor: "Schnittmuster-Editor",
    tools: "Werkzeuge",
    piece: "Teil",
    pieceTitle: "Dem Schnittmuster ein Teil hinzufügen",
    newPiece: "Neues Teil",
    newPieceHelp: "Ein Rechteck (oder eine halbe Kapuze), auf die gewählte Körperzone gelegt: danach umzuformen.",
    seam: "Naht",
    seamTitle: "Zwei Kanten zusammennähen: eine Kante anklicken, dann die, an die sie genäht wird",
    invalid: "Das 3D behält die letzte gültige Version.",
    seamSecond: "klicken Sie auf die Kante, an die sie genäht wird",
    seamFirst: "klicken Sie auf eine Kante",
    beltHelp: "klicken Sie auf eine freie Kante (Taille, Saum, Ausschnitt… keine Naht): Sie wird rundherum elastisch",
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
    mismatch: "Einige genähte Kanten sind nicht gleich lang",
    fold: "Liste einklappen",
    unfold: "Liste ausklappen",
    gap: "Längenunterschied zwischen den beiden Kanten",
    ease: "Bewegungszugabe",
    flip: (seam: string) => `Naht ${seam} umdrehen (falls sie sich verdreht)`,
    unpick: (seam: string) => `Auftrennen: ${seam}`,
    freeSeamsNote: "Länge der beiden genähten Kanten und ihr Unterschied: Sie lassen sich gut nähen, wenn er null ist.",
    noSeam: "Keine Naht: das Werkzeug „Naht“, dann zwei Kanten.",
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
    none: (tools: string) => `Kein Zubehör: Wählen Sie ${tools} in den Werkzeugen und klicken Sie dann auf das Schnittmuster, um es anzubringen.`,
    quote: (name: string) => `„${name}“`,
    or: " oder ",
  },
});
/** A belt's elasticity in words: "rigide", "élastique +10 %", "fronce −15 %". */
const stretchLabel = (stretch: number) => {
  const pct = Math.round(stretch * 100), t = tr(M);
  return pct === 0 ? t.rigid : pct > 0 ? t.elastic(pct) : t.gathered(-pct);
};

/**
 * The accessories that can be put on a pattern, as the toolbar shows them: each is a tool —
 * choose it, then click on the pieces. To add one: an entry here, its tool below, and what
 * the simulation makes of it (lib/pattern/mesh.ts).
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


interface View {
  /** Top-left corner (sheet cm) and zoom (px per cm). */
  x: number;
  y: number;
  s: number;
}

/** What the panel under the drawing lists. */
type Dock = "seams" | "pieces" | "extras";

type Drag =
  | { kind: "handle"; key: string; axis: Handle["axis"]; ox: number; oy: number; start: P2; startDelta: P2; moved: boolean }
  | { kind: "pan"; startClient: P2; startView: View; moved: boolean };


function bounds(pts: P2[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

/** Lengths of both sides of each seam the pattern asks to compare ("match": equal; "ease": b − a). */
function seamChecks(pattern: Pattern) {
  return pattern.checks.map((row) => {
    const seam = pattern.seams.find((s) => s.id === row.seam)!;
    const a = seamSideLength(pattern, seam.a), b = seamSideLength(pattern, seam.b);
    const diff = b - a;
    const warn = row.kind === "match" ? Math.abs(diff) > 0.3 : diff < -0.1 || diff > 1.5;
    return { ...row, id: row.seam.replace(/[+-]$/, ""), a, b, diff, warn };
  });
}

/** One drawn piece per name (twin / mirrored pieces are edited once), handles grouped by piece. */
function shownPieces(pattern: Pattern) {
  const seen = new Set<string>();
  return pattern.pieces.filter((p) => !seen.has(p.name) && seen.add(p.name));
}

/**
 * The segments of a piece whose length is written along them: its edges — a free edge that the
 * centre line of a symmetric piece cuts in two (a hem, a neckline) being one. Halves that are
 * sewn (`sewn`: a sleeve head's, each to its armhole) are told apart, as their seams are.
 */
function segments(piece: Piece, sewn: (edge: string) => boolean): { id: string; pts: P2[] }[] {
  const E = piece.edges, n = E.length;
  const half = (id: string) => /[+-]$/.test(id) && !sewn(id);
  const halves = (a: string, b: string) => piece.symmetric && a !== b && half(a) && half(b) && a.slice(0, -1) === b.slice(0, -1);
  // The loop may start between the two halves of an edge (a hem's): from the first of them, then.
  const start = n > 1 && halves(E[n - 1].id, E[0].id) ? n - 1 : 0;
  const out: { id: string; pts: P2[] }[] = [];
  for (let k = 0; k < n; k++) {
    const e = E[(start + k) % n], next = E[(start + k + 1) % n];
    if (k < n - 1 && halves(e.id, next.id)) {
      out.push({ id: e.id, pts: [...e.pts, ...next.pts.slice(1)] });
      k++;
    } else out.push(e);
  }
  return out;
}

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
export const PatternEditor = memo(function PatternEditor({ garment, measures, params, edits, live, onLive, focusKey, onFocus, onHighlight, hoverEdge, hoverPiece, onPieces, onCommit, clasps, onClasps, belts, onBelts, pockets, onPockets, free, onFree, onUndo, onRedo, canUndo, canRedo, allowances, onClose }: Props) {
  // Lengths are written in the unit of the settings; the pattern itself stays in cm.
  const u = useUnits();
  const t = useT(M);
  const signed = (cm: number) => `${cm > 0.04 ? "+" : cm < -0.04 ? "−" : "±"}${u.number(Math.abs(cm))}`;
  const liveRef = useRef<PatternEdits | null>(null);
  const shown = live ?? edits;
  const pattern = useMemo(() => garment.draft(measures, params, shown), [garment, measures, params, shown]);
  // Piece placement follows the committed pattern only: nothing shifts under the pointer while dragging.
  const committed = useMemo(() => garment.draft(measures, params, edits), [garment, measures, params, edits]);
  const colorOf = useMemo(() => edgeColorer(pattern), [pattern]);
  const issues = useMemo(() => patternIssues(pattern), [pattern]);
  const traces = useMemo(() => new Map(pattern.pieces.map((p) => [p.id, tracePoints(p)])), [pattern]);
  const checks = useMemo(() => seamChecks(pattern), [pattern]);
  const cuts = useMemo(
    () => (allowances.seam > 0 || allowances.hem > 0 ? cutPieces(pattern, allowances, { fold: false }) : []),
    [pattern, allowances],
  );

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
  const layout = useMemo(() => {
    const boxes = shownPieces(committed).map((piece) => {
      const b = bounds(outline(piece));
      return { piece, b, w: b.maxX - b.minX, h: b.maxY - b.minY };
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
      for (const { piece, b, w, h } of row) {
        slots.push({ id: piece.id, name: piece.name, left: x, top, ox: x - b.minX, oy: top + b.maxY, w, h });
        x += w + GAP;
      }
      top += Math.max(...row.map((box) => box.h)) + ROW_GAP;
    }
    return { slots, rows: best?.rows.map((row) => row.length).join("+") ?? "" };
  }, [committed, room]);

  // Framing: the pieces that carry editable points (a cape's 2 m panels would shrink its hood
  // to a few pixels); the others stay a pan or a zoom away.
  const editable = useMemo(() => new Set(committed.handles.map((h) => h.piece)), [committed]);
  const fit = useCallback((): View | null => {
    if (!size || size.w === 0 || size.h === 0) return null;
    const focus = layout.slots.filter((sl) => editable.has(sl.id));
    const slots = focus.length ? focus : layout.slots;
    const left = Math.min(...slots.map((sl) => sl.left)), right = Math.max(...slots.map((sl) => sl.left + sl.w));
    const top = Math.min(...slots.map((sl) => sl.top)), bottom = Math.max(...slots.map((sl) => sl.top + sl.h));
    const bw = right - left + PAD.left + PAD.right, bh = bottom - top + PAD.top + PAD.bottom;
    const h = Math.max(size.h - INSET.top - INSET.bottom, size.h / 2), above = (size.h - h) * (INSET.top / (INSET.top + INSET.bottom));
    const s = Math.min(size.w / bw, h / bh);
    return { s, x: left - PAD.left - (size.w / s - bw) / 2, y: top - PAD.top - (h / s - bh) / 2 - above / s };
  }, [size, layout, editable]);
  if (!view && size && fit()) setView(fit());
  // The pieces put in other rows (the panel changed shape): framed again, they are elsewhere.
  const [rows, setRows] = useState(layout.rows);
  if (rows !== layout.rows) {
    setRows(layout.rows);
    setView(fit());
  }

  /** Zooms about the middle of the drawing. */
  const zoomBy = (factor: number) =>
    setView((v) => {
      if (!v || !size) return v;
      const s = Math.min(ZOOM.max, Math.max(ZOOM.min, v.s * factor));
      const cx = v.x + size.w / 2 / v.s, cy = v.y + size.h / 2 / v.s;
      return { s, x: cx - size.w / 2 / s, y: cy - size.h / 2 / s };
    });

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
  // The rulers round each piece (where its points are, to trace it by hand), and the mark pointed at: read on them.
  const [tracing, setTracing] = useState(true);
  const [probe, setProbe] = useState<{ piece: string; index: number } | null>(null);
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState<string | "pan" | null>(null);
  // The "Fermoir" tool: null when off; `a`: its first end, once clicked.
  const [placing, setPlacing] = useState<{ a: PiecePoint | null } | null>(null);
  const [hotClasp, setHotClasp] = useState<number | null>(null);
  const [selectedClasp, setSelectedClasp] = useState<number | null>(null);
  // The "Ceinture" tool, and the belt pointed at or selected.
  const [belting, setBelting] = useState(false);
  const [hotBelt, setHotBelt] = useState<number | null>(null);
  const [selectedBelt, setSelectedBelt] = useState<number | null>(null);
  // The "Poche" tool; the pocket pointed at, and the one being dragged (where it is now: committed once let go).
  const [pocketing, setPocketing] = useState(false);
  const [hotPocket, setHotPocket] = useState<number | null>(null);
  const [movingPocket, setMovingPocket] = useState<{ index: number; pocket: Pocket } | null>(null);
  const pocketDrag = useRef<{ index: number; start: P2; at: P2 } | null>(null);
  // What the panel under the drawing lists (null: folded away), and the list of gestures, asked for.
  const [dock, setDock] = useState<Dock | null>("seams");
  const [help, setHelp] = useState(false);
  // A drawn pattern's own tools: "Couture" (`a`: its first edge, once clicked) and the menu of new pieces.
  const [seaming, setSeaming] = useState<{ a: { piece: string; edge: string } | null } | null>(null);
  // The edge under the pointer while a tool that takes edges is on (belt, seam): shown as what a click would make.
  const [aimed, setAimed] = useState<{ piece: string; edge: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const tool: Accessory | "seam" | null = placing ? "clasp" : belting ? "belt" : pocketing ? "pocket" : seaming ? "seam" : null;
  // The accessories this product takes (lib/pattern/garments.ts Feature): a cushion none, a garment both.
  const accessories = accessoriesOf(garment);
  const chooseTool = (next: Accessory | "seam" | null) => {
    setPlacing(next === "clasp" ? { a: null } : null);
    setBelting(next === "belt");
    setPocketing(next === "pocket");
    setSeaming(next === "seam" ? { a: null } : null);
    setHelp(false);
    setAdding(false);
    setAimed(null);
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
    drag.current = { kind: "pan", startClient: [e.clientX, e.clientY], startView: view, moved: false };
    setDragging("pan");
    setAdding(false);
    setHelp(false);
    setSelected(null);
    setSelectedClasp(null);
    setSelectedBelt(null);
  };

  /**
   * A click of the "Fermoir" tool: the first one sets where the clasp starts, the second one
   * where it fastens. On a piece cut twice, of which one is drawn, a second click on the piece
   * of the first means its twin — the other front of a cape — unless `sameCopy`.
   */
  const placeClasp = (clientX: number, clientY: number, sameCopy: boolean) => {
    if (!placing || !view) return;
    const [sx, sy] = toSheet(clientX, clientY);
    let hit: { piece: Piece; pos: P2; d: number } | null = null;
    for (const slot of layout.slots) {
      const piece = pattern.pieces.find((p) => p.id === slot.id);
      if (!piece) continue;
      const pos: P2 = [sx - slot.ox, slot.oy - sy];
      const d = distanceToPiece(piece, pos);
      if (d <= CLASP.reach / view.s && (!hit || d < hit.d)) hit = { piece, pos, d };
    }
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
  /**
   * A click of the "Poche" tool: a pocket of the usual size centred where the piece was clicked
   * (not on another pocket), moved up or down to lie whole on it if it can.
   */
  const placePocket = (clientX: number, clientY: number) => {
    if (!view) return;
    const [sx, sy] = toSheet(clientX, clientY);
    for (const slot of layout.slots) {
      const piece = pattern.pieces.find((p) => p.id === slot.id);
      if (!piece || piece.patch) continue;
      const pos: P2 = [sx - slot.ox, slot.oy - sy];
      if (distanceToPiece(piece, pos) > 0) continue;
      for (const dy of [0, -3, 3, -6, 6, -9, 9]) {
        const pocket: Pocket = { piece: piece.id, at: [Math.round(pos[0] * 2) / 2, Math.round((pos[1] + POCKET.height / 2 + dy) * 2) / 2], width: POCKET.width, height: POCKET.height };
        if (!validPockets(pattern, [pocket]).length) continue;
        onPockets([...pockets, pocket]);
        setPocketing(false);
        setDock("extras");
        return;
      }
      return;
    }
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
  /** A click of the "Couture" tool of a drawn pattern: an edge, then the edge it is sewn to. */
  const placeSeam = (clientX: number, clientY: number) => {
    const at = edgeAt(clientX, clientY);
    if (!at || !free || !seaming) return;
    const side = { piece: at.piece, edge: at.edge };
    if (!seaming.a) return setSeaming({ a: side });
    if (seaming.a.piece === side.piece && seaming.a.edge === side.edge) return; // the same edge: wait for another
    onFree(addSeam(free, seaming.a, side));
    setSeaming(null);
  };
  /** A drawn pattern: what Suppr or a double click does to a handle — a point goes, a bent edge is straight again. */
  const freeRemove = (key: string) => {
    if (!free) return;
    const dot = key.indexOf("."), piece = key.slice(0, dot), what = key.slice(dot + 1);
    onFree(what.startsWith("c:") ? straighten(free, piece, what.slice(2)) : removePoint(free, piece, Number(what.slice(1))));
    setSelected(null);
  };
  /**
   * A click of the "Ceinture" tool: on a free edge of a piece — not a seam — which becomes a
   * belt, all the way round the garment (lib/pattern/belt.ts). One per tour: a second one
   * replaces the first.
   */
  const placeBelt = (clientX: number, clientY: number) => {
    const point = edgeAt(clientX, clientY);
    if (!point) return;
    const belt: Belt = { piece: point.piece, edge: point.edge, stretch: BELT_STRETCH.initial };
    const [added] = validBelts(pattern, [belt]);
    if (!added) return; // a seam: wait for a click on a free edge
    const on = (b: Belt) => added.ring.some((r) => r.piece === b.piece && r.edge === b.edge);
    onBelts([...belts.filter((b) => !on(b)), belt]);
    setBelting(false);
    setDock("extras");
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

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d && (belting || seaming)) {
      // What a click here would take: an edge that can be belted (not a seam), or any edge to sew.
      const at = edgeAt(e.clientX, e.clientY);
      const next = at && (seaming || validBelts(pattern, [{ piece: at.piece, edge: at.edge, stretch: 0 }]).length) ? { piece: at.piece, edge: at.edge } : null;
      if (next?.piece !== aimed?.piece || next?.edge !== aimed?.edge) setAimed(next);
    }
    if (!d) return;
    if (d.kind === "pan") {
      const v = d.startView;
      if (Math.hypot(e.clientX - d.startClient[0], e.clientY - d.startClient[1]) > 4) d.moved = true;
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
    if (d?.kind === "handle" && d.moved && liveRef.current) onCommit(liveRef.current);
    setLiveEdits(null);
    // A click (not a pan) with the clasp tool on.
    if (d?.kind !== "pan" || d.moved || e.type !== "pointerup") return;
    if (placing) placeClasp(e.clientX, e.clientY, e.altKey);
    else if (belting) placeBelt(e.clientX, e.clientY);
    else if (pocketing) placePocket(e.clientX, e.clientY);
    else if (seaming) placeSeam(e.clientX, e.clientY);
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
      if ((placing || belting || pocketing || help || seaming || adding) && e.key === "Escape") return chooseTool(null);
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
  }, [selected, pattern, edits, onCommit, onUndo, onRedo, resetHandle, placing, belting, pocketing, help, seaming, adding, free, onFree, selectedClasp, clasps, onClasps, selectedBelt, belts, onBelts]);

  // ---- Drawing.
  const s = view?.s ?? 1;
  const px = (v: number) => v / s; // screen pixels → cm
  // The seam shown: the one pointed at in the list, or the one the edge pointed at on the 3D garment belongs to.
  const sideKey = (sd: { piece: string; edge: string }) => `${sd.piece}/${sd.edge}`;
  const seamBase = (id: string) => id.replace(/[+-]$/, "");
  const seam3d = hoverEdge ? pattern.seams.find((seam) => sideKey(seam.a) === hoverEdge || sideKey(seam.b) === hoverEdge) : undefined;
  const shownSeam = hoverSeam ?? (seam3d ? seamBase(seam3d.id) : null);
  const highlighted = useMemo(() => {
    // A free edge pointed at in 3D (a hem, a neckline) is shown on its own.
    if (!shownSeam) return hoverEdge ? new Set([hoverEdge]) : NO_HIGHLIGHT;
    const out = new Set<string>();
    for (const seam of pattern.seams) if (seamBase(seam.id) === shownSeam) for (const sd of [seam.a, seam.b]) out.add(sideKey(sd));
    return out;
  }, [shownSeam, hoverEdge, pattern]);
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
  const beltIndex = (b: Belt) => belts.indexOf(b);
  // A drawn pattern's own edges have no name ("e12"): "bord".
  const beltName = (b: Belt) => t.edges[b.edge.replace(/[+-]$/, "")] ?? (/^e\d+$/.test(b.edge) ? t.edge : b.edge);

  return (
    <div className="flex h-full min-h-0 flex-col bg-canvas">
      {/* One line: what is edited, the history, the way out. The tools are on the drawing. */}
      <div className="flex items-center gap-1 border-b border-line bg-panel px-4 py-2">
        <h2 className="mr-auto min-w-0 truncate text-sm font-semibold">
          {t.title} <span className="font-normal text-muted">· {term(garment.name)}</span>
        </h2>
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

      <div ref={boxRef} className="relative min-h-0 flex-1 overflow-hidden">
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
              if (at && free) onFree(insertPoint(free, at.piece, at.edge, at.pos));
            }}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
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
              const piece = pattern.pieces.find((p) => p.id === slot.id)!;
              const cut = cuts.find((c) => c.name === piece.name);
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
                            ceinture · {stretchLabel(belt.stretch)}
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
              if (!a || !b) return null;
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
            {/* What a click would make: the belt all the way round, in its colour; the edge to sew. */}
            {aimed &&
              (belting ? (validBelts(pattern, [{ ...aimed, stretch: 0 }])[0]?.ring ?? []) : seaming ? [aimed] : []).map(({ piece, edge }) => {
                const slot = layout.slots.find((sl) => sl.id === piece);
                const pts = slot && pattern.pieces.find((q) => q.id === piece)?.edges.find((q) => q.id === edge)?.pts;
                return slot && pts ? (
                  <polyline key={`aim/${piece}/${edge}`} points={pts.map(([x, y]) => `${x + slot.ox},${slot.oy - y}`).join(" ")} fill="none" stroke={belting ? BELT.color : "#c0643e"} strokeWidth={px(5)} strokeLinecap="round" strokeLinejoin="round" strokeOpacity={0.75} pointerEvents="none" />
                ) : null;
              })}
            {seaming?.a &&
              (() => {
                const slot = layout.slots.find((sl) => sl.id === seaming.a!.piece);
                const pts = slot && pattern.pieces.find((q) => q.id === seaming.a!.piece)?.edges.find((q) => q.id === seaming.a!.edge)?.pts;
                return slot && pts ? <polyline points={pts.map(([x, y]) => `${x + slot.ox},${slot.oy - y}`).join(" ")} fill="none" stroke="#c0643e" strokeWidth={px(6)} strokeLinecap="round" strokeOpacity={0.7} pointerEvents="none" /> : null;
              })()}
          </svg>
        )}

        {/* The tools, on the drawing: each is chosen, then used by clicking on the pieces. */}
        <div className="absolute left-3 top-3 z-10 flex items-center gap-0.5 rounded-full border border-line bg-panel/95 p-1 shadow-sm backdrop-blur" role="toolbar" aria-label={t.tools}>
          {free && (
            <>
              <div className="relative">
                <Tool label={t.piece} title={t.pieceTitle} active={adding} aria-expanded={adding} onClick={() => { chooseTool(null); setAdding((a) => !a); }}>
                  <path d="M5 5h9l5 5v9H5z" />
                  <path d="M12 10.5v6M9 13.5h6" />
                </Tool>
                {adding && (
                  <div className="absolute left-0 top-full z-20 mt-2 w-56 rounded-xl border border-line bg-panel p-2 shadow-lg" role="menu" aria-label={t.newPiece}>
                    <p className="mb-1.5 px-0.5 text-[11px] leading-snug text-muted">{t.newPieceHelp}</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(Object.keys(ZONES) as Zone[]).map((zone) => (
                        <button
                          key={zone}
                          type="button"
                          role="menuitem"
                          onClick={() => { onFree(addPiece(free, zone, measures)); setAdding(false); setDock("pieces"); setView(null); }}
                          className="rounded-lg border border-line bg-white/70 px-2 py-1.5 text-left text-xs font-medium transition-colors hover:border-ink"
                        >
                          {ZONES[zone]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <Tool label={t.seam} title={t.seamTitle} active={!!seaming} onClick={() => chooseTool(seaming ? null : "seam")}>
                <path d="M3.5 8c5 3.5 12 3.5 17 0M3.5 16c5-3.5 12-3.5 17 0" />
                <path d="M8 10.5v3M12 11v2M16 10.5v3" />
              </Tool>
              <span className="mx-1 h-4 w-px shrink-0 bg-line" aria-hidden />
            </>
          )}
          {accessories.map((a) => (
            <Tool key={a.id} label={t[a.name]} title={t[a.what]} active={tool === a.id} onClick={() => chooseTool(tool === a.id ? null : a.id)}>
              {a.icon}
            </Tool>
          ))}
        </div>

        {issues.length > 0 && (
          <div className="absolute inset-x-3 top-14 rounded-lg border border-[#e6b4ae] bg-[#fdecea]/95 px-3 py-2 text-xs text-[#8f2a1f] shadow-sm" role="alert">
            {issues.map((i) => (
              <p key={i.message}>{i.message}</p>
            ))}
            <p className="mt-0.5 text-[11px] opacity-80">{t.invalid}</p>
          </div>
        )}

        {/* What the tool chosen waits for, or the point under the pointer. */}
        {(tool || (focus && focusDelta)) && (
          <p className="pointer-events-none absolute bottom-3 left-3 max-w-[calc(100%-11rem)] rounded-lg border border-line bg-white/95 px-2.5 py-1.5 text-xs leading-snug shadow-sm">
            {seaming ? (
              <>
                <span className="font-semibold">{t.seam}</span> · {seaming.a ? t.seamSecond : t.seamFirst}
              </>
            ) : belting ? (
              <>
                <span className="font-semibold">{t.belt}</span> · {t.beltHelp}
              </>
            ) : pocketing ? (
              <>
                <span className="font-semibold">{t.pocket}</span> · {t.pocketHelp}
              </>
            ) : placing ? (
              <>
                <span className="font-semibold">{t.clasp}</span> · {placing.a ? t.claspSecond : t.claspFirst}
              </>
            ) : (
              focus &&
              focusDelta && (
                <>
                  <span className="font-semibold">{term(focus.label)}</span> · {pieceName(focus)} · <span className="tabular-nums">Δ {signed(focusDelta[0])} / {signed(focusDelta[1])} {u.symbol}</span>
                </>
              )
            )}
            {tool && <span className="text-muted">{t.escape}</span>}
          </p>
        )}

        {/* The view, and the gestures for whoever asks. */}
        <div className="absolute bottom-3 right-3 z-10 flex items-center gap-0.5 rounded-full border border-line bg-panel/95 p-1 shadow-sm backdrop-blur">
          <IconButton label={t.zoomOut} onClick={() => zoomBy(1 / 1.3)}>
            <path d="M4.5 10h11" />
          </IconButton>
          <IconButton label={t.zoomIn} onClick={() => zoomBy(1.3)}>
            <path d="M10 4.5v11M4.5 10h11" />
          </IconButton>
          <IconButton label={t.fit} onClick={() => setView(fit())}>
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

      {/* Under the drawing, across the panel: the seams, the pieces of a drawn pattern, the accessories — one list at a time, or none. */}
      <div className="border-t border-line bg-panel">
        <div className="flex items-center gap-5 px-4" role="tablist" aria-label={t.details}>
          {(
            [
              { id: "seams", label: t.seams, count: checks.length, warn: checks.some((c) => c.warn) },
              ...(free ? [{ id: "pieces", label: t.pieces, count: free.pieces.length, warn: false }] : []),
              ...(accessories.length ? [{ id: "extras", label: t.accessories, count: clasps.length + belts.length + pockets.length, warn: false }] : []),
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
                            className={`w-20 shrink-0 text-right tabular-nums ${c.warn ? "font-semibold text-[#b2442f]" : "text-muted"}`}
                            title={c.kind === "match" ? t.gap : undefined}
                          >
                            {c.kind === "ease" && <Term id="embu">{t.ease}</Term>}
                            {c.kind === "ease" && " "}
                            {signed(c.diff)}
                          </span>
                          {free && drawn && (
                            <span className="flex shrink-0 items-center">
                              <IconButton small label={t.flip(term(c.label))} onClick={() => onFree(flipSeam(free, drawn))}>
                                <path d="M4 7.5h11M12 4.5l3 3-3 3M16 12.5H5M8 9.5l-3 3 3 3" />
                              </IconButton>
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
                      onChange={(e) => onFree(setZone(free, piece.id, e.target.value as Zone))}
                      title={t.zoneTitle}
                      aria-label={t.zoneOf(piece.name)}
                      className="w-36 shrink-0 rounded-md border border-line bg-white px-1.5 py-1 text-xs"
                    >
                      {(Object.keys(ZONES) as Zone[]).map((zone) => (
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
                  {clasps.map((c, i) => (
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
                  ))}
                  {pockets.map((pocket, i) => {
                    const name = pockets.length > 1 ? `${t.pocket} ${i + 1}` : t.pocket;
                    const host = pattern.pieces.find((p) => p.id === pocket.piece)?.name ?? pocket.piece;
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

/** A tool of the drawing's toolbar: its icon (24 × 24, drawn in lines) and its name. */
function Tool({ label, active, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      aria-pressed={!!active}
      className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-white aria-pressed:bg-ink aria-pressed:text-white"
    >
      <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
        {children}
      </svg>
      {label}
    </button>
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
