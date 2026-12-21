"use client";

import { useMemo, useState } from "react";
import { download, exportDxf, exportDxfAstm, exportPdf, exportSvg, isPaper, isRoll, MAX_REDUCE, MINI_ALLOWANCE, miniAllowances, miniature, PAPER_IDS, PAPERS, type ExportOptions } from "@/lib/pattern/export";
import { cutPieces } from "@/lib/pattern/markings";
import { freeRings } from "@/lib/pattern/finish";
import { layoutRow, pieceBlock, type Prim } from "@/lib/pattern/sheet";
import { messages, plural } from "@/lib/i18n";
import { term } from "@/lib/i18n/terms";
import { CUT_LABELS, isWorn, type GarmentDef, type GarmentParams } from "@/lib/pattern/garments";
import { gradedAuto, gradedValue, ungradedValue } from "@/lib/pattern/grade";
import type { DxfImport } from "@/lib/pattern/import/dxf";
import type { BodyMeasures, Pattern } from "@/lib/pattern/types";
import { suppliesOf, suppliesTitle, suppliesTold } from "@/lib/pattern/supplies";
import type { Textile } from "@/lib/textiles/catalog";
import type { Filling } from "@/lib/textiles/fillings";
import { setSettings, useSettings, useUnits } from "./hooks/useSettings";
import { MarkerSection, useMarker, type FabricChoice } from "./MarkerSection";
import { FinishList } from "./FinishList";
import { RangeField } from "./RangeField";
import { seamColor, seamLegend } from "./seamColors";
import { Section } from "./Section";
import { textileName } from "./TextilePicker";
import { useT } from "./hooks/useT";
import { Gloss } from "./Term";

