import { messages, tr } from "../i18n";
import type { P2 } from "./curves";
import { pieceBounds, type CutPiece } from "./markings";
import { noteLength, TEST_SQUARE, type Units } from "../units";

/**
 * Drawing of cut pieces on a sheet, as backend-neutral primitives (cm, x right,
 * y DOWN, origin top-left), rendered by the panel preview, the SVG and the PDF
 * exports. Styles are left to the renderers (by `role`).
 */

export type Role = "cut" | "seam" | "notch" | "grain" | "fold" | "mark" | "inner" | "placement" | "marking" | "text" | "caption";

export interface PathPrim {
  kind: "path";
  pts: P2[];
  closed?: boolean;
  fill?: boolean;
  role: Role;
  /** Seam kind of a stitching line (seam id without side), for colouring in the preview. */
  seam?: string;
}

export interface TextPrim {
  kind: "text";
  /** Baseline anchor point. */
  at: P2;
  text: string;
  /** Font size (cm). */
  size: number;
  anchor: "start" | "middle" | "end";
  bold?: boolean;
  /** Clockwise rotation (degrees) about `at`. */
  rotate?: number;
  role: Role;
  /** The name of a piece, which carries its number: where the PDF's cover map writes that number. */
  piece?: number;
}

export type Prim = PathPrim | TextPrim;

export interface Sheet {
  width: number;
  height: number;
  prims: Prim[];
}

/** Something placed on the sheet: a piece or the test square. */
export interface Block {
  w: number;
  h: number;
  /** Primitives with the block's top-left corner at (x, y). */
  draw: (x: number, y: number) => Prim[];
  /** Never turned to lay the sheet out (a column of text, read as it is written). */
  upright?: boolean;
}

const arrowHead = (tip: P2, from: P2, len: number, role: Role = "grain"): PathPrim => {
  const dx = tip[0] - from[0], dy = tip[1] - from[1];
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l, uy = dy / l, w = len * 0.4;
  return {
    kind: "path",
    pts: [tip, [tip[0] - ux * len - uy * w, tip[1] - uy * len + ux * w], [tip[0] - ux * len + uy * w, tip[1] - uy * len - ux * w]],
    closed: true,
    fill: true,
    role,
  };
};

/** The words printed on the pieces, in the language of the page. */
const W = messages({
  fr: { fold: "PLI", foldTitle: (name: string) => `PLI · MILIEU ${name}`, grain: "DROIT-FIL", square: "carré test" },
  en: { fold: "FOLD", foldTitle: (name: string) => `FOLD · CENTRE ${name}`, grain: "STRAIGHT GRAIN", square: "test square" },
  es: { fold: "DOBLEZ", foldTitle: (name: string) => `DOBLEZ · CENTRO ${name}`, grain: "HILO RECTO", square: "cuadrado de prueba" },
  de: { fold: "BRUCH", foldTitle: (name: string) => `BRUCH · MITTE ${name}`, grain: "FADENLAUF", square: "Testquadrat" },
});
const foldTitle = (name: string) => tr(W).foldTitle(name.toUpperCase());

/** Width of a line of Helvetica, near enough to lay the markings out (cm). */
const textWidth = (s: string, size: number, bold = false) => s.length * size * (bold ? 0.68 : 0.55);

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const overlap = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * Where the label of a piece goes: where the pattern asks, unless it would be written over the
 * grain line or the fold mark (a small piece, a miniature). Then it moves beside or under what
 * is in its way, to the nearest place that keeps it inside the piece.
 */
