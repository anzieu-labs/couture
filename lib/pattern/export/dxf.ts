import { messages, tr } from "../../i18n";

const W = messages({ fr: "Ordre de montage :", en: "Sewing order:", es: "Orden de montaje:", de: "Nähreihenfolge:" });
import type { P2 } from "../curves";
import { pieceBounds, type CutPiece } from "../markings";

/**
 * Pattern DXF (R12 ASCII), millimetres, one BLOCK per piece inserted side by side, with the
 * numbered layers pattern software expects (AAMA DXF and ASTM D6673 share them):
 *   1  boundary (cut line) + piece texts      2  turn points (corners)
 *   3  curve points                           4  notches
 *   6  mirror line (ASTM, a half on the fold) 7  grain line
 *   8  internal lines (not cut): buttonholes, a zip's tape, where a belt is sewn, a seam's opening
 *   13 drill holes: buttons, snaps, clasps     14 sew line (stitching line)
 *   15 annotation text: what the internal lines and drill holes are
 * The two standards differ in:
 *  - notches: AAMA draws a notch as a LINE cut into the allowance; ASTM as a POINT on the cut
 *    line, its direction into the piece in group 50 (degrees);
 *  - halves: AAMA pieces are always whole (CLO, Gerber, Optitex… mirror nothing); ASTM may give
 *    a symmetric piece as its half, the fold drawn on the mirror line (layer 6), when the
 *    pattern is cut on the fold;
 *  - quality validation curves (ASTM): each polyline of layers 1, 8 and 14 repeated on 84, 85
 *    and 87, which a reader compares with its own interpolation of the turn and curve points.
 * Written as R12 (AC1009), which every reader opens; ASTM D6673 names R13, whose entities these are.
 */

export type DxfStandard = "aama" | "astm";

const MM = 10;
/** Group codes 60–99 and 170–179 (the ones used here) hold integers, the others reals or strings. */
const isInt = (code: number) => (code >= 60 && code <= 99) || (code >= 170 && code <= 179);
const g = (code: number, value: string | number) =>
  `${code}\n${typeof value === "string" ? value : isInt(code) ? Math.round(value) : num(value)}`;
const num = (v: number) => (Math.abs(v) < 1e-6 ? "0.0" : v.toFixed(3));

function point(layer: string, [x, y]: P2, angle?: number): string[] {
  return [g(0, "POINT"), g(8, layer), g(10, x * MM), g(20, y * MM), g(30, 0), ...(angle === undefined ? [] : [g(50, angle)])];
}

function line(layer: string, [x1, y1]: P2, [x2, y2]: P2): string[] {
  return [g(0, "LINE"), g(8, layer), g(10, x1 * MM), g(20, y1 * MM), g(30, 0), g(11, x2 * MM), g(21, y2 * MM), g(31, 0)];
}

/** A polyline; a closed outline is written open, repeating its first vertex (the AAMA habit). */
function polyline(layer: string, pts: P2[], closed = true): string[] {
  const out = [g(0, "POLYLINE"), g(8, layer), g(66, 1), g(10, 0), g(20, 0), g(30, 0), g(70, 0)];
  for (const [x, y] of closed ? [...pts, pts[0]] : pts) out.push(g(0, "VERTEX"), g(8, layer), g(10, x * MM), g(20, y * MM), g(30, 0));
  out.push(g(0, "SEQEND"), g(8, layer));
  return out;
}

function text(layer: string, [x, y]: P2, height: number, s: string, angle = 0): string[] {
  return [g(0, "TEXT"), g(8, layer), g(10, x * MM), g(20, y * MM), g(30, 0), g(40, height * MM), g(1, ascii(s)), ...(angle ? [g(50, angle)] : [])];
}

/** R12 text is code-page bound: keep it ASCII (accents stripped). */
const ascii = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/×/g, "x").replace(/[^\x20-\x7e]/g, "-");

const blockName = (p: CutPiece) => ascii(p.name).toUpperCase().replace(/[^A-Z0-9_-]/g, "_");

