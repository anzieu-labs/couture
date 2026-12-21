import { allowanceNote, cutPieces, type Allowances, type CutPiece } from "../markings";
import { assemblyNote, assemblySteps } from "../assembly";
import { currentLanguage, LOCALE, messages, tr } from "../../i18n";
import { term } from "../../i18n/terms";
import { suppliesTitle } from "../supplies";
import { layoutShelves, pieceBlock, rotateBlock, testSquareBlock, textBlock, type Block, type Sheet } from "../sheet";
import type { P2 } from "../curves";
import type { Pattern, PiecePoint } from "../types";
import { formatLength, noteLength, type Units } from "../../units";
import { piecesToDxf, type DxfStandard } from "./dxf";
import { DEFAULT_PAPER, sheetToPdf, tileGrid, tileOf, type PaperId, type Tile } from "./pdf";

export { DEFAULT_PAPER, isPaper, isRoll, PAPER_IDS, PAPERS, type PaperId } from "./pdf";
import { sheetToSvg } from "./svg";

/** Pattern exports: 1:1 SVG, PDF tiled on the paper chosen, AAMA and ASTM DXF. Written in the language of the page. */

const W = messages({
  fr: {
    mini: (k: string) => `(mini ÷${k})`,
    miniNote: (k: string, least: string) => `Mini patron : dimensions ÷${k}, marges réduites d'autant (${least} au moins)`,
    onFold: " (au pli)",
    pieces: (list: string) => `Pièces : ${list}`,
    scale: "Échelle 1:1 — imprimer à 100 %",
    order: "Ordre de montage",
    divided: (k: string) => `dimensions ÷${k}`,
  },
  en: {
    mini: (k: string) => `(mini ÷${k})`,
    miniNote: (k: string, least: string) => `Mini pattern: dimensions ÷${k}, allowances narrowed as much (${least} at least)`,
    onFold: " (on the fold)",
    pieces: (list: string) => `Pieces: ${list}`,
    scale: "Scale 1:1 — print at 100 %",
    order: "Sewing order",
    divided: (k: string) => `dimensions ÷${k}`,
  },
  es: {
    mini: (k: string) => `(mini ÷${k})`,
    miniNote: (k: string, least: string) => `Minipatrón: dimensiones ÷${k}, márgenes reducidos otro tanto (${least} como mínimo)`,
    onFold: " (al doblez)",
    pieces: (list: string) => `Piezas: ${list}`,
    scale: "Escala 1:1 — imprimir al 100 %",
    order: "Orden de montaje",
    divided: (k: string) => `dimensiones ÷${k}`,
  },
  de: {
    mini: (k: string) => `(Mini ÷${k})`,
    miniNote: (k: string, least: string) => `Mini-Schnittmuster: Maße ÷${k}, Zugaben ebenso verschmälert (${least} mindestens)`,
    onFold: " (im Bruch)",
    pieces: (list: string) => `Teile: ${list}`,
    scale: "Maßstab 1:1 — mit 100 % drucken",
    order: "Nähreihenfolge",
    divided: (k: string) => `Maße ÷${k}`,
  },
});
const num = (k: number) => k.toLocaleString(LOCALE[currentLanguage()]);

/** The pattern with its names in the language of the page (term): what the files say. */
function told(pattern: Pattern): Pattern {
  return {
    ...pattern,
    name: term(pattern.name),
    pieces: pattern.pieces.map((p) => ({ ...p, name: term(p.name) })),
    sizeNote: pattern.sizeNote.map((part) => (typeof part === "string" ? term(part) : { ...part, label: term(part.label) })),
    dims: pattern.dims.map((d) => ({ ...d, label: term(d.label) })),
  };
}

export interface ExportOptions {
  allowances: Allowances;
  /** Front / back cut on the fold (half pieces). Ignored by the AAMA DXF (whole pieces); the ASTM one gives the halves with their mirror line. */
  fold: boolean;
  /** A miniature: every dimension of the pattern divided by this (see `miniature`). Full size when 1 or left out. */
  reduce?: number;
  /** The paper the PDF is tiled on (A4 when left out). */
  paper?: PaperId;
  /**
   * The unit the lengths written on the files are told in (cm when left out): size, allowances,
   * test square. What is drawn stays at scale 1 whatever the unit, and the DXF in millimetres.
   */
  units?: Units;
  /** What to buy, a line each (lib/pattern/supplies.ts suppliesTold): printed with the sewing order on the PDF and the SVG. */
  supplies?: string[];
}

/** The smallest miniature: dimensions divided by this. */
export const MAX_REDUCE = 10;

/**
 * The pattern with every dimension divided by k: a miniature, to try the assembly on a scrap
 * of fabric or a single sheet of paper. Only the stitching lines shrink here: the allowances
 * are added afterwards, narrowed as far as can still be sewn (`miniAllowances`). It says what
 * it is in its name, which every piece and every file carries.
 */