function placeLabel(at: P2, w: number, up: number, down: number, inside: Box, taken: Box[]): P2 {
  const pad = 0.25;
  const box = ([x, y]: P2): Box => ({ x0: x - w / 2, x1: x + w / 2, y0: y - up, y1: y + down });
  const spots: P2[] = [at];
  for (const t of taken) {
    spots.push([t.x1 + pad + w / 2, at[1]], [t.x0 - pad - w / 2, at[1]], [at[0], t.y1 + pad + up], [at[0], t.y0 - pad - down]);
  }
  const cost = (q: P2) => {
    const k = box(q);
    const over = taken.filter((t) => overlap(k, t)).length;
    const out = Math.max(0, inside.x0 - k.x0) + Math.max(0, k.x1 - inside.x1) + Math.max(0, inside.y0 - k.y0) + Math.max(0, k.y1 - inside.y1);
    return over * 1000 + out * 20 + Math.hypot(q[0] - at[0], q[1] - at[1]);
  };
  return spots.reduce((best, q) => (cost(q) < cost(best) ? q : best));
}

/**
 * A cut piece as a block. "print": every marking and note (1:1 output);
 * "preview": outlines, notches, grain / fold lines, no text (too small).
 * `text` scales the name and the notes, for the small pieces of a miniature.
 * The markings give way to one another on a small piece: the name is no wider
 * than the piece, the words along the grain and the fold are left out where the
 * line is too short for them, and the label keeps clear of both.
 */