export function piecesToDxf(
  pieces: CutPiece[],
  info: { style: string; sizeNote: string; hasAllowance: boolean; assembly?: string[] },
  standard: DxfStandard = "aama",
): string {
  const astm = standard === "astm";
  const layers = ["1", "2", "3", "4", "6", "7", "8", "13", "14", "15", ...(astm ? ["84", "85", "87"] : [])];
  const out: string[] = [];
  out.push(g(0, "SECTION"), g(2, "HEADER"), g(9, "$ACADVER"), g(1, "AC1009"), g(9, "$INSUNITS"), g(70, 4), g(9, "$MEASUREMENT"), g(70, 1), g(0, "ENDSEC"));
  out.push(g(0, "SECTION"), g(2, "TABLES"));
  out.push(g(0, "TABLE"), g(2, "LTYPE"), g(70, 1), g(0, "LTYPE"), g(2, "CONTINUOUS"), g(70, 0), g(3, "Solid line"), g(72, 65), g(73, 0), g(40, 0), g(0, "ENDTAB"));
  out.push(g(0, "TABLE"), g(2, "LAYER"), g(70, layers.length + 1));
  for (const l of ["0", ...layers]) out.push(g(0, "LAYER"), g(2, l), g(70, 0), g(62, 7), g(6, "CONTINUOUS"));
  out.push(g(0, "ENDTAB"), g(0, "ENDSEC"));

  out.push(g(0, "SECTION"), g(2, "BLOCKS"));
  for (const p of pieces) {
    const name = blockName(p);
    out.push(g(0, "BLOCK"), g(8, "0"), g(2, name), g(70, 0), g(10, 0), g(20, 0), g(30, 0), g(3, name));
    out.push(...polyline("1", p.cutLine));
    if (astm) out.push(...polyline("84", p.cutLine));
    const turns = new Set(p.turns);
    p.cutLine.forEach((q, i) => out.push(...point(turns.has(i) ? "2" : "3", q)));
    for (const [a, b] of p.notches) {
      // ASTM: the point on the cut line, turned towards the inside of the piece.
      if (astm) out.push(...point("4", a, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI));
      else out.push(...line("4", a, b));
    }
    if (p.fold) out.push(...line("6", p.fold[0], p.fold[1]));
    out.push(...line("7", p.grain[0], p.grain[1]));
    for (const [a, b] of p.marks?.lines ?? []) out.push(...line("8", a, b));
    for (const { at } of p.marks?.dots ?? []) out.push(...point("13", at));
    // Darts' legs, pleats' lines (fold and placement alike), gathers; the arrows are left to the printed pattern.
    for (const l of [...(p.inner?.lines ?? []), ...(p.inner?.dashed ?? [])]) for (let i = 1; i < l.length; i++) out.push(...line("8", l[i - 1], l[i]));
    for (const h of p.inner?.holes ?? []) out.push(...point("13", h));
    if (info.hasAllowance) {
      out.push(...polyline("14", p.seamLine));
      if (astm) out.push(...polyline("87", p.seamLine));
    }
    for (const m of p.annotations) {
      for (const l of m.lines) {
        out.push(...polyline("8", l, false));
        if (astm) out.push(...polyline("85", l, false));
        l.forEach((q, i) => out.push(...point(i === 0 || i === l.length - 1 ? "2" : "3", q)));
      }
      for (const q of m.points) out.push(...point("13", q));
      out.push(...text("15", m.kind === "clasp" ? [m.at[0] + 0.6, m.at[1]] : m.at, 0.5, m.label, m.angle));
    }
    const [lx, ly] = p.label;
    out.push(
      ...text("1", [lx, ly], 1, `Piece Name: ${ascii(p.name)}`),
      ...text("1", [lx, ly + 1.4], 0.8, `Piece Number: ${p.number}`),
      ...text("1", [lx, ly - 1.4], 0.6, `Quantity: ${p.quantity}`),
      ...text("1", [lx, ly - 2.2], 0.6, `Size: ${info.sizeNote}`),
      ...text("1", [lx, ly - 3], 0.6, `Category: ${info.style}`),
      ...p.notes.slice(1).map((note, i) => text("15", [lx, ly - 3.8 - 0.8 * i], 0.5, note)).flat(),
    );
    out.push(g(0, "ENDBLK"), g(8, "0"));
  }
  out.push(g(0, "ENDSEC"));

  out.push(g(0, "SECTION"), g(2, "ENTITIES"));
  let x = 0, top = 0;
  for (const p of pieces) {
    const b = pieceBounds(p);
    top = Math.max(top, b.maxY);
    out.push(g(0, "INSERT"), g(8, "1"), g(2, blockName(p)), g(10, (x - b.minX) * MM), g(20, 0), g(30, 0));
    x += b.maxX - b.minX + 5;
  }
  const date = new Date().toISOString().slice(0, 10);
  [`Style Name: ${info.style}`, `Creation Date: ${date}`, "Author: Couture", `Sample Size: ${info.sizeNote}`, "Grading Rule Table: none", "Units: METRIC", ...(astm ? ["Standard: ASTM D6673"] : [])].forEach((s, i) =>
    out.push(...text("1", [0, top + 4 + (6 - i) * 1.2], 0.8, s)),
  );
  // The order the pieces are sewn in, above the header (by number: "Piece Number" on each piece).
  const steps = info.assembly ?? [];
  [...(steps.length ? [tr(W)] : []), ...steps].forEach((s, i, all) =>
    out.push(...text("1", [0, top + 4 + 7 * 1.2 + 1 + (all.length - 1 - i) * 1], 0.6, s)),
  );
  out.push(g(0, "ENDSEC"), g(0, "EOF"));
  return out.join("\n") + "\n";
}