export function miniature(pattern: Pattern, k: number): Pattern {
  if (!(k > 1)) return pattern;
  const s = (p: P2): P2 => [p[0] / k, p[1] / k];
  const pair = (g: [P2, P2]): [P2, P2] => [s(g[0]), s(g[1])];
  const at = (p: PiecePoint): PiecePoint => ({ ...p, offset: s(p.offset) });
  return {
    ...pattern,
    name: `${pattern.name} ${tr(W).mini(num(k))}`,
    pieces: pattern.pieces.map((piece) => ({
      ...piece,
      edges: piece.edges.map((e) => ({ ...e, pts: e.pts.map(s) })),
      ...(piece.half && { half: piece.half.map((e) => ({ ...e, pts: e.pts.map(s) })) }),
      grain: pair(piece.grain),
      label: s(piece.label),
      ...(piece.foldGrain && { foldGrain: pair(piece.foldGrain) }),
      ...(piece.foldLabel && { foldLabel: s(piece.foldLabel) }),
    })),
    dims: pattern.dims.map((d) => ({ ...d, value: d.value / k })),
    ...(pattern.webbing && { webbing: { ...pattern.webbing, length: pattern.webbing.length / k } }),
    // Closures as small as the rest: their places are told from the outline, which they follow, and an offset from it.
    ...(pattern.clasps && { clasps: pattern.clasps.map((c) => ({ a: at(c.a), b: at(c.b), ...(c.row && { row: { ...c.row, size: c.row.size / k, to: { a: at(c.row.to.a), b: at(c.row.to.b) } } }) })) }),
    // Darts and pleats shrink with their pieces (told by fractions of their edges, gathers do already).
    ...(pattern.shaping && {
      shaping: pattern.shaping.map((s) => (s.kind === "gather" ? s : { ...s, width: s.width / k, length: s.length / k, ...(s.kind === "dart" && { shift: s.shift / k }) })),
    }),
  };
}

/** Narrowest allowance of a miniature (cm): under it, a seam can no longer be sewn. */
export const MINI_ALLOWANCE = 0.5;

/**
 * The allowances of a miniature: divided like the pattern, but no narrower than can be sewn
 * (and never wider than asked: an allowance already under that width is kept). At their real
 * width they would outgrow the pieces: 1 cm round a neckline of 0.7 cm.
 */
export function miniAllowances(al: Allowances, k: number): Allowances {
  if (!(k > 1)) return al;
  const narrowed = (cm: number) => Math.min(cm, Math.max(MINI_ALLOWANCE, cm / k));
  return { seam: narrowed(al.seam), hem: narrowed(al.hem), ...(al.finishes && { finishes: al.finishes }), finishScale: 1 / k };
}

/**
 * What an export draws: the pattern, reduced when asked, its allowances (narrowed with it), the size of its labels (smaller on small
 * pieces), the line that says so, and how its pieces are labelled. A piece of a miniature only says
 * how many to cut (its second note: `cutPieces`): the pattern and the allowances are told once, on
 * the sheet, and there is no room for them on the piece.
 */
function drawn(pattern: Pattern, o: ExportOptions) {
  const k = o.reduce && o.reduce > 1 ? o.reduce : 1;
  return {
    pattern: miniature(told(pattern), k),
    allowances: miniAllowances(o.allowances, k),
    text: Math.min(1, 2.5 / k),
    mini: k > 1 ? [tr(W).miniNote(num(k), noteLength(MINI_ALLOWANCE, o.units ?? "cm"))] : [],
    labelled: (p: CutPiece): CutPiece => (k > 1 ? { ...p, notes: p.notes.slice(1, 2) } : p),
  };
}

const GAP = 1.5;
const MARGIN = 0.5;

/**
 * Lays the blocks out for the fewest printed pages of that tile: every sheet width (whole
 * number of tiles) × every choice of quarter-turned blocks, shelf packed.
 * Ties go to fewer turned pieces, then to the smaller sheet.
 * `paged`: the sheet is printed on those pages (the PDF), so a piece that fits on one is kept whole.
 * On a roll (`tile.roll`), one column as wide as the roll, and the shortest length before the
 * fewest turned pieces: the length is the paper used.
 */