export function pieceBlock(piece: CutPiece, detail: "print" | "preview", text = 1): Block {
  const b = pieceBounds(piece);
  const print = detail === "print";
  return {
    w: b.maxX - b.minX,
    h: b.maxY - b.minY,
    draw: (x, y) => {
      const T = (p: P2): P2 => [p[0] - b.minX + x, b.maxY - p[1] + y];
      const prims: Prim[] = [];
      // Cutting line; when on the fold, open at the fold (that edge is folded, not cut).
      const cut = piece.cutLine.map(T);
      if (piece.foldSegment >= 0) {
        const k = piece.foldSegment + 1;
        prims.push({ kind: "path", pts: [...cut.slice(k), ...cut.slice(0, k)], role: "cut" });
      } else prims.push({ kind: "path", pts: cut, closed: true, role: "cut" });
      for (const e of piece.seamEdges) prims.push({ kind: "path", pts: e.pts.map(T), role: "seam", seam: e.seam });
      for (const [a, c] of piece.notches) prims.push({ kind: "path", pts: [T(a), T(c)], role: "notch" });
      // Closures: buttonholes and a zip's tape as lines, a button or a snap as a circle of its size crossed where it is sewn.
      for (const [a, c] of piece.marks?.lines ?? []) prims.push({ kind: "path", pts: [T(a), T(c)], role: "mark" });
      for (const { at, size } of piece.marks?.dots ?? []) {
        const [cx, cy] = T(at), r = size / 2, k = r * 0.45;
        prims.push(
          { kind: "path", pts: Array.from({ length: 24 }, (_, i): P2 => [cx + r * Math.cos((i * Math.PI) / 12), cy + r * Math.sin((i * Math.PI) / 12)]), closed: true, role: "mark" },
          { kind: "path", pts: [[cx - k, cy - k], [cx + k, cy + k]], role: "mark" },
          { kind: "path", pts: [[cx - k, cy + k], [cx + k, cy - k]], role: "mark" },
        );
      }
      // Darts, pleats, gathers: their lines, arrows and drill holes.
      if (piece.inner) {
        for (const l of piece.inner.lines) prims.push({ kind: "path", pts: l.map(T), role: "inner" });
        for (const l of piece.inner.dashed) prims.push({ kind: "path", pts: l.map(T), role: "placement" });
        for (const [from, to] of piece.inner.arrows) {
          const a = T(from), c = T(to);
          prims.push({ kind: "path", pts: [a, c], role: "inner" }, arrowHead(c, a, Math.min(0.5, 0.4 * Math.hypot(c[0] - a[0], c[1] - a[1])), "inner"));
        }
        for (const h of piece.inner.holes) {
          const [hx, hy] = T(h);
          prims.push({ kind: "path", pts: Array.from({ length: 12 }, (_, i): P2 => [hx + 0.15 * Math.cos((i * Math.PI) / 6), hy + 0.15 * Math.sin((i * Math.PI) / 6)]), closed: true, role: "inner" });
          prims.push({ kind: "path", pts: [[hx - 0.25, hy], [hx + 0.25, hy]], role: "inner" }, { kind: "path", pts: [[hx, hy - 0.25], [hx, hy + 0.25]], role: "inner" });
        }
      }
      // What is drawn and not cut (markings.ts CutMark): a belt along its edges, a seam's opening, a clasp's points.
      for (const m of piece.annotations) {
        for (const line of m.lines) prims.push({ kind: "path", pts: line.map(T), role: "marking" });
        for (const q of m.points) {
          const [cx, cy] = T(q), r = print ? 0.35 : 0.8;
          prims.push(
            { kind: "path", pts: Array.from({ length: 16 }, (_, i): P2 => [cx + r * Math.cos((i * Math.PI) / 8), cy + r * Math.sin((i * Math.PI) / 8)]), closed: true, role: "marking" },
            { kind: "path", pts: [[cx - r, cy], [cx + r, cy]], role: "marking" },
            { kind: "path", pts: [[cx, cy - r], [cx, cy + r]], role: "marking" },
          );
        }
        if (print) {
          const [ax, ay] = T(m.at);
          // A clasp's word beside its first point; the others along their line.
          if (m.kind === "clasp") prims.push({ kind: "text", at: [ax + 0.6, ay + 0.15], text: m.label, size: 0.35 * text, anchor: "start", role: "text" });
          else prims.push({ kind: "text", at: [ax, ay + 0.12], text: m.label, size: 0.35 * text, anchor: "middle", rotate: -m.angle, role: "text" });
        }
      }

      // What the label must keep clear of (print).
      const taken: Box[] = [];

      // Grain line with arrows at both ends, no longer than a third of a short line.
      const g0 = T(piece.grain[0]), g1 = T(piece.grain[1]);
      const grainLength = Math.hypot(g1[0] - g0[0], g1[1] - g0[1]);
      const head = Math.min(print ? 0.7 : 1.6, grainLength * 0.3);
      prims.push({ kind: "path", pts: [g0, g1], role: "grain" }, arrowHead(g0, g1, head), arrowHead(g1, g0, head));
      if (print) {
        // Its name along it, where the line is long enough to carry it between the arrows.
        const named = grainLength >= textWidth(tr(W).grain, 0.4) + 2 * head + 0.4;
        const gx = (g0[0] + g1[0]) / 2, gy = (g0[1] + g1[1]) / 2;
        // Along the line, the right way up (read from below or from the right), a little to its side.
        let angle = (Math.atan2(g1[1] - g0[1], g1[0] - g0[0]) * 180) / Math.PI;
        if (angle >= 90) angle -= 180;
        else if (angle < -90) angle += 180;
        const a = (angle * Math.PI) / 180;
        if (named) prims.push({ kind: "text", at: [gx + 0.25 * Math.sin(a), gy - 0.25 * Math.cos(a)], text: tr(W).grain, size: 0.4, anchor: "middle", rotate: angle, role: "text" });
        taken.push({
          x0: Math.min(g0[0], g1[0]) - (named ? 0.65 : head * 0.4),
          x1: Math.max(g0[0], g1[0]) + head * 0.4,
          y0: Math.min(g0[1], g1[1]),
          y1: Math.max(g0[1], g1[1]),
        });
      }

      if (piece.fold) {
        const f0 = T(piece.fold[0]), f1 = T(piece.fold[1]);
        prims.push({ kind: "path", pts: [f0, f1], role: "fold" });
        // "Place on fold" bracket: arrows pointing at the fold line.
        const inset = print ? Math.min(2.5, 0.35 * (b.maxX - b.minX)) : 4, span = Math.abs(f1[1] - f0[1]);
        const ya = Math.min(f0[1], f1[1]) + span * 0.3, yb = Math.min(f0[1], f1[1]) + span * 0.7;
        const xf = f0[0], xb = xf + inset;
        prims.push(
          { kind: "path", pts: [[xf + head * 0.6, ya], [xb, ya], [xb, yb], [xf + head * 0.6, yb]], role: "grain" },
          arrowHead([xf + 0.05, ya], [xb, ya], head),
          arrowHead([xf + 0.05, yb], [xb, yb], head),
        );
        if (print) {
          // The fold named in full, or in a word, as its length allows.
          const title = [foldTitle(piece.name), tr(W).fold].find((t) => textWidth(t, 0.4) <= span - 0.4);
          if (title) prims.push({ kind: "text", at: [xb + 0.55, (ya + yb) / 2], text: title, size: 0.4, anchor: "middle", rotate: -90, role: "text" });
          const half = title ? Math.max(textWidth(title, 0.4), yb - ya) / 2 : (yb - ya) / 2;
          taken.push({ x0: xf, x1: xb + (title ? 0.7 : 0.1), y0: (ya + yb) / 2 - half, y1: (ya + yb) / 2 + half });
        }
      }

      if (print) {
        const seam = piece.seamLine.map(T);
        const inside: Box = {
          x0: Math.min(...seam.map((p) => p[0])), x1: Math.max(...seam.map((p) => p[0])),
          y0: Math.min(...seam.map((p) => p[1])), y1: Math.max(...seam.map((p) => p[1])),
        };
        // Numbered: the assembly steps name the pieces by their number.
        const name = `${piece.number} · ${piece.name.toUpperCase()}`;
        // The name at its size, or as large as the piece's width lets it be; the notes follow it.
        const nameSize = Math.max(0.3, Math.min(1.2 * text, (0.85 * (inside.x1 - inside.x0)) / textWidth(name, 1, true)));
        const k = nameSize / 1.2;
        const noteSize = Math.max(0.22, 0.45 * k);
        const first = Math.max(1.0 * k, noteSize * 1.7), step = Math.max(0.7 * k, noteSize * 1.5);
        const width = Math.max(textWidth(name, nameSize, true), ...piece.notes.map((n) => textWidth(n, noteSize)));
        const down = piece.notes.length ? first + (piece.notes.length - 1) * step + noteSize * 0.3 : nameSize * 0.2;
        const [lx, ly] = placeLabel(T(piece.label), width, nameSize * 0.8, down, inside, taken);
        prims.push({ kind: "text", at: [lx, ly], text: name, size: nameSize, anchor: "middle", bold: true, role: "text", piece: piece.number });
        piece.notes.forEach((note, i) => prims.push({ kind: "text", at: [lx, ly + first + i * step], text: note, size: noteSize, anchor: "middle", role: "text" }));
      }
      return prims;
    },
  };
}