const T = messages({
  fr: {
    steps: { coupe: "Coupe", decoupe: "Découpe", export: "Export" } as Record<PatternStep, string>,
    patternOf: (name: string) => `Patron : ${name}`,
    fold: " (pli)",
    exports: {
      pdf: "À l'échelle 1, tuilé sur des pages à assembler",
      svg: "Planche unique à l'échelle 1 (traceur, découpe)",
      dxf: "Pièces entières, pour CLO, Gerber, Optitex…",
      astm: "Norme ASTM D6673 : crans en points, demi-pièces au pli",
    } as Record<"pdf" | "svg" | "dxf" | "astm", string>,
    pdfNote: (paper: string) => `À l'échelle 1, tuilé sur pages ${paper} à assembler`,
    rollNote: (paper: string) => `À l'échelle 1, d'un seul tenant sur un ${paper.toLowerCase()} de traceur`,
    paperGroups: { home: "Imprimante : pages à assembler", large: "Grand format : moins de pages", roll: "Traceur : rouleau, sans assemblage" },
    margins: "Marges",
    seam: "Marges de couture",
    hem: "Ourlets (bas et manches)",
    onFold: "Pièces symétriques au pli",
    halves: "(demi-pièces)",
    finishes: "Finitions des bords",
    finishesHelp: "Comment chaque bord libre est fini, sur tout son tour : sa marge à la coupe, et les pièces à couper en plus (bord-côte, biais, parementure).",
    garment: "Vêtement",
    pieces: "Pièces",
    miniMargins: "Marges du mini patron",
    marginsValue: (seam: string, hem: string, fold: boolean) => `${seam} · ourlets ${hem}${fold ? " · au pli" : ""}`,
    summary: "Récapitulatif",
    printing: "Impression",
    paper: "Papier du PDF",
    reduce: "Réduction",
    divided: (k: number) => `dimensions ÷ ${k}`,
    fullSize: "taille réelle",
    mini: (k: number) => `mini ÷ ${k}`,
    miniNote: (dim: string, least: string) =>
      `Mini patron, pour essayer le montage sur une chute${dim ? ` : ${dim}` : ""}. Les marges (étape Découpe) rétrécissent avec lui, sans descendre sous ${least} : en dessous, il ne se coud plus.`,
    files: "Fichiers",
    suspended: "Exports suspendus tant que le tracé n'est pas corrigé (étape Coupe).",
    notches: "Les crans se font face d'une pièce à l'autre (doubles côté dos). Le DXF AAMA contient toujours les pièces entières ; le DXF ASTM suit l'option « au pli ».",
    stepsLabel: "Étapes du patron",
    imported: (n: number) => `DXF importé : ${n} ${plural(n, "pièce", "pièces")}`,
    close: "Fermer",
    readIn: (units: string) => `Lu en ${units}`,
    units: { mm: "millimètres", cm: "centimètres", in: "pouces" } as Record<"mm" | "cm" | "in", string>,
    guessed: " (unité devinée d'après les tailles)",
    on: ", sur ",
    lines: { sew: "la ligne de couture", cut: "la ligne de coupe (marges comprises, s'il y en a)", other: "le plus grand contour fermé" } as Record<"sew" | "cut" | "other", string>,
    dxfHelp: "Un DXF ne dit ni les coutures ni où se porte chaque pièce : dans l'éditeur 2D, vérifiez la zone et la hauteur de chaque pièce (liste « Pièces »), puis cousez les bords avec l'outil « Couture ».",
    pattern: "Patron",
    piecesCount: (n: number) => `${n} ${plural(n, "pièce", "pièces")}`,
    computing: "Calcul…",
    cutLine: "Coupe (marges incluses)",
    closeEditor: "Fermer l'éditeur 2D",
    openEditor: "Éditer le patron en 2D",
    hideDims: "Masquer les cotes",
    showDims: "Voir les cotes",
    edited: (n: number) => `${n} ${plural(n, "point modifié", "points modifiés")} · `,
    restore: "rétablir le tracé",
    invalid: "La 3D garde la dernière version valide ; exports suspendus.",
    cutSettings: "Réglages de la coupe",
    settings: "Réglages",
    sewing: (p: number) => `Couture et drapé… ${p} %`,
    follows: "Le patron suit la morphologie du mannequin.",
    refilled: "L'objet est recousu et garni à chaque changement.",
  },
  en: {
    steps: { coupe: "Cut", decoupe: "Cutting", export: "Export" },
    patternOf: (name: string) => `Pattern: ${name}`,
    fold: " (fold)",
    exports: {
      pdf: "Full scale, tiled on pages to assemble",
      svg: "Single sheet at full scale (plotter, cutter)",
      dxf: "Whole pieces, for CLO, Gerber, Optitex…",
      astm: "ASTM D6673 standard: point notches, halves on the fold",
    },
    pdfNote: (paper: string) => `Full scale, tiled on ${paper} pages to assemble`,
    rollNote: (paper: string) => `Full scale, in one piece on a plotter ${paper.toLowerCase()}`,
    paperGroups: { home: "Printer: pages to assemble", large: "Large format: fewer pages", roll: "Plotter: roll, nothing to assemble" },
    margins: "Allowances",
    seam: "Seam allowances",
    hem: "Hems (bottom and sleeves)",
    onFold: "Symmetric pieces on the fold",
    halves: "(half pieces)",
    finishes: "Edge finishes",
    finishesHelp: "How each free edge is finished, all the way round: its allowance when cutting, and the extra pieces to cut (rib band, bias strip, facing).",
    garment: "Garment",
    pieces: "Pieces",
    miniMargins: "Mini pattern's allowances",
    marginsValue: (seam: string, hem: string, fold: boolean) => `${seam} · hems ${hem}${fold ? " · on the fold" : ""}`,
    summary: "Summary",
    printing: "Printing",
    paper: "PDF paper",
    reduce: "Reduction",
    divided: (k: number) => `dimensions ÷ ${k}`,
    fullSize: "full size",
    mini: (k: number) => `mini ÷ ${k}`,
    miniNote: (dim: string, least: string) =>
      `Mini pattern, to try the assembly on a scrap${dim ? `: ${dim}` : ""}. The allowances (Cutting step) shrink with it, never below ${least}: under that, it can no longer be sewn.`,
    files: "Files",
    suspended: "Exports are suspended until the drawing is fixed (Cut step).",
    notches: "Notches face each other from one piece to the other (double on the back). The AAMA DXF always holds the whole pieces; the ASTM DXF follows the “on the fold” option.",
    stepsLabel: "Pattern steps",
    imported: (n: number) => `DXF imported: ${n} ${plural(n, "piece", "pieces")}`,
    close: "Close",
    readIn: (units: string) => `Read in ${units}`,
    units: { mm: "millimetres", cm: "centimetres", in: "inches" },
    guessed: " (unit guessed from the sizes)",
    on: ", on ",
    lines: { sew: "the stitching line", cut: "the cutting line (allowances included, if any)", other: "the largest closed outline" },
    dxfHelp: "A DXF tells neither the seams nor where each piece is worn: in the 2D editor, check the zone and height of each piece (the “Pieces” list), then sew the edges with the “Seam” tool.",
    pattern: "Pattern",
    piecesCount: (n: number) => `${n} ${plural(n, "piece", "pieces")}`,
    computing: "Computing…",
    cutLine: "Cut (allowances included)",
    closeEditor: "Close the 2D editor",
    openEditor: "Edit the pattern in 2D",
    hideDims: "Hide the dimensions",
    showDims: "Show the dimensions",
    edited: (n: number) => `${n} ${plural(n, "point edited", "points edited")} · `,
    restore: "restore the drawing",
    invalid: "The 3D keeps the last valid version; exports suspended.",
    cutSettings: "Fit settings",
    settings: "Settings",
    sewing: (p: number) => `Sewing and draping… ${p} %`,
    follows: "The pattern follows the mannequin's body.",
    refilled: "The object is sewn and filled again at each change.",
  },
  es: {
    steps: { coupe: "Corte", decoupe: "Recorte", export: "Exportar" },
    patternOf: (name: string) => `Patrón: ${name}`,
    fold: " (doblez)",
    exports: {
      pdf: "A escala 1, en mosaico sobre páginas que se ensamblan",
      svg: "Lámina única a escala 1 (plóter, corte)",
      dxf: "Piezas enteras, para CLO, Gerber, Optitex…",
      astm: "Norma ASTM D6673: piquetes como puntos, medias piezas al doblez",
    },
    pdfNote: (paper: string) => `A escala 1, en mosaico sobre páginas ${paper} que se ensamblan`,
    rollNote: (paper: string) => `A escala 1, de una sola pieza en un ${paper.toLowerCase()} de plóter`,
    paperGroups: { home: "Impresora: páginas que se ensamblan", large: "Gran formato: menos páginas", roll: "Plóter: rollo, sin ensamblar" },
    margins: "Márgenes",
    seam: "Márgenes de costura",
    hem: "Dobladillos (bajo y mangas)",
    onFold: "Piezas simétricas al doblez",
    halves: "(medias piezas)",
    finishes: "Acabados de los bordes",
    finishesHelp: "Cómo se acaba cada borde libre, en todo su contorno: su margen al cortar y las piezas que hay que cortar además (canalé, bies, vista).",
    garment: "Prenda",
    pieces: "Piezas",
    miniMargins: "Márgenes del minipatrón",
    marginsValue: (seam: string, hem: string, fold: boolean) => `${seam} · dobladillos ${hem}${fold ? " · al doblez" : ""}`,
    summary: "Resumen",
    printing: "Impresión",
    paper: "Papel del PDF",
    reduce: "Reducción",
    divided: (k: number) => `dimensiones ÷ ${k}`,
    fullSize: "tamaño real",
    mini: (k: number) => `mini ÷ ${k}`,
    miniNote: (dim: string, least: string) =>
      `Minipatrón, para probar el montaje con un retal${dim ? `: ${dim}` : ""}. Los márgenes (paso Recorte) se reducen con él, sin bajar de ${least}: por debajo, ya no se puede coser.`,
    files: "Archivos",
    suspended: "Exportaciones suspendidas hasta que se corrija el trazado (paso Corte).",
    notches: "Los piquetes se enfrentan de una pieza a otra (dobles en la espalda). El DXF AAMA siempre contiene las piezas enteras; el DXF ASTM sigue la opción «al doblez».",
    stepsLabel: "Pasos del patrón",
    imported: (n: number) => `DXF importado: ${n} ${plural(n, "pieza", "piezas")}`,
    close: "Cerrar",
    readIn: (units: string) => `Leído en ${units}`,
    units: { mm: "milímetros", cm: "centímetros", in: "pulgadas" },
    guessed: " (unidad deducida de los tamaños)",
    on: ", sobre ",
    lines: { sew: "la línea de costura", cut: "la línea de corte (márgenes incluidos, si los hay)", other: "el contorno cerrado más grande" },
    dxfHelp: "Un DXF no indica ni las costuras ni dónde se lleva cada pieza: en el editor 2D, comprueba la zona y la altura de cada pieza (lista «Piezas») y luego cose los bordes con la herramienta «Costura».",
    pattern: "Patrón",
    piecesCount: (n: number) => `${n} ${plural(n, "pieza", "piezas")}`,
    computing: "Calculando…",
    cutLine: "Corte (márgenes incluidos)",
    closeEditor: "Cerrar el editor 2D",
    openEditor: "Editar el patrón en 2D",
    hideDims: "Ocultar las cotas",
    showDims: "Ver las cotas",
    edited: (n: number) => `${n} ${plural(n, "punto modificado", "puntos modificados")} · `,
    restore: "restablecer el trazado",
    invalid: "La 3D conserva la última versión válida; exportaciones suspendidas.",
    cutSettings: "Ajustes del corte",
    settings: "Ajustes",
    sewing: (p: number) => `Costura y drapeado… ${p} %`,
    follows: "El patrón sigue la morfología del maniquí.",
    refilled: "El objeto se vuelve a coser y rellenar con cada cambio.",
  },
  de: {
    steps: { coupe: "Schnitt", decoupe: "Zuschnitt", export: "Export" },
    patternOf: (name: string) => `Schnittmuster: ${name}`,
    fold: " (Bruch)",
    exports: {
      pdf: "In Originalgröße, auf zusammenzufügende Seiten verteilt",
      svg: "Ein Blatt in Originalgröße (Plotter, Schneidegerät)",
      dxf: "Ganze Teile, für CLO, Gerber, Optitex…",
      astm: "Norm ASTM D6673: Knipse als Punkte, halbe Teile im Bruch",
    },
    pdfNote: (paper: string) => `In Originalgröße, auf ${paper} zusammenzufügende Seiten verteilt`,
    rollNote: (paper: string) => `In Originalgröße, an einem Stück auf einer Plotter-${paper}`,
    paperGroups: { home: "Drucker: Seiten zum Zusammenfügen", large: "Großformat: weniger Seiten", roll: "Plotter: Rolle, nichts zusammenzufügen" },
    margins: "Zugaben",
    seam: "Nahtzugaben",
    hem: "Säume (unten und Ärmel)",
    onFold: "Symmetrische Teile im Bruch",
    halves: "(halbe Teile)",
    finishes: "Kantenabschlüsse",
    finishesHelp: "Wie jede freie Kante rundherum abgeschlossen wird: ihre Zugabe beim Zuschnitt und die zusätzlich zuzuschneidenden Teile (Bündchen, Schrägband, Beleg).",
    garment: "Kleidungsstück",
    pieces: "Teile",
    miniMargins: "Zugaben des Mini-Schnittmusters",
    marginsValue: (seam: string, hem: string, fold: boolean) => `${seam} · Säume ${hem}${fold ? " · im Bruch" : ""}`,
    summary: "Übersicht",
    printing: "Drucken",
    paper: "PDF-Papier",
    reduce: "Verkleinerung",
    divided: (k: number) => `Maße ÷ ${k}`,
    fullSize: "Originalgröße",
    mini: (k: number) => `Mini ÷ ${k}`,
    miniNote: (dim: string, least: string) =>
      `Mini-Schnittmuster, um die Verarbeitung an einem Rest zu testen${dim ? `: ${dim}` : ""}. Die Zugaben (Schritt Zuschnitt) schrumpfen mit, nie unter ${least}: darunter lässt es sich nicht mehr nähen.`,
    files: "Dateien",
    suspended: "Exporte sind ausgesetzt, bis die Zeichnung korrigiert ist (Schritt Schnitt).",
    notches: "Knipsmarken liegen sich von Teil zu Teil gegenüber (doppelt am Rücken). Die AAMA-DXF enthält immer die ganzen Teile; die ASTM-DXF folgt der Option „im Bruch“.",
    stepsLabel: "Schritte des Schnittmusters",
    imported: (n: number) => `DXF importiert: ${n} ${plural(n, "Teil", "Teile")}`,
    close: "Schließen",
    readIn: (units: string) => `Gelesen in ${units}`,
    units: { mm: "Millimetern", cm: "Zentimetern", in: "Zoll" },
    guessed: " (Einheit anhand der Größen geschätzt)",
    on: ", auf ",
    lines: { sew: "der Nahtlinie", cut: "der Schnittlinie (Zugaben inbegriffen, falls vorhanden)", other: "dem größten geschlossenen Umriss" },
    dxfHelp: "Eine DXF sagt weder, wo die Nähte sind, noch wo jedes Teil getragen wird: Prüfen Sie im 2D-Editor Zone und Höhe jedes Teils (die Liste „Teile“) und nähen Sie dann die Kanten mit dem Werkzeug „Naht“.",
    pattern: "Schnittmuster",
    piecesCount: (n: number) => `${n} ${plural(n, "Teil", "Teile")}`,
    computing: "Wird berechnet…",
    cutLine: "Schnitt (Zugaben inbegriffen)",
    closeEditor: "2D-Editor schließen",
    openEditor: "Schnittmuster in 2D bearbeiten",
    hideDims: "Maße ausblenden",
    showDims: "Maße anzeigen",
    edited: (n: number) => `${n} ${plural(n, "Punkt bearbeitet", "Punkte bearbeitet")} · `,
    restore: "Zeichnung wiederherstellen",
    invalid: "Das 3D behält die letzte gültige Version; Exporte ausgesetzt.",
    cutSettings: "Passform-Einstellungen",
    settings: "Einstellungen",
    sewing: (p: number) => `Nähen und Drapieren… ${p} %`,
    follows: "Das Schnittmuster folgt dem Körper der Puppe.",
    refilled: "Das Objekt wird bei jeder Änderung neu genäht und gefüllt.",
  },
});

