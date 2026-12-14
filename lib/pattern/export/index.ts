import { allowanceNote, cutPieces, type Allowances, type CutPiece } from "../markings";
import { ASSEMBLY_NOTE, assemblySteps } from "../assembly";
import { layoutShelves, pieceBlock, rotateBlock, testSquareBlock, textBlock, type Block, type Sheet } from "../sheet";
import type { P2 } from "../curves";
import type { Pattern } from "../types";
import { formatLength, noteLength, type Units } from "../../units";
import { piecesToDxf } from "./dxf";
import { DEFAULT_PAPER, sheetToPdf, tileGrid, tileOf, type PaperId, type Tile } from "./pdf";

export { DEFAULT_PAPER, isPaper, PAPER_IDS, PAPERS, type PaperId } from "./pdf";
import { sheetToSvg } from "./svg";

/** Pattern exports: 1:1 SVG, PDF tiled on the paper chosen, AAMA DXF. */

export interface ExportOptions {
  allowances: Allowances;
  /** Front / back cut on the fold (half pieces). Ignored by the DXF (whole pieces). */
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
  return {
    ...pattern,
    name: `${pattern.name} (mini ÷${k.toLocaleString("fr-FR")})`,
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
  return { seam: narrowed(al.seam), hem: narrowed(al.hem) };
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
    pattern: miniature(pattern, k),
    allowances: miniAllowances(o.allowances, k),
    text: Math.min(1, 2.5 / k),
    mini: k > 1 ? [`Mini patron : dimensions ÷${k.toLocaleString("fr-FR")}, marges réduites d'autant (${noteLength(MINI_ALLOWANCE, o.units ?? "cm")} au moins)`] : [],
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
 */
function packForTiles(blocks: Block[], tile: Tile, paged = false): Sheet {
  let best: { sheet: Sheet; pages: number; turned: number; area: number } | null = null;
  const turnedVariants = blocks.map(rotateBlock);
  const upright = blocks.reduce((m, b, i) => (b.upright ? m | (1 << i) : m), 0);
  for (let mask = 0; mask < 1 << blocks.length; mask++) {
    if (mask & upright) continue;
    const set = blocks.map((b, i) => (mask & (1 << i) ? turnedVariants[i] : b));
    const turned = blocks.filter((_, i) => mask & (1 << i)).length;
    for (let cols = 1; cols <= 12; cols++) {
      const sheet = layoutShelves(set, cols * tile.w, GAP, MARGIN, paged ? tile : undefined);
      if (!sheet) continue;
      const { pages } = tileGrid(sheet, tile);
      const area = sheet.width * sheet.height;
      if (!best || pages < best.pages || (pages === best.pages && (turned < best.turned || (turned === best.turned && area < best.area))))
        best = { sheet, pages, turned, area };
    }
  }
  return best!.sheet;
}

function summary(pieces: CutPiece[]): string {
  return pieces.map((p) => `${p.number} ${p.name} ×${p.quantity}${p.onFold ? " (au pli)" : ""}`).join(", ");
}

/** The size the pattern was drafted to, its lengths in the unit: "poitrine finie 96 cm · longueur 68 cm". */
function sizeNote(pattern: Pattern, units: Units = "cm"): string {
  return pattern.sizeNote.map((part) => (typeof part === "string" ? part : `${part.label} ${formatLength(part.cm, units, 0)}`)).join(" · ");
}

function stamp(pattern: Pattern, units?: Units): string {
  return `${pattern.name} · ${sizeNote(pattern, units)} · ${new Date().toLocaleDateString("fr-FR")}`;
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
    details: [stamp(pattern, o.units), `Pièces : ${summary(pieces)}`, allowanceNote(allowances, o.units), ...mini],
    assembly: { note: ASSEMBLY_NOTE, steps: assemblySteps(pattern, o.units) },
  });
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

export function exportSvg(full: Pattern, o: ExportOptions): Blob {
  const { pattern, allowances, text, mini, labelled } = drawn(full, o);
  const pieces = cutPieces(pattern, allowances, { fold: o.fold, units: o.units }).map(labelled);
  const blocks = [
    testSquareBlock(pattern.name, [stamp(pattern, o.units), `Pièces : ${summary(pieces)}`, allowanceNote(allowances, o.units), ...mini, "Échelle 1:1 — imprimer à 100 %"], o.units),
    textBlock("Ordre de montage", [ASSEMBLY_NOTE, ...assemblySteps(pattern, o.units)]),
    ...pieces.map((p) => pieceBlock(p, "print", text)),
  ];
  const sheet = packForTiles(blocks, tileOf(DEFAULT_PAPER));
  return new Blob([sheetToSvg(sheet, pattern.name)], { type: "image/svg+xml" });
}

export function exportDxf(full: Pattern, o: ExportOptions): Blob {
  const { pattern, allowances, mini } = drawn(full, o);
  const pieces = cutPieces(pattern, allowances, { fold: false, units: o.units });
  const hasAllowance = allowances.seam > 0 || allowances.hem > 0;
  const size = mini.length ? `${sizeNote(pattern, o.units)} · dimensions ÷${o.reduce!.toLocaleString("fr-FR")}` : sizeNote(pattern, o.units);
  const assembly = [ASSEMBLY_NOTE, ...assemblySteps(pattern, o.units)];
  return new Blob([piecesToDxf(pieces, { style: pattern.name, sizeNote: size, hasAllowance, assembly })], { type: "application/dxf" });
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