/** What the test square says it measures: "10 cm", "4 po". */
export const testSquareLabel = (units: Units) => noteLength(TEST_SQUARE[units], units, 0);

/** Square to check the print scale (10 cm, or 4 in: TEST_SQUARE), with the pattern's title. */
export function testSquareBlock(title: string, lines: string[], units: Units = "cm"): Block {
  const s = TEST_SQUARE[units];
  return {
    w: s + 0.1,
    h: s + 1.4 + lines.length * 0.6,
    draw: (x, y) => [
      { kind: "path", pts: [[x, y], [x + s, y], [x + s, y + s], [x, y + s]], closed: true, role: "mark" },
      { kind: "text", at: [x + s / 2, y + s / 2 - 0.3], text: testSquareLabel(units), size: 0.8, anchor: "middle", bold: true, role: "text" },
      { kind: "text", at: [x + s / 2, y + s / 2 + 0.6], text: tr(W).square, size: 0.45, anchor: "middle", role: "text" },
      { kind: "text", at: [x, y + s + 0.9], text: title, size: 0.5, anchor: "start", bold: true, role: "text" },
      ...lines.map((t, i): Prim => ({ kind: "text", at: [x, y + s + 1.6 + i * 0.6], text: t, size: 0.38, anchor: "start", role: "text" })),
    ],
  };
}