/** The three jobs of the tab, one at a time: the cut, what cutting it takes, the files. */
export type PatternStep = "coupe" | "decoupe" | "export";

const STEPS: PatternStep[] = ["coupe", "decoupe", "export"];

interface Props {
  /** The step shown (kept by Studio.tsx, so that it outlives a change of tab). */
  step: PatternStep;
  onStep: (s: PatternStep) => void;
  pattern: Pattern | null;
  garment: GarmentDef;
  /** What the last DXF import read, told under the garment until dismissed. */
  imported: DxfImport | null;
  onDismissImported: () => void;
  params: GarmentParams;
  onParams: (p: GarmentParams) => void;
  measures: BodyMeasures | null;
  progress: number;
  cutting: ExportOptions;
  onCutting: (o: ExportOptions) => void;
  /** By how much the exports divide the pattern's dimensions (1: full size). */
  reduce: number;
  onReduce: (k: number) => void;
  /** The textile worn and the fabric to buy: what the length to buy is worked out for. */
  textile: Textile;
  fabric: FabricChoice;
  onFabric: (f: FabricChoice) => void;
  /** What it is filled with (null: it is not), and how many colours its embroidery has (0: none): among the supplies. */
  filling: Filling | null;
  embroidery: number;
  editorOpen: boolean;
  onEditor: (open: boolean) => void;
  /** Number of edited points. */
  editCount: number;
  onResetEdits: () => void;
  /** Problems of the edited pattern (it cannot be sewn or exported). */
  issues: string[];
}

