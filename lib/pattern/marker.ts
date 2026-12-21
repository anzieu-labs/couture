import type { P2 } from "./curves";
import { cutPieces, type Allowances, type CutPiece } from "./markings";
import type { Pattern } from "./types";

/**
 * Cutting layout ("plan de coupe"): the cut pieces laid on a fabric of a given width, which
 * tells the length to buy. Pieces keep their grain line along the selvage; the fabric is
 * either laid flat (whole pieces, as many as are cut) or folded in two lengthwise (selvage on
 * selvage: half pieces on the fold, pairs cut through both layers).
 *
 * Placement: each piece is its outline's profile along the fabric — per 1 cm column across
 * the width, the span it covers — dropped where it ends lowest on the profile of the pieces
 * already laid (so slanted and curved edges nest), over several orders of the pieces.
 * Layout coordinates: cm, x across the width (0: the fold, or the edge of a selvage), y along the length.
 */

/** Fabric widths offered (cm). */
export const FABRIC_WIDTH = { min: 135, max: 155, default: 140 };

/** Selvage left out on each edge of the fabric, and space kept between two pieces (cm). */
const SELVAGE = 1;
const GAP = 1;
/** Column width of the profiles (cm). */
const RES = 1;
/** What is bought: the layout plus a spare (shrinkage at the first wash, cut ends straightened), rounded up to the step shops cut by (cm). */
export const PURCHASE = { spare: 0.05, step: 10 };

export interface MarkerOptions {
  /** Fabric width, selvages included (cm). */
  width: number;
  /** Symmetric pieces cut on the fold (the fabric is then folded in two lengthwise). */
  fold: boolean;
  /** Every piece laid the same way up (knits, pile, one-way prints): no piece turned head to tail. */
  oneWay: boolean;
}

export interface PlacedPiece {
  /** The piece's id on the pattern (markings.ts CutPiece). */
  id: string;
  name: string;
  /** Cutting line, closed loop, layout coordinates. */
  outline: P2[];
  /** Where its name goes. */
  label: P2;
  /** Its middle, on a fabric laid flat: where the fabric is folded to cut it from a half pattern piece. */
  fold: [P2, P2] | null;
  /** Laid across the grain (a quarter turn): it would not fit the width otherwise. */
  turned: boolean;
}

export interface Marker {
  /** "folded": fabric folded in two lengthwise, every piece cut through both layers. */
  layout: "folded" | "flat";
  /** Width of the fabric as laid (cm): its own, or half of it when folded (the fold is x = 0). */
  width: number;
  /** Length of fabric the layout takes (cm); 0 when nothing could be laid. */
  length: number;
  placed: PlacedPiece[];
  /** Pieces laid across the grain, and pieces too large for the fabric whichever way (names). */
  turned: string[];
  missing: string[];
  /** Length the fabric simply folded in two would take, when the layout given is a shorter one. */
  foldedLength: number | null;
}

type Transform = (p: P2) => P2;
const IDENTITY: Transform = (p) => p;
const HALF_TURN: Transform = ([x, y]) => [-x, -y];
const QUARTER_TURN: Transform = ([x, y]) => [-y, x];
const MIRROR_X: Transform = ([x, y]) => [-x, y];
const MIRROR_Y: Transform = ([x, y]) => [x, -y];
const then = (a: Transform, b: Transform): Transform => (p) => b(a(p));

/** A piece in one orientation: outline from (0, 0), and its profile per column. */
interface Shape {
  outline: P2[];
  label: P2;
  fold: [P2, P2] | null;
  cols: number;
  /** Lowest and highest y covered in each column (one column of space added on the right). */
  lo: Float64Array;
  hi: Float64Array;
  height: number;
  turned: boolean;
}

/** What is laid once: a piece (or one of its copies) in the orientations allowed. */
interface Item {
  id: string;
  name: string;
  /** Against the fold of the fabric (x = 0). */
  onFold: boolean;
  shapes: Shape[];
  /** Order key: larger pieces first. */
  size: number;
}