/** Greedy word wrap to a width (cm) at a font size (cm), by the width estimate above. */
function wrapText(s: string, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of s.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * A column of text: a title and paragraphs wrapped to `width` (cm) — the assembly steps of the
 * single-sheet export. A paragraph that starts with its number ("3. ") is indented under it.
 */
export function textBlock(title: string, paragraphs: string[], width = 18): Block {
  const size = 0.38, step = 0.55, gap = 0.2;
  const rows: { text: string; x: number; y: number; bold?: boolean }[] = [{ text: title, x: 0, y: 0.5, bold: true }];
  let y = 0.5 + 0.8;
  for (const para of paragraphs) {
    const lead = para.match(/^\d+\. /)?.[0] ?? "";
    const indent = lead ? textWidth("00. ", size) : 0;
    const lines = wrapText(para.slice(lead.length), size, width - indent);
    lines.forEach((line, i) => {
      if (i === 0 && lead) rows.push({ text: lead.trim(), x: 0, y, bold: true });
      rows.push({ text: line, x: indent, y });
      y += step;
    });
    y += gap;
  }
  return {
    w: width,
    h: y,
    upright: true,
    draw: (x0, y0) =>
      rows.map((r): Prim => ({ kind: "text", at: [x0 + r.x, y0 + r.y], text: r.text, size: r.bold && r.y === 0.5 ? 0.5 : size, anchor: "start", bold: r.bold, role: "text" })),
  };
}

/** The block turned a quarter turn clockwise (on screen). */
export function rotateBlock(b: Block): Block {
  return {
    w: b.h,
    h: b.w,
    draw: (x, y) =>
      b.draw(0, 0).map((p): Prim => {
        const R = ([px, py]: P2): P2 => [x + b.h - py, y + px];
        return p.kind === "path" ? { ...p, pts: p.pts.map(R) } : { ...p, at: R(p.at), rotate: (p.rotate ?? 0) + 90 };
      }),
  };
}

/** Blocks side by side, tops aligned; `slots` gives each block's x range. */
export function layoutRow(blocks: Block[], gap: number): Sheet & { slots: { x: number; w: number }[] } {
  let x = 0;
  const prims: Prim[] = [];
  const slots: { x: number; w: number }[] = [];
  for (const b of blocks) {
    prims.push(...b.draw(x, 0));
    slots.push({ x, w: b.w });
    x += b.w + gap;
  }
  return { width: Math.max(0, x - gap), height: Math.max(...blocks.map((b) => b.h)), prims, slots };
}

/**
 * Shelf packing (tallest first) inside `width`, with a `margin` all around.
 * Returns null when a block is wider than the sheet.
 * With `page`, the size of the pages the sheet is cut into, a block that fits on one page is
 * never laid across two: it is moved past the page edge that would cut it, so that only the
 * pieces larger than a page are left to be taped together.
 */
export function layoutShelves(blocks: Block[], width: number, gap: number, margin: number, page?: { w: number; h: number }): Sheet | null {
  const inner = width - 2 * margin;
  if (blocks.some((b) => b.w > inner)) return null;
  const order = blocks.slice().sort((a, b) => b.h - a.h);
  const prims: Prim[] = [];
  // Where a block of that size starts, along one direction, to lie within a single page.
  const whole = (at: number, size: number, span: number | undefined) => {
    if (!span || size > span - 2 * margin) return at;
    const start = Math.floor(at / span + 1e-9) * span;
    return at + size > start + span - margin ? start + span + margin : Math.max(at, start + margin);
  };
  let x = margin, y = margin, shelf = 0, used = 0, first = true;
  for (const b of order) {
    let bx = whole(x, b.w, page?.w);
    if (!first && bx + b.w > margin + inner) {
      y += shelf + gap;
      bx = margin;
      shelf = 0;
      first = true;
    }
    const by = whole(y, b.h, page?.h);
    // The shelf starts where its first block does (the tallest); the others may still start lower.
    if (first) y = by;
    prims.push(...b.draw(bx, by));
    used = Math.max(used, bx + b.w);
    x = bx + b.w + gap;
    shelf = Math.max(shelf, by - y + b.h);
    first = false;
  }
  return { width: used + margin, height: y + shelf + margin, prims };
}