const pts = (p: [number, number][]) => p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");

function PreviewPrim({ p }: { p: Prim }) {
  if (p.kind === "text") return null;
  const d = `M${pts(p.pts).replaceAll(" ", "L")}${p.closed || p.fill ? "Z" : ""}`;
  switch (p.role) {
    case "cut":
      return <path d={d} fill="white" stroke="var(--color-ink)" strokeWidth={0.3} strokeLinejoin="round" />;
    case "seam": {
      const c = seamColor(p.seam);
      return c ? (
        <path d={d} fill="none" stroke={c} strokeWidth={0.8} strokeLinecap="round" />
      ) : (
        <path d={d} fill="none" stroke="var(--color-muted)" strokeWidth={0.3} strokeDasharray="1 0.7" />
      );
    }
    case "notch":
      return <path d={d} stroke="var(--color-ink)" strokeWidth={0.4} />;
    case "fold":
      return <path d={d} fill="none" stroke="var(--color-muted)" strokeWidth={0.35} strokeDasharray="2.4 0.8 0.4 0.8" />;
    case "marking":
      return <path d={d} fill="none" stroke="var(--color-ink)" strokeWidth={0.45} strokeDasharray="2 0.6" strokeLinecap="round" />;
    case "grain":
      return p.fill ? <path d={d} fill="var(--color-muted)" /> : <path d={d} fill="none" stroke="var(--color-muted)" strokeWidth={0.3} />;
    case "inner":
      return p.fill ? <path d={d} fill="var(--color-ink)" /> : <path d={d} fill="none" stroke="var(--color-ink)" strokeWidth={0.3} strokeLinejoin="round" />;
    case "placement":
      return <path d={d} fill="none" stroke="var(--color-ink)" strokeWidth={0.3} strokeDasharray="1 0.7" />;
    default:
      return null;
  }
}