function shapeOf(piece: CutPiece, t: Transform, turned: boolean, middle: [P2, P2] | null): Shape {
  const pts = piece.cutLine.map(t);
  // A piece on the fold keeps its fold line on x = 0.
  const x0 = piece.onFold ? 0 : Math.min(...pts.map((p) => p[0]));
  const y0 = Math.min(...pts.map((p) => p[1]));
  const outline = pts.map(([x, y]): P2 => [Math.max(0, x - x0), y - y0]);
  const at = (p: P2): P2 => [t(p)[0] - x0, t(p)[1] - y0];
  const width = Math.max(...outline.map((p) => p[0]));
  const own = Math.max(1, Math.ceil(width / RES - 1e-6));
  const lo = new Float64Array(own + 1).fill(Infinity), hi = new Float64Array(own + 1).fill(-Infinity);
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    const xa = Math.min(a[0], b[0]), xb = Math.max(a[0], b[0]);
    const yAt = (x: number) => (xb - xa < 1e-9 ? a[1] : a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]));
    for (let c = Math.min(own - 1, Math.floor(xa / RES)); c <= Math.min(own - 1, Math.floor(xb / RES)); c++) {
      for (const y of xb - xa < 1e-9 ? [a[1], b[1]] : [yAt(Math.max(xa, c * RES)), yAt(Math.min(xb, (c + 1) * RES))]) {
        if (y < lo[c]) lo[c] = y;
        if (y > hi[c]) hi[c] = y;
      }
    }
  });
  // Space on the right: each column also covers what the one on its left does.
  for (let c = own; c > 0; c--) {
    lo[c] = Math.min(lo[c], lo[c - 1]);
    hi[c] = Math.max(hi[c], hi[c - 1]);
  }
  return { outline, label: at(piece.label), fold: middle && [at(middle[0]), at(middle[1])], cols: own + 1, lo, hi, height: Math.max(...outline.map((p) => p[1])), turned };
}

/** Turn that brings the piece's grain line along the fabric's length (y). */
function alongGrain(piece: CutPiece): Transform {
  const dx = piece.grain[1][0] - piece.grain[0][0], dy = piece.grain[1][1] - piece.grain[0][1];
  if (Math.abs(dx) < 1e-6 * Math.hypot(dx, dy) || piece.onFold) return IDENTITY;
  const a = Math.PI / 2 - Math.atan2(dy, dx), c = Math.cos(a), s = Math.sin(a);
  return ([x, y]) => [x * c - y * s, x * s + y * c];
}

/**
 * The items to lay and the pieces that fit neither way. `layers`: how many are cut at each
 * placement (2 on a folded fabric); `middles`: the fold line of the pieces cut from a half
 * pattern piece, by id. Null when a piece on the fold is wider than the fabric.
 */
function itemsOf(pieces: CutPiece[], cols: number, layers: 1 | 2, oneWay: boolean, middles: Map<string, [P2, P2]>): { items: Item[]; missing: string[] } | null {
  const items: Item[] = [], missing: string[] = [];
  for (const piece of pieces) {
    const grain = alongGrain(piece);
    const count = piece.onFold ? 1 : Math.ceil(piece.quantity / layers);
    for (let k = 0; k < count; k++) {
      // On a flat fabric the second of a pair is the first turned over.
      const base = k % 2 ? then(grain, MIRROR_X) : grain;
      const flipped = piece.onFold ? MIRROR_Y : HALF_TURN;
      const fitting = (ts: Transform[], turned: boolean) => ts.map((t) => shapeOf(piece, then(base, t), turned, middles.get(piece.id) ?? null)).filter((s) => s.cols <= cols);
      let shapes = fitting(oneWay ? [IDENTITY] : [IDENTITY, flipped], false);
      if (!shapes.length && piece.onFold) return null;
      if (!shapes.length) shapes = fitting(oneWay ? [QUARTER_TURN] : [QUARTER_TURN, then(QUARTER_TURN, HALF_TURN)], true);
      if (!shapes.length) {
        if (k === 0) missing.push(piece.name);
        continue;
      }
      items.push({ id: piece.id, name: piece.name, onFold: piece.onFold, shapes, size: shapes[0].height * shapes[0].cols });
    }
  }
  return { items, missing };
}

interface Laid {
  item: Item;
  shape: Shape;
  x: number;
  y: number;
}

/** Lays the items in the order given; `best`: stop as soon as the layout gets longer than this. */
function lay(order: Item[], cols: number, best: number): { length: number; laid: Laid[] } | null {
  const sky = new Float64Array(cols);
  const laid: Laid[] = [];
  let length = 0;
  for (const item of order) {
    let at: Laid | null = null, top = Infinity;
    for (const shape of item.shapes) {
      for (let x = 0; x <= (item.onFold ? 0 : cols - shape.cols); x++) {
        let y = 0;
        for (let c = 0; c < shape.cols; c++) y = Math.max(y, sky[x + c] - shape.lo[c]);
        if (y + shape.height < top - 1e-9) {
          top = y + shape.height;
          at = { item, shape, x, y };
        }
      }
    }
    if (!at) return null;
    for (let c = 0; c < at.shape.cols; c++) sky[at.x + c] = Math.max(sky[at.x + c], at.y + at.shape.hi[c] + GAP);
    laid.push(at);
    length = Math.max(length, top);
    if (length >= best) return null;
  }
  return { length, laid };
}