function packForTiles(blocks: Block[], tile: Tile, paged = false): Sheet {
  const turnedVariants = blocks.map(rotateBlock);
  const upright = blocks.reduce((m, b, i) => (b.upright ? m | (1 << i) : m), 0);
  const pack = (most: number) => {
    let best: { sheet: Sheet; pages: number; turned: number; size: number } | null = null;
    for (let mask = 0; mask < 1 << blocks.length; mask++) {
      if (mask & upright) continue;
      const set = blocks.map((b, i) => (mask & (1 << i) ? turnedVariants[i] : b));
      const turned = blocks.filter((_, i) => mask & (1 << i)).length;
      for (let cols = 1; cols <= most; cols++) {
        const sheet = layoutShelves(set, cols * tile.w, GAP, MARGIN, paged ? tile : undefined);
        if (!sheet) continue;
        const { pages } = tileGrid(sheet, tile);
        // On a roll, the length of paper used (every strip of it); on sheets, the area.
        const size = tile.roll ? Math.ceil(sheet.width / tile.w - 1e-6) * sheet.height : sheet.width * sheet.height;
        const better = tile.roll
          ? !best || pages < best.pages || (pages === best.pages && (size < best.size - 1e-6 || (Math.abs(size - best.size) <= 1e-6 && turned < best.turned)))
          : !best || pages < best.pages || (pages === best.pages && (turned < best.turned || (turned === best.turned && size < best.size)));
        if (better) best = { sheet, pages, turned, size };
      }
    }
    return best?.sheet ?? null;
  };
  // A roll narrower than a piece (a cape on a 61 cm roll): in strips side by side, like sheets.
  return (tile.roll && pack(1)) || pack(12)!;
}

function summary(pieces: CutPiece[]): string {
  return pieces.map((p) => `${p.number} ${p.name} ×${p.quantity}${p.onFold ? tr(W).onFold : ""}`).join(", ");
}

/** The size the pattern was drafted to, its lengths in the unit: "poitrine finie 96 cm · longueur 68 cm". */
function sizeNote(pattern: Pattern, units: Units = "cm"): string {
  return pattern.sizeNote.map((part) => (typeof part === "string" ? part : `${part.label} ${formatLength(part.cm, units, 0)}`)).join(" · ");
}

function stamp(pattern: Pattern, units?: Units): string {
  return `${pattern.name} · ${sizeNote(pattern, units)} · ${new Date().toLocaleDateString(LOCALE[currentLanguage()])}`;
}

export function exportPdf(full: Pattern, o: ExportOptions): Blob {
  const { pattern, allowances, text, mini, labelled } = drawn(full, o);
  const pieces = cutPieces(pattern, allowances, { fold: o.fold, units: o.units }).map(labelled);
  const paper = o.paper ?? DEFAULT_PAPER;
  const sheet = packForTiles(pieces.map((p) => pieceBlock(p, "print", text)), tileOf(paper), true);
  const bytes = sheetToPdf(sheet, {
    title: pattern.name,
    paper,
    units: o.units,
    details: [stamp(pattern, o.units), tr(W).pieces(summary(pieces)), allowanceNote(allowances, o.units), ...mini],
    supplies: o.supplies?.length ? { title: suppliesTitle(), lines: o.supplies } : undefined,
    assembly: { note: assemblyNote(), steps: assemblySteps(pattern, o.units, o.allowances.finishes) },
  });
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

export function exportSvg(full: Pattern, o: ExportOptions): Blob {
  const { pattern, allowances, text, mini, labelled } = drawn(full, o);
  const pieces = cutPieces(pattern, allowances, { fold: o.fold, units: o.units }).map(labelled);
  const blocks = [
    testSquareBlock(pattern.name, [stamp(pattern, o.units), tr(W).pieces(summary(pieces)), allowanceNote(allowances, o.units), ...mini, tr(W).scale], o.units),
    ...(o.supplies?.length ? [textBlock(suppliesTitle(), o.supplies)] : []),
    textBlock(tr(W).order, [assemblyNote(), ...assemblySteps(pattern, o.units, o.allowances.finishes)]),
    ...pieces.map((p) => pieceBlock(p, "print", text)),
  ];
  const sheet = packForTiles(blocks, tileOf(DEFAULT_PAPER));
  return new Blob([sheetToSvg(sheet, pattern.name)], { type: "image/svg+xml" });
}

/** AAMA DXF: whole pieces, notches as lines. */
export const exportDxf = (full: Pattern, o: ExportOptions) => dxf(full, o, "aama");
/** ASTM D6673 DXF: notches as points, quality validation curves, halves on the fold with their mirror line when the pattern is cut on the fold. */
export const exportDxfAstm = (full: Pattern, o: ExportOptions) => dxf(full, o, "astm");

function dxf(full: Pattern, o: ExportOptions, standard: DxfStandard): Blob {
  const { pattern, allowances, mini } = drawn(full, o);
  const pieces = cutPieces(pattern, allowances, { fold: standard === "astm" && o.fold, units: o.units });
  const hasAllowance = allowances.seam > 0 || allowances.hem > 0;
  const size = mini.length ? `${sizeNote(pattern, o.units)} · ${tr(W).divided(num(o.reduce!))}` : sizeNote(pattern, o.units);
  const assembly = [assemblyNote(), ...assemblySteps(pattern, o.units, o.allowances.finishes)];
  return new Blob([piecesToDxf(pieces, { style: pattern.name, sizeNote: size, hasAllowance, assembly }, standard)], { type: "application/dxf" });
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