/** Least width of the preview's frame (cm): what the line widths and the names are sized for. */
const PREVIEW_MIN = 70;
/** Room a piece's name takes under it in the preview (cm). */
const PREVIEW_NAME = 26;

/** Cut pieces side by side: cutting line, stitching line coloured by seam, notches, grain / fold. */
function PatternSvg({ pattern, cutting }: { pattern: Pattern; cutting: ExportOptions }) {
  const t = useT(T);
  const sheet = useMemo(() => {
    const pieces = cutPieces(pattern, cutting.allowances, { fold: cutting.fold });
    const blocks = pieces.map((p) => pieceBlock(p, "preview"));
    // Pieces narrower than their names (a wipe's) are set further apart: the names are written under them.
    return { pieces, ...layoutRow(blocks, Math.max(6, PREVIEW_NAME - Math.min(...blocks.map((b) => b.w)))) };
  }, [pattern, cutting]);
  const { width, height, prims, slots, pieces } = sheet;
  return (
    // A small thing (a 10 cm wipe) is drawn small, in a frame no narrower than PREVIEW_MIN: the marks and the names keep their size.
    <svg viewBox={`${-3 - Math.max(0, PREVIEW_MIN - width) / 2} -3 ${Math.max(width, PREVIEW_MIN) + 6} ${height + 12}`} className="w-full" role="img" aria-label={t.patternOf(term(pattern.name))}>
      {prims.map((p, i) => (
        <PreviewPrim key={i} p={p} />
      ))}
      {pieces.map((piece, i) => (
        <text key={piece.id} x={slots[i].x + slots[i].w / 2} y={height + 7} textAnchor="middle" fontSize={3.4} fill="var(--color-ink)">
          {term(piece.name)}
          {piece.quantity > 1 ? ` ×${piece.quantity}` : ""}
          {piece.onFold ? t.fold : ""}
        </text>
      ))}
    </svg>
  );
}

/** File name from the pattern name: "Cape à capuche" → "cape-a-capuche". */
const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const EXPORTS = [
  { id: "pdf", label: "PDF", run: exportPdf, ext: "pdf" },
  { id: "svg", label: "SVG 1:1", run: exportSvg, ext: "svg" },
  { id: "dxf", label: "DXF AAMA", run: exportDxf, ext: "dxf" },
  { id: "astm", label: "DXF ASTM", run: exportDxfAstm, ext: "dxf" },
] as const;

/** Seam and hem allowances, and whether symmetric pieces are cut on the fold: what the cutting line and the fabric length both come from. */
function MarginsSection({ cutting, onCutting }: { cutting: ExportOptions; onCutting: (o: ExportOptions) => void }) {
  const u = useUnits();
  const t = useT(T);
  const al = cutting.allowances;
  return (
    <Section title={t.margins}>
      <div className="space-y-4">
        <RangeField
          label={t.seam}
          min={0}
          max={2}
          step={0.1}
          value={al.seam}
          display={u.length(al.seam)}
          onChange={(v) => onCutting({ ...cutting, allowances: { ...al, seam: v } })}
        />
        <RangeField
          label={t.hem}
          min={0}
          max={5}
          step={0.5}
          value={al.hem}
          display={u.length(al.hem)}
          onChange={(v) => onCutting({ ...cutting, allowances: { ...al, hem: v } })}
        />
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={cutting.fold} onChange={(e) => onCutting({ ...cutting, fold: e.target.checked })} className="accent-ink" />
          <span className="font-medium">
            <Gloss>{t.onFold}</Gloss>
          </span>
          <span className="text-muted">{t.halves}</span>
        </label>
      </div>
    </Section>
  );
}

/**
 * How each free edge is finished (lib/pattern/finish.ts), ring by ring: a hem, a rib band, a
 * bias, a facing or a raw edge. Kept with the cutting settings: what the cutting line, the
 * extra pieces and the sewing order come from.
 */