/** Orders tried: every one for a few pieces, else the usual ones and seeded shuffles. */
function orders(items: Item[]): Item[][] {
  if (items.length <= 5) {
    const out: Item[][] = [];
    const permute = (rest: Item[], head: Item[]) => {
      if (!rest.length) out.push(head);
      // Copies of a piece are interchangeable: only the first of each kind leads.
      rest.forEach((it, i) => {
        if (rest.findIndex((o) => o.name === it.name) === i) permute([...rest.slice(0, i), ...rest.slice(i + 1)], [...head, it]);
      });
    };
    permute(items, []);
    return out;
  }
  const by = (key: (i: Item) => number) => items.slice().sort((a, b) => key(b) - key(a));
  const out = [by((i) => i.size), by((i) => i.shapes[0].height), by((i) => i.shapes[0].cols)];
  let seed = 12345;
  const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  for (let n = 0; n < 60; n++) {
    const o = out[0].slice();
    for (let i = o.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [o[i], o[j]] = [o[j], o[i]];
    }
    out.push(o);
  }
  return out;
}

function plan(pieces: CutPiece[], layout: Marker["layout"], o: MarkerOptions, middles = new Map<string, [P2, P2]>()): Marker | null {
  const folded = layout === "folded";
  // Where the pieces go: from the fold, or from inside the first selvage, to inside the other one.
  const from = folded ? 0 : SELVAGE, width = folded ? o.width / 2 : o.width;
  // The space kept on the right of a piece may lie on the selvage.
  const cols = Math.floor((width - from - SELVAGE) / RES + 1e-6) + 1;
  const built = itemsOf(pieces, cols, folded ? 2 : 1, o.oneWay, middles);
  if (!built) return null;
  // Pieces on the fold first or last: nothing else may take their place along it.
  const fixed = built.items.filter((i) => i.onFold), free = built.items.filter((i) => !i.onFold);
  let best = null as ReturnType<typeof lay>;
  for (const a of orders(fixed))
    for (const b of orders(free))
      for (const order of fixed.length && free.length ? [[...a, ...b], [...b, ...a]] : [[...a, ...b]]) best = lay(order, cols, best?.length ?? Infinity) ?? best;
  const placed = (best?.laid ?? []).map(({ item, shape, x, y }): PlacedPiece => {
    const at = ([px, py]: P2): P2 => [px + from + x * RES, py + y];
    return { id: item.id, name: item.name, outline: shape.outline.map(at), label: at(shape.label), fold: shape.fold && [at(shape.fold[0]), at(shape.fold[1])], turned: shape.turned };
  });
  return {
    layout,
    width,
    length: best?.length ?? 0,
    placed,
    turned: [...new Set(placed.filter((p) => p.turned).map((p) => p.name))],
    missing: built.missing,
    foldedLength: null,
  };
}

/**
 * The cutting layout of a pattern on a fabric: laid flat, whole pieces. With `fold` (half
 * pattern pieces), a piece is cut by folding the fabric on its middle, where the layout puts
 * it; or the fabric is simply folded in two, selvage on selvage, when that takes no more of it.
 */
export function planMarker(pattern: Pattern, allowances: Allowances, o: MarkerOptions): Marker {
  // Rib bands and bias strips are not laid out on this fabric (markings.ts CutPiece.apart).
  const cut = (fold: boolean) => cutPieces(pattern, allowances, { fold }).filter((p) => !p.apart);
  const halves = o.fold ? cut(true).filter((p) => p.onFold) : [];
  const middles = new Map(halves.flatMap((p) => (p.fold ? [[p.id, p.fold] as [string, [P2, P2]]] : [])));
  const flat = plan(cut(false), "flat", o, middles)!;
  if (!halves.length) return flat;
  const folded = plan(cut(true), "folded", o);
  if (!folded || folded.missing.length) return flat;
  if (!flat.missing.length && purchaseLength(flat.length) < purchaseLength(folded.length)) return { ...flat, foldedLength: folded.length };
  return folded;
}

/** Length to buy for a layout (cm): spare added, rounded up to what shops cut. */
export const purchaseLength = (length: number) => Math.ceil((length * (1 + PURCHASE.spare)) / PURCHASE.step - 1e-6) * PURCHASE.step;