function FinishesSection({ pattern, cutting, onCutting }: { pattern: Pattern; cutting: ExportOptions; onCutting: (o: ExportOptions) => void }) {
  const t = useT(T);
  const al = cutting.allowances;
  if (!freeRings(pattern).length) return null;
  return (
    <Section title={t.finishes}>
      <p className="mb-3 text-[11px] text-muted">
        <Gloss>{t.finishesHelp}</Gloss>
      </p>
      <FinishList pattern={pattern} finishes={al.finishes} onFinishes={(finishes) => onCutting({ ...cutting, allowances: { ...al, finishes } })} />
    </Section>
  );
}

/** What is about to be exported, at which scale, then the files. */
function ExportStep({
  pattern, garment, cutting, reduce, onReduce, textile, fabric, filling, embroidery, issue,
}: {
  pattern: Pattern | null;
  garment: GarmentDef;
  cutting: ExportOptions;
  reduce: number;
  onReduce: (k: number) => void;
  textile: Textile;
  fabric: FabricChoice;
  filling: Filling | null;
  embroidery: number;
  issue: string | undefined;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const u = useUnits();
  const t = useT(T);
  // The paper of the tiled PDF: a setting, kept from one visit to the next.
  const { paper } = useSettings();
  // An edited pattern with problems cannot be cut: neither laid out nor exported.
  const cut = issue ? null : pattern;
  // What the files hold: the pattern, or its miniature. The fabric told is the one it takes.
  const mini = useMemo(() => cut && miniature(cut, reduce), [cut, reduce]);
  // Its allowances are narrowed with it: what the files are cut with, and the fabric counted for.
  const cutAs = useMemo(() => ({ ...cutting, allowances: miniAllowances(cutting.allowances, reduce) }), [cutting, reduce]);
  const { complete, bought } = useMarker(mini, cutAs, textile, fabric);
  // What to buy: shown here, and printed with the sewing order.
  const supplies = mini
    ? suppliesOf(mini, { allowances: cutAs.allowances, units: u.units, fabric: { name: textileName(textile), width: fabric.width, length: complete ? bought : null }, filling, embroidery, reduce })
    : [];
  const run = (e: (typeof EXPORTS)[number]) => {
    if (!cut) return;
    setBusy(e.id);
    // Let the button repaint before the (synchronous) layout search.
    setTimeout(() => {
      try {
        download(e.run(cut, { ...cutting, reduce, paper, units: u.units, supplies: suppliesTold(supplies) }), `${slug(term(cut.name))}${reduce > 1 ? `-mini-${reduce}` : ""}${e.id === "astm" ? "-astm" : ""}.${e.ext}`);
      } finally {
        setBusy(null);
      }
    }, 0);
  };
  // Pieces as cut: a piece listed twice for the simulation is one piece cut ×2.
  const counts = new Map<string, number>();
  for (const p of pattern?.pieces ?? []) counts.set(term(p.name), (counts.get(term(p.name)) ?? 0) + 1);
  const rows: [string, string][] = [
    [t.garment, garment.image && garment.cut ? `${garment.name} · ${CUT_LABELS[garment.cut].toLowerCase()}` : garment.name],
    [t.pieces, counts.size ? [...counts].map(([name, n]) => (n > 1 ? `${name} ×${n}` : name)).join(", ") : "—"],
    [reduce > 1 ? t.miniMargins : t.margins, t.marginsValue(u.length(cutAs.allowances.seam), u.length(cutAs.allowances.hem), cutting.fold)],
  ];
  return (
    <>
      <Section title={t.summary}>
        <dl className="grid gap-px overflow-hidden rounded-lg border border-line bg-line text-xs">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 bg-white px-3 py-2">
              <dt className="shrink-0 text-muted">
                <Gloss>{label}</Gloss>
              </dt>
              <dd className="text-right font-medium tabular-nums">
                <Gloss>{value}</Gloss>
              </dd>
            </div>
          ))}
        </dl>
      </Section>
      {supplies.length > 0 && (
        <Section title={suppliesTitle()} aside={reduce > 1 ? t.mini(reduce) : undefined}>
          <ul className="grid gap-px overflow-hidden rounded-lg border border-line bg-line text-xs">
            {supplies.map((s, i) => (
              <li key={i} className="bg-white px-3 py-2">
                <span className="flex justify-between gap-3">
                  <span className="font-medium">
                    <Gloss>{s.label}</Gloss>
                  </span>
                  <span className="shrink-0 text-right font-medium tabular-nums">{s.quantity}</span>
                </span>
                {s.detail && (
                  <span className="mt-0.5 block text-[11px] leading-snug text-muted">
                    <Gloss>{s.detail}</Gloss>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title={t.printing}>
        <label className="mb-4 flex items-center justify-between gap-3 text-xs">
          <span className="font-medium">{t.paper}</span>
          <select
            value={paper}
            onChange={(e) => isPaper(e.target.value) && setSettings({ paper: e.target.value })}
            className="cursor-pointer rounded-full border border-line bg-white px-2.5 py-1 font-medium outline-none transition-colors hover:border-ink focus-visible:border-ink"
          >
            {/* A home or office printer, a print shop's large sheets, a plotter's rolls. */}
            {(["home", "large", "roll"] as const).map((group) => (
              <optgroup key={group} label={t.paperGroups[group]}>
                {PAPER_IDS.filter((id) => (isRoll(id) ? "roll" : PAPERS[id].w > PAPERS.a3.w + 1 ? "large" : "home") === group).map((id) => (
                  <option key={id} value={id}>
                    {PAPERS[id].label} · {PAPERS[id].size}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <RangeField
          label={t.reduce}
          min={1}
          max={MAX_REDUCE}
          step={1}
          value={reduce}
          display={reduce > 1 ? t.divided(reduce) : t.fullSize}
          ends={[t.fullSize, t.mini(MAX_REDUCE)]}
          onChange={onReduce}
        />
        {reduce > 1 && (
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            <Gloss>
              {t.miniNote(mini?.dims[0] ? `${term(mini.dims[0].label).toLowerCase()} ${u.length(mini.dims[0].value)}` : "", u.length(MINI_ALLOWANCE))}
            </Gloss>
          </p>
        )}
      </Section>
      <Section title={t.files}>
        <div className="space-y-2">
          {EXPORTS.map((e) => (
            <button
              key={e.id}
              type="button"
              disabled={!cut || busy !== null}
              onClick={() => run(e)}
              className="flex w-full items-center gap-3 rounded-[10px] border border-line bg-white px-3 py-2.5 text-left transition-colors hover:border-ink disabled:pointer-events-none disabled:opacity-50"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold">{e.id === "pdf" ? `PDF ${PAPERS[paper].label}` : e.label}</span>
                <span className="block text-[11px] text-muted">
                  <Gloss passive>{e.id === "pdf" ? (isRoll(paper) ? t.rollNote(PAPERS[paper].label) : t.pdfNote(PAPERS[paper].label)) : t.exports[e.id]}</Gloss>
                </span>
              </span>
              {busy === e.id ? (
                <span className="text-xs text-muted">…</span>
              ) : (
                <svg viewBox="0 0 20 20" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M10 3v10M6 9l4 4 4-4M4 16h12" />
                </svg>
              )}
            </button>
          ))}
          {issue && (
            <p className="text-[11px] text-[#b2442f]" role="alert">
              {issue} {t.suspended}
            </p>
          )}
          <p className="pt-1 text-[11px] leading-relaxed text-muted">
            <Gloss>{t.notches}</Gloss>
          </p>
        </div>
      </Section>
    </>
  );
}

export function PatternPanel({
  step, onStep, pattern, garment, imported, onDismissImported, params, onParams, measures, progress, cutting, onCutting, reduce, onReduce, textile, fabric, onFabric, filling, embroidery, editorOpen, onEditor, editCount, onResetEdits, issues,
}: Props) {
  const u = useUnits();
  const t = useT(T);
  const [dims, setDims] = useState(false);
  const simulating = progress > 0 && progress < 1;
  const read = garment.id === "free" ? imported : null;
  // Pieces to cut, as printed (a piece listed twice for the simulation is one piece cut ×2).
  const pieceCount = pattern ? new Set(pattern.pieces.map((p) => p.name)).size : 0;
  // A step is read from its top: the panel is scrolled back when the step changes.
  const go = (id: PatternStep) => (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.closest('[role="tabpanel"]')?.scrollTo({ top: 0 });
    onStep(id);
  };
  return (
    <>
      {/* The steps, kept in sight above what scrolls (the margins undo the panel's padding: Studio.tsx). */}
      <div className="sticky -top-5 z-10 -mx-5 -mt-5 border-b border-line bg-panel px-5 py-3">
        <div role="tablist" aria-label={t.stepsLabel} className="grid grid-cols-3 gap-0.5 rounded-full border border-line bg-white p-[3px]">
          {STEPS.map((id, i) => (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={step === id}
              onClick={go(id)}
              className="rounded-full py-1.5 text-xs font-medium text-muted transition-colors hover:text-ink aria-selected:bg-ink aria-selected:text-white"
            >
              {i + 1} · {t.steps[id]}
            </button>
          ))}
        </div>
      </div>

      {step === "coupe" && (
        <>
          {read && (
            <div className="rounded-lg border border-line bg-white/70 p-3 text-[11px] leading-relaxed" role="status">
              <p className="flex items-start justify-between gap-2 font-semibold">
                <span>{t.imported(read.pieces.length)}</span>
                <button type="button" onClick={onDismissImported} aria-label={t.close} className="-mt-0.5 text-muted hover:text-ink">
                  ×
                </button>
              </p>
              <p className="mt-1 text-muted">
                {t.readIn(t.units[read.units])}
                {read.guessed ? t.guessed : ""}
                {t.on}
                <Gloss>{t.lines[read.line]}</Gloss> :{" "}
                {read.pieces.map((p) => `${p.name} ${u.number(p.width, 0)} × ${u.length(p.height, 0)}`).join(", ")}.
              </p>
              <p className="mt-1">{t.dxfHelp}</p>
            </div>
          )}

          <Section title={t.pattern} aside={pattern ? t.piecesCount(pieceCount) : undefined}>
            <div className="rounded-lg border border-line bg-white/60 p-3">
              {pattern ? <PatternSvg pattern={pattern} cutting={cutting} /> : <p className="text-xs text-muted">{t.computing}</p>}
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted">
                {pattern && seamLegend(pattern).map((l) => <Legend key={l.label} color={l.color} label={l.label} />)}
                <Legend color="var(--color-ink)" label={t.cutLine} thin />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onEditor(!editorOpen)}
                aria-pressed={editorOpen}
                className="rounded-full border border-ink px-3 py-1.5 text-xs font-medium transition-colors hover:bg-ink hover:text-white aria-pressed:bg-ink aria-pressed:text-white"
              >
                {editorOpen ? t.closeEditor : t.openEditor}
              </button>
              {pattern && (
                <button
                  type="button"
                  onClick={() => setDims(!dims)}
                  aria-expanded={dims}
                  className="text-xs font-medium underline underline-offset-2 transition-colors hover:text-muted"
                >
                  {dims ? t.hideDims : t.showDims}
                </button>
              )}
            </div>
            {editCount > 0 && (
              <p className="mt-2 text-[11px] text-muted">
                {t.edited(editCount)}
                <button type="button" onClick={onResetEdits} className="underline underline-offset-2 hover:text-ink">
                  {t.restore}
                </button>
              </p>
            )}
            {issues.length > 0 && (
              <p className="mt-2 text-[11px] text-[#b2442f]" role="alert">
                {issues[0]} {t.invalid}
              </p>
            )}
            {pattern && dims && (
              <dl className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-line bg-line text-center text-xs">
                {pattern.dims.map(({ label, value }) => (
                  <div key={label} className="bg-panel px-1 py-2">
                    <dt className="text-[10px] text-muted">
                      <Gloss>{term(label)}</Gloss>
                    </dt>
                    <dd className="font-semibold tabular-nums">{u.length(value)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Section>

          {/* A pattern drawn or imported has no settings: its shape is its tracing. */}
          {garment.params.some((s) => !s.tab) && (
            <Section title={isWorn(garment) ? t.cutSettings : t.settings}>
              <div className="space-y-4">
                {garment.params.filter((s) => !s.tab).map((s) => {
                  const v = params[s.key] ?? garment.defaults[s.key];
                  // A length unless the setting says otherwise: written in the unit of the settings, to the slider's step.
                  const text = (x: number, digits: number) => (s.unit ? `${x.toFixed(digits)} ${s.unit}` : u.length(x, digits));
                  const digits = (String(s.step ?? 1).split(".")[1] ?? "").length;
                  // Automatic settings (value 0): shown at the value worked out from the body.
                  const auto = s.auto && v <= 0 ? (measures ? (isWorn(garment) ? gradedAuto(s, measures) : s.auto(measures)) : null) : null;
                  // On a child the lengths are graded with the body (lib/pattern/grade.ts): shown as its pattern has them.
                  const body = isWorn(garment) ? measures : null;
                  const g = (x: number) => gradedValue(s, x, body);
                  // A choice (a dog's build): one button for each.
                  if (s.choices)
                    return (
                      <div key={s.key}>
                        <div className="mb-1 text-xs font-medium">{s.label}</div>
                        <div className="flex flex-wrap gap-1" role="group" aria-label={s.label}>
                          {s.choices.map((choice, i) => (
                            <button
                              key={choice}
                              type="button"
                              aria-pressed={Math.round(v) === i}
                              onClick={() => onParams({ ...params, [s.key]: i })}
                              className="rounded-full border border-line px-2.5 py-1 text-xs transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
                            >
                              {choice}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  return (
                    <RangeField
                      key={s.key}
                      label={s.label}
                      min={g(s.min)}
                      max={g(s.max)}
                      step={s.step}
                      value={auto ?? g(v > 0 || !s.auto ? v : s.min)}
                      display={s.auto && v <= 0 ? `auto · ${auto == null ? "—" : text(auto, 0)}` : s.maxLabel && v >= s.max ? s.maxLabel : text(g(v), digits)}
                      ends={s.ends}
                      onChange={(x) => onParams({ ...params, [s.key]: Math.min(s.max, Math.max(s.min, ungradedValue(s, x, body))) })}
                      onDoubleClick={s.auto ? () => onParams({ ...params, [s.key]: 0 }) : undefined}
                    />
                  );
                })}
              </div>
            </Section>
          )}
        </>
      )}

      {step === "decoupe" && (
        <>
          <MarginsSection cutting={cutting} onCutting={onCutting} />
          {pattern && !issues.length && <FinishesSection pattern={pattern} cutting={cutting} onCutting={onCutting} />}
          <MarkerSection pattern={issues.length ? null : pattern} cutting={cutting} textile={textile} fabric={fabric} onFabric={onFabric} />
        </>
      )}

      {step === "export" && <ExportStep pattern={pattern} garment={garment} cutting={cutting} reduce={reduce} onReduce={onReduce} textile={textile} fabric={fabric} filling={filling} embroidery={embroidery} issue={issues[0]} />}

      {/* The garment is sewn again by itself whenever the pattern, the body or the fabric changes. */}
      <p className="text-[11px] text-muted">
        <Gloss>{simulating ? t.sewing(Math.round(progress * 100)) : isWorn(garment) ? t.follows : t.refilled}</Gloss>
      </p>
    </>
  );
}

function Legend({ color, label, thin }: { color: string; label: string; thin?: boolean }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`${thin ? "h-px" : "h-0.5"} w-3 rounded`} style={{ background: color }} />
      <span>
        <Gloss>{label}</Gloss>
      </span>
    </span>
  );
}
