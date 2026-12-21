import { currentLanguage, localized, LOCALE, messages, tr } from "../../i18n";

/** What the PDF says, in the language of the page. */
const W = messages({
  fr: {
    print: (n: number) => `1. Imprimer les ${n} pages à 100 % (« taille réelle », sans ajustement à la page), en portrait.`,
    plot: (roll: string, cover: string) => `1. Envoyer au traceur à 100 % (« taille réelle »), sur un rouleau de ${roll} de large. Les pages d'instructions sont au format ${cover}.`,
    grey: " Les cases grisées du plan sont vides : elles ne sont pas imprimées.",
    check: (side: string) => `2. Vérifier le carré test ci-dessous : il doit mesurer exactement ${side} de côté.`,
    trim: "3. Couper chaque page le long du cadre, sur ses bords droit et bas.",
    join: (a: string, b: string) => `4. Poser chaque page coupée sur la suivante, bord coupé sur le cadre (les triangles forment des losanges) : ${a} sur ${b}… rangée par rangée, puis les rangées entre elles.`,
    lines: "Trait plein : coupe. Tirets : couture. Crans : à faire coïncider d'une pièce à l'autre (doubles côté dos).",
    numbered: (pages: number[]) => `Chaque pièce porte un numéro, repris sur le plan ci-dessous et dans l'ordre de montage (page${pages.length > 1 ? "s" : ""} ${pages.join(", ")}).`,
    square: "carré test",
    scale: "Échelle 1:1",
    pages: (n: number, paper: string, plan: string) => `${n} page${n > 1 ? "s" : ""} ${paper} (plan de ${plan})`,
    board: (size: string) => `Planche ${size}`,
    tile: (row: string, col: string) => `rangée ${row} · colonne ${col}`,
    next: (tile: string) => `suite : ${tile}`,
    order: (more: boolean) => `Ordre de montage${more ? " (suite)" : ""}`,
  },
  en: {
    print: (n: number) => `1. Print the ${n} pages at 100 % (“actual size”, no fit to page), in portrait.`,
    plot: (roll: string, cover: string) => `1. Send to the plotter at 100 % (“actual size”), on a roll ${roll} wide. The instruction pages are ${cover}.`,
    grey: " The greyed squares of the map are empty: they are not printed.",
    check: (side: string) => `2. Check the test square below: it must measure exactly ${side} a side.`,
    trim: "3. Cut each page along the frame, on its right and bottom edges.",
    join: (a: string, b: string) => `4. Lay each cut page on the next one, cut edge on the frame (the triangles make diamonds): ${a} on ${b}… row by row, then the rows together.`,
    lines: "Solid line: cut. Dashes: stitching. Notches: to match from one piece to the other (double on the back).",
    numbered: (pages: number[]) => `Each piece carries a number, shown on the map below and in the sewing order (page${pages.length > 1 ? "s" : ""} ${pages.join(", ")}).`,
    square: "test square",
    scale: "Scale 1:1",
    pages: (n: number, paper: string, plan: string) => `${n} ${paper} page${n > 1 ? "s" : ""} (${plan} map)`,
    board: (size: string) => `Sheet ${size}`,
    tile: (row: string, col: string) => `row ${row} · column ${col}`,
    next: (tile: string) => `next: ${tile}`,
    order: (more: boolean) => `Sewing order${more ? " (continued)" : ""}`,
  },
  es: {
    print: (n: number) => `1. Imprimir las ${n} páginas al 100 % («tamaño real», sin ajustar a la página), en vertical.`,
    plot: (roll: string, cover: string) => `1. Enviar al plóter al 100 % («tamaño real»), en un rollo de ${roll} de ancho. Las páginas de instrucciones son ${cover}.`,
    grey: " Las casillas grises del plano están vacías: no se imprimen.",
    check: (side: string) => `2. Comprobar el cuadrado de prueba de abajo: debe medir exactamente ${side} de lado.`,
    trim: "3. Cortar cada página a lo largo del marco, por sus bordes derecho e inferior.",
    join: (a: string, b: string) => `4. Colocar cada página cortada sobre la siguiente, borde cortado sobre el marco (los triángulos forman rombos): ${a} sobre ${b}… fila por fila, y luego las filas entre sí.`,
    lines: "Línea continua: corte. Trazos: costura. Piquetes: hacerlos coincidir de una pieza a otra (dobles en la espalda).",
    numbered: (pages: number[]) => `Cada pieza lleva un número, que aparece en el plano de abajo y en el orden de montaje (página${pages.length > 1 ? "s" : ""} ${pages.join(", ")}).`,
    square: "cuadrado de prueba",
    scale: "Escala 1:1",
    pages: (n: number, paper: string, plan: string) => `${n} página${n > 1 ? "s" : ""} ${paper} (plano de ${plan})`,
    board: (size: string) => `Lámina ${size}`,
    tile: (row: string, col: string) => `fila ${row} · columna ${col}`,
    next: (tile: string) => `sigue: ${tile}`,
    order: (more: boolean) => `Orden de montaje${more ? " (continuación)" : ""}`,
  },
  de: {
    print: (n: number) => `1. Drucken Sie die ${n} Seiten mit 100 % („tatsächliche Größe“, nicht an Seite anpassen), im Hochformat.`,
    plot: (roll: string, cover: string) => `1. Mit 100 % („tatsächliche Größe“) an den Plotter senden, auf einer Rolle von ${roll} Breite. Die Anleitungsseiten sind ${cover}.`,
    grey: " Die grauen Felder der Übersicht sind leer: Sie werden nicht gedruckt.",
    check: (side: string) => `2. Prüfen Sie das Testquadrat unten: Es muss genau ${side} Seitenlänge messen.`,
    trim: "3. Schneiden Sie jede Seite am Rahmen entlang, an ihrem rechten und unteren Rand.",
    join: (a: string, b: string) => `4. Legen Sie jede geschnittene Seite auf die nächste, Schnittkante auf den Rahmen (die Dreiecke bilden Rauten): ${a} auf ${b}… Reihe für Reihe, dann die Reihen zusammen.`,
    lines: "Durchgezogene Linie: schneiden. Striche: nähen. Knipsmarken: von Teil zu Teil aufeinanderlegen (doppelt am Rücken).",
    numbered: (pages: number[]) => `Jedes Teil trägt eine Nummer, gezeigt in der Übersicht unten und in der Nähreihenfolge (Seite${pages.length > 1 ? "n" : ""} ${pages.join(", ")}).`,
    square: "Testquadrat",
    scale: "Maßstab 1:1",
    pages: (n: number, paper: string, plan: string) => `${n} ${paper} Seite${n > 1 ? "n" : ""} (${plan} Übersicht)`,
    board: (size: string) => `Blatt ${size}`,
    tile: (row: string, col: string) => `Reihe ${row} · Spalte ${col}`,
    next: (tile: string) => `weiter: ${tile}`,
    order: (more: boolean) => `Nähreihenfolge${more ? " (Fortsetzung)" : ""}`,
  },
});
import type { P2 } from "../curves";
import { testSquareLabel, type Prim, type Role, type Sheet } from "../sheet";
import { lengthNumber, TEST_SQUARE, UNIT_SYMBOL, type Units } from "../../units";

/**
 * Minimal vector PDF writer (no dependency): a 1:1 sheet tiled on pages of the paper chosen,
 * preceded by a cover page (assembly map, instructions, test square of 10 cm or 4 in).
 * Fonts: the standard Helvetica / Helvetica-Bold (not embedded), WinAnsi encoding.
 */

const PT = 72 / 2.54; // points per cm
/**
 * The papers the sheet can be printed on (cm, portrait), with their size as it is known where
 * they are sold: the sheets of a home or office printer, tiled; the large sheets of a print shop
 * or a large-format printer (A2 to A0, US Arch), tiled on fewer pages; and the rolls of a plotter
 * (`roll`: as wide as `w`, as long as the pattern needs — a garment on one page, nothing to tape).
 */
export const PAPERS = {
  a4: { label: "A4", size: "21 × 29,7 cm", w: 21, h: 29.7 },
  a3: { label: "A3", size: "29,7 × 42 cm", w: 29.7, h: 42 },
  letter: { label: "Lettre US", size: "8,5 × 11 po", w: 21.59, h: 27.94 },
  legal: { label: "Legal US", size: "8,5 × 14 po", w: 21.59, h: 35.56 },
  tabloid: { label: "Tabloïd", size: "11 × 17 po", w: 27.94, h: 43.18 },
  a2: { label: "A2", size: "42 × 59,4 cm", w: 42, h: 59.4 },
  a1: { label: "A1", size: "59,4 × 84,1 cm", w: 59.4, h: 84.1 },
  a0: { label: "A0", size: "84,1 × 118,9 cm", w: 84.1, h: 118.9 },
  archD: { label: "Arch D", size: "24 × 36 po", w: 60.96, h: 91.44 },
  archE: { label: "Arch E", size: "36 × 48 po", w: 91.44, h: 121.92 },
  roll61: { label: "Rouleau 61 cm", size: "24 po", w: 61, h: 0, roll: true },
  roll91: { label: "Rouleau 91,4 cm", size: "36 po", w: 91.44, h: 0, roll: true },
  roll107: { label: "Rouleau 106,7 cm", size: "42 po", w: 106.68, h: 0, roll: true },
  roll152: { label: "Rouleau 152,4 cm", size: "60 po", w: 152.4, h: 0, roll: true },
} as const;

export type PaperId = keyof typeof PAPERS;
export const PAPER_IDS = Object.keys(PAPERS) as PaperId[];
export const DEFAULT_PAPER: PaperId = "a4";
export const isPaper = (v: unknown): v is PaperId => typeof v === "string" && Object.hasOwn(PAPERS, v);

/** Margin kept blank round each page (cm): no printer prints to the edge of the paper. */
export const PAGE_MARGIN = 1;

/** A roll of a plotter: as long as the pattern needs. */
export const isRoll = (paper: PaperId) => "roll" in PAPERS[paper];
/**
 * The longest page written on a roll (cm): PDF readers refuse a page over 200 in (508 cm). A
 * pattern longer than that (never a garment) goes on as many pages, end to end.
 */
const ROLL_LENGTH = 500;
/**
 * The paper the cover and the sewing order are printed on: the paper itself, or A3 for a large
 * one — instructions as wide as a roll would not be read, and a plotter prints an A3 page too.
 */
const coverPaper = (paper: PaperId) => (isRoll(paper) || PAPERS[paper].w > PAPERS.a3.w + 1 ? PAPERS.a3 : PAPERS[paper]);

/**
 * Printable frame of a page of this paper (cm): what a tile holds; pages are trimmed along it.
 * A roll's: its width, and the longest page it takes (the page is cut to the pattern's length).
 */
export const tileOf = (paper: PaperId): Tile => ({
  w: PAPERS[paper].w - 2 * PAGE_MARGIN,
  h: (isRoll(paper) ? ROLL_LENGTH : PAPERS[paper].h) - 2 * PAGE_MARGIN,
  ...(isRoll(paper) && { roll: true }),
});
export interface Tile {
  w: number;
  h: number;
  /** A roll: one column, as short as can be (export/index.ts packForTiles), the page cut to the pattern's length. */
  roll?: boolean;
}

// Helvetica advance widths (1/1000 em), ASCII 32..126.
const HELV = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667,
  778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556,
  222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

/** Unicode → WinAnsi byte for the few non-ASCII characters we use (Latin-1 range maps 1:1). */
const WIN_ANSI_EXTRA: Record<string, number> = { "—": 0x97, "–": 0x96, "’": 0x92, "…": 0x85, "€": 0x80, "œ": 0x9c, "Œ": 0x8c };

function winAnsi(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80 || (c >= 0xa0 && c <= 0xff)) out.push(c);
    else out.push(WIN_ANSI_EXTRA[ch] ?? 0x3f);
  }
  return out;
}

/** Width in em: accented letters take their base letter's width. */
function textWidth(s: string, bold: boolean): number {
  let w = 0;
  for (const ch of s.normalize("NFD")) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x300 && c < 0x370) continue; // combining accent
    w += c >= 32 && c <= 126 ? HELV[c - 32] : c === 0xd7 ? 584 : c === 0xb7 ? 278 : c === 0x2014 ? 1000 : 556;
  }
  return (w / 1000) * (bold ? 1.06 : 1);
}

/** Greedy word wrap to a width (cm) at a font size (cm). */
function wrap(s: string, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of s.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, false) * size > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** PDF string literal; non-ASCII bytes as octal escapes so the stream stays ASCII. */
function pdfString(s: string): string {
  let out = "(";
  for (const b of winAnsi(s)) {
    if (b === 0x28 || b === 0x29 || b === 0x5c) out += "\\" + String.fromCharCode(b);
    else if (b < 0x20 || b > 0x7e) out += "\\" + b.toString(8).padStart(3, "0");
    else out += String.fromCharCode(b);
  }
  return out + ")";
}

const n = (v: number) => (Math.abs(v) < 5e-4 ? "0" : v.toFixed(3).replace(/\.?0+$/, ""));

interface Style {
  width: number; // cm
  gray: number;
  dash?: number[]; // cm
}

const STYLES: Partial<Record<Role, Style>> = {
  cut: { width: 0.03, gray: 0 },
  seam: { width: 0.015, gray: 0.35, dash: [0.3, 0.15] },
  notch: { width: 0.03, gray: 0 },
  grain: { width: 0.02, gray: 0.2 },
  fold: { width: 0.025, gray: 0.2, dash: [0.6, 0.15, 0.1, 0.15] },
  mark: { width: 0.02, gray: 0 },
  inner: { width: 0.02, gray: 0 },
  placement: { width: 0.02, gray: 0.2, dash: [0.35, 0.2] },
  marking: { width: 0.04, gray: 0, dash: [0.5, 0.12] },
};

/** Content-stream builder in page cm, y down from the top of the page. */
class Page {
  private ops: string[] = [];

  constructor(
    private readonly hCm: number,
    /** The page's width (cm), written in its MediaBox: pages may differ (a roll's, after an A3 cover). */
    readonly wCm: number,
  ) {}

  get height() {
    return this.hCm;
  }

  private xy(p: P2): string {
    return `${n(p[0] * PT)} ${n((this.hCm - p[1]) * PT)}`;
  }

  raw(op: string) {
    this.ops.push(op);
  }

  path(pts: P2[], closed: boolean, style: Style, fill = false) {
    if (pts.length < 2) return;
    const g = n(style.gray);
    this.ops.push(
      `${n(style.width * PT)} w ${g} G ${g} g [${(style.dash ?? []).map((d) => n(d * PT)).join(" ")}] 0 d`,
      `${this.xy(pts[0])} m ` + pts.slice(1).map((p) => `${this.xy(p)} l`).join(" ") + (fill ? " h f" : closed ? " h S" : " S"),
    );
  }

  text(at: P2, s: string, size: number, opts: { anchor?: "start" | "middle" | "end"; bold?: boolean; rotate?: number; gray?: number } = {}) {
    const w = textWidth(s, !!opts.bold) * size;
    const shift = opts.anchor === "middle" ? -w / 2 : opts.anchor === "end" ? -w : 0;
    const a = (-(opts.rotate ?? 0) * Math.PI) / 180; // clockwise on screen = negative in PDF
    const c = Math.cos(a), si = Math.sin(a);
    const x = at[0] * PT + shift * PT * c, y = (this.hCm - at[1]) * PT + shift * PT * si;
    this.ops.push(
      `BT /${opts.bold ? "F2" : "F1"} ${n(size * PT)} Tf ${n(opts.gray ?? 0)} g ${n(c)} ${n(si)} ${n(-si)} ${n(c)} ${n(x)} ${n(y)} Tm ${pdfString(s)} Tj ET`,
    );
  }

  prims(prims: Prim[], map: (p: P2) => P2, scale = 1, filter?: (p: Prim) => boolean) {
    for (const p of prims) {
      if (filter && !filter(p)) continue;
      if (p.kind === "path") {
        const st = STYLES[p.role];
        if (!st) continue;
        this.path(p.pts.map(map), !!p.closed, scale === 1 ? st : { ...st, width: Math.max(0.008, st.width * Math.sqrt(scale)) }, p.fill);
      } else {
        this.text(map(p.at), p.text, p.size * scale, { anchor: p.anchor, bold: p.bold, rotate: p.rotate });
      }
    }
  }

  clip(x: number, y: number, w: number, h: number) {
    this.ops.push(`${n(x * PT)} ${n((this.hCm - y - h) * PT)} ${n(w * PT)} ${n(h * PT)} re W n`);
  }

  get content(): string {
    return this.ops.join("\n");
  }
}

const colName = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : colName(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));
export const tileName = (col: number, row: number) => `${colName(col)}${row + 1}`;

export interface PdfInfo {
  title: string;
  /** The paper the pages are printed on. */
  paper: PaperId;
  /** Lines printed on the cover under the title (pieces, allowances…). */
  details: string[];
  /** The unit the cover tells its lengths in: the test square and the size of the sheet (cm when left out). */
  units?: Units;
  /** The order the pieces are sewn in, printed after the cover: what every step takes for granted, then the steps ("1. …"). */
  assembly?: { note: string; steps: string[] };
  /** What to buy (lib/pattern/supplies.ts), listed above the sewing order. */
  supplies?: { title: string; lines: string[] };
}

/** Does the segment ab cross the rectangle (Liang–Barsky)? */
function segmentHitsRect(a: P2, b: P2, x0: number, y0: number, x1: number, y1: number): boolean {
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const clip = (p: number, q: number) => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  return clip(-dx, a[0] - x0) && clip(dx, x1 - a[0]) && clip(-dy, a[1] - y0) && clip(dy, y1 - a[1]);
}

/** Tile grid of a sheet; `used[row][col]` is false for a page with nothing on it (not printed). */
export function tileGrid(sheet: Sheet, TILE: Tile): { cols: number; rows: number; used: boolean[][]; pages: number } {
  const cols = Math.max(1, Math.ceil(sheet.width / TILE.w - 1e-6));
  const rows = Math.max(1, Math.ceil(sheet.height / TILE.h - 1e-6));
  const used = Array.from({ length: rows }, () => new Array<boolean>(cols).fill(false));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x0 = c * TILE.w, y0 = r * TILE.h, x1 = x0 + TILE.w, y1 = y0 + TILE.h;
      used[r][c] = sheet.prims.some((p) => {
        if (p.kind === "text") return p.at[0] >= x0 && p.at[0] <= x1 && p.at[1] >= y0 && p.at[1] <= y1;
        const n = p.pts.length;
        for (let i = 0; i < (p.closed ? n : n - 1); i++) if (segmentHitsRect(p.pts[i], p.pts[(i + 1) % n], x0, y0, x1, y1)) return true;
        return false;
      });
    }
  return { cols, rows, used, pages: used.flat().filter(Boolean).length };
}

export function sheetToPdf(sheet: Sheet, info: PdfInfo): Uint8Array {
  const paper = coverPaper(info.paper), roll = isRoll(info.paper);
  let TILE = tileOf(info.paper);
  const units = info.units ?? "cm";
  const sq = TEST_SQUARE[units];
  const { cols, rows, used, pages: tiles } = tileGrid(sheet, TILE);
  // A roll in one page: the page is the pattern's length (on the map as on the plotter).
  if (roll && rows === 1) TILE = { ...TILE, h: Math.max(1, sheet.height) };
  const pages: Page[] = [];
  const m = PAGE_MARGIN + 0.5;
  const assembly = montage(info, paper, m, sheet);

  // ---- Cover: title, instructions, assembly map, test square.
  const cover = new Page(paper.h, paper.w);
  cover.text([m, m + 0.9], info.title, 0.75, { bold: true });
  info.details.forEach((d, i) => cover.text([m, m + 1.7 + i * 0.55], d, 0.38, { gray: 0.25 }));
  let y = m + 1.7 + info.details.length * 0.55 + 0.6;
  const t = tr(W);
  // On a roll, the pattern is printed in one piece (a page a 5 m length, end to end): nothing to cut out or to tape.
  const steps = [
    roll ? t.plot(units === "in" ? `${lengthNumber(PAPERS[info.paper].w, "in", 0)} ${UNIT_SYMBOL.in}` : `${lengthNumber(PAPERS[info.paper].w, "cm")} cm`, paper.label) : t.print(tiles + 1 + assembly.length) + (tiles < cols * rows ? t.grey : ""),
    t.check(testSquareLabel(units)),
    ...(tiles > 1 ? [t.trim, cols > 1 ? t.join(tileName(0, 0), tileName(1, 0)) : t.join(tileName(0, 0), tileName(0, 1))] : []),
    t.lines,
    ...(assembly.length ? [t.numbered(assembly.map((_, i) => i + 2))] : []),
  ];
  for (const s of steps)
    for (const line of wrap(s, 0.36, paper.w - 2 * m)) {
      cover.text([m, y], line, 0.36);
      y += 0.5;
    }
  y += 0.4;

  // Assembly map: the whole sheet scaled into the remaining width, with the tile grid.
  const mapW = paper.w - 2 * m, mapH = paper.h - y - m - sq - 1.5;
  const k = Math.min(mapW / (cols * TILE.w), mapH / (rows * TILE.h));
  const map = (p: P2): P2 => [m + p[0] * k, y + p[1] * k];
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++) {
      const x0 = c * TILE.w, y0 = r * TILE.h;
      const box = [map([x0, y0]), map([x0 + TILE.w, y0]), map([x0 + TILE.w, y0 + TILE.h]), map([x0, y0 + TILE.h])];
      if (!used[r][c]) {
        cover.path(box, true, { width: 0, gray: 0.9 }, true);
        continue;
      }
      cover.path(box, true, { width: 0.01, gray: 0.6 });
      // A page named only when there are several (on a roll, "A1" would read as the paper).
      if (cols * rows > 1) cover.text(map([x0 + TILE.w / 2, y0 + TILE.h / 2 + 1.5]), tileName(c, r), Math.min(0.6, TILE.h * k * 0.25), { anchor: "middle", gray: 0.55 });
    }
  cover.prims(sheet.prims, map, k, (p) => p.kind === "path" && (p.role === "cut" || p.role === "fold"));
  numbers(cover, sheet, map, k);

  // Test square, 1:1.
  const sx = m, sy = paper.h - m - sq;
  cover.path([[sx, sy], [sx + sq, sy], [sx + sq, sy + sq], [sx, sy + sq]], true, { width: 0.02, gray: 0 });
  cover.text([sx + sq / 2, sy + sq / 2], testSquareLabel(units), 0.8, { anchor: "middle", bold: true });
  cover.text([sx + sq / 2, sy + sq / 2 + 0.8], t.square, 0.45, { anchor: "middle" });
  cover.text([sx + sq + 0.6, sy + 0.5], t.scale, 0.45, { bold: true });
  cover.text([sx + sq + 0.6, sy + 1.2], t.pages(tiles, PAPERS[info.paper].label, `${cols} × ${rows}`), 0.38);
  // The sheet's size: in metres as fabric and paper rolls are told, or in inches.
  const side = (cm: number) => (units === "in" ? lengthNumber(cm, units, 0) : (cm / 100).toLocaleString(LOCALE[currentLanguage()], { maximumFractionDigits: 2 }));
  cover.text([sx + sq + 0.6, sy + 1.8], t.board(`${side(sheet.width)} × ${side(sheet.height)} ${units === "in" ? UNIT_SYMBOL.in : "m"}`), 0.38);
  pages.push(cover, ...assembly);

  // ---- Tiles. Only the primitives whose box meets the tile are written (texts: a generous box).
  const boxes = sheet.prims.map((p) => {
    const pts = p.kind === "path" ? p.pts : [p.at];
    const pad = p.kind === "text" ? p.text.length * p.size : 0;
    return {
      x0: Math.min(...pts.map((q) => q[0])) - pad, x1: Math.max(...pts.map((q) => q[0])) + pad,
      y0: Math.min(...pts.map((q) => q[1])) - pad, y1: Math.max(...pts.map((q) => q[1])) + pad,
    };
  });
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (!used[r][c]) continue;
      const x0 = c * TILE.w, y0 = r * TILE.h;
      // A sheet's page, or a roll's cut to what is left of the pattern's length.
      const page = roll ? new Page(Math.min(TILE.h, sheet.height - y0) + 2 * PAGE_MARGIN, PAPERS[info.paper].w) : new Page(PAPERS[info.paper].h, PAPERS[info.paper].w);
      const fx = PAGE_MARGIN, fy = PAGE_MARGIN;
      page.raw("q");
      page.clip(fx, fy, TILE.w, TILE.h);
      if (cols * rows > 1) page.text([fx + TILE.w / 2, fy + TILE.h / 2 + 2], tileName(c, r), 6, { anchor: "middle", gray: 0.92 }); // watermark under the drawing
      const inTile = sheet.prims.filter((_, i) => {
        const b = boxes[i];
        return b.x1 >= x0 && b.x0 <= x0 + TILE.w && b.y1 >= y0 && b.y0 <= y0 + TILE.h;
      });
      page.prims(inTile, (p) => [p[0] - x0 + fx, p[1] - y0 + fy]);
      page.raw("Q");
      // Frame and alignment half-diamonds on the edges shared with a neighbour.
      const fr: Style = { width: 0.015, gray: 0.45 };
      // (The last page of a pattern longer than a roll's page is shorter: its frame with it.)
      const fh = page.height - 2 * PAGE_MARGIN;
      page.path([[fx, fy], [fx + TILE.w, fy], [fx + TILE.w, fy + fh], [fx, fy + fh]], true, fr);
      const tri = 0.6;
      const mx = fx + TILE.w / 2, my = fy + TILE.h / 2;
      const black: Style = { width: 0.01, gray: 0.45 };
      if (c > 0) page.path([[fx, my - tri], [fx + tri, my], [fx, my + tri]], true, black, true);
      if (c < cols - 1) page.path([[fx + TILE.w, my - tri], [fx + TILE.w - tri, my], [fx + TILE.w, my + tri]], true, black, true);
      if (r > 0) page.path([[mx - tri, fy], [mx, fy + tri], [mx + tri, fy]], true, black, true);
      if (r < rows - 1) page.path([[mx - tri, fy + TILE.h], [mx, fy + TILE.h - tri], [mx + tri, fy + TILE.h]], true, black, true);
      // Page name and neighbours, in the margin.
      const several = cols * rows > 1;
      page.text([fx, fy - 0.3], several ? `${tileName(c, r)}  ·  ${info.title}` : info.title, 0.35, { bold: true, gray: 0.3 });
      if (several) page.text([fx + TILE.w, fy - 0.3], tr(W).tile(`${r + 1}/${rows}`, `${c + 1}/${cols}`), 0.3, { anchor: "end", gray: 0.4 });
      if (c < cols - 1) page.text([fx + TILE.w + 0.3, my], tr(W).next(tileName(c + 1, r)), 0.3, { anchor: "middle", rotate: 90, gray: 0.4 });
      if (r < rows - 1) page.text([mx, fy + TILE.h + 0.55], tr(W).next(tileName(c, r + 1)), 0.3, { anchor: "middle", gray: 0.4 });
      pages.push(page);
    }

  return assemble(pages, info.title);
}

/** Each piece's number where its name is, on a map of the sheet drawn at scale k: the steps name the pieces by it. */
function numbers(page: Page, sheet: Sheet, map: (p: P2) => P2, k: number) {
  for (const p of sheet.prims)
    if (p.kind === "text" && p.piece !== undefined) page.text(map(p.at), String(p.piece), Math.max(0.45, Math.min(1, p.size * k * 3)), { anchor: "middle", bold: true });
}

/**
 * The pages of the assembly steps (none when there are none): what to buy, a title, the note, the steps,
 * wrapped and indented under their number; under them, where there is room, the pieces drawn
 * small with their numbers, to find a piece the steps name.
 */
function montage(info: PdfInfo, paper: { w: number; h: number }, m: number, sheet: Sheet): Page[] {
  if (!info.assembly?.steps.length) return [];
  const pages: Page[] = [];
  const size = 0.4, step = 0.58, width = paper.w - 2 * m;
  let page = new Page(paper.h, paper.w), y = 0;
  const start = (more: boolean) => {
    page = new Page(paper.h, paper.w);
    pages.push(page);
    page.text([m, m + 0.9], !more && info.supplies ? info.supplies.title : tr(W).order(!!more), 0.75, { bold: true });
    page.text([m, m + 1.7], info.title, 0.38, { gray: 0.25 });
    y = m + 2.8;
  };
  start(false);
  if (info.supplies) {
    for (const supply of info.supplies.lines) {
      for (const [j, line] of wrap(supply, size, width - 0.5).entries()) {
        if (j === 0) page.text([m, y], "-", size, {});
        page.text([m + 0.5, y], line, size, {});
        y += step;
      }
      y += 0.1;
    }
    y += 1;
    page.text([m, y], tr(W).order(false), 0.75, { bold: true });
    y += 1.1;
  }
  const indent = textWidth("00. ", true) * size;
  for (const [i, para] of [info.assembly.note, ...info.assembly.steps].entries()) {
    const lead = i > 0 ? (para.match(/^\d+\. /)?.[0] ?? "") : "";
    const lines = wrap(para.slice(lead.length), size, width - (lead ? indent : 0));
    if (y + lines.length * step > paper.h - m) start(true);
    lines.forEach((line, j) => {
      if (j === 0 && lead) page.text([m, y], lead.trim(), size, { bold: true });
      page.text([m + (lead ? indent : 0), y], line, size, { gray: i === 0 ? 0.3 : 0 });
      y += step;
    });
    y += i === 0 ? 0.5 : 0.25;
  }
  // The pieces, outlined, in what is left of the last page.
  const top = y + 0.8, room = paper.h - m - top - 0.6;
  if (room >= 6) {
    page.text([m, top], "Pièces", 0.45, { bold: true });
    const k = Math.min(width / sheet.width, room / sheet.height);
    const map = (p: P2): P2 => [m + (width - sheet.width * k) / 2 + p[0] * k, top + 0.6 + p[1] * k];
    page.prims(sheet.prims, map, k, (p) => p.kind === "path" && (p.role === "cut" || p.role === "fold"));
    numbers(page, sheet, map, k);
  }
  return pages;
}

function assemble(pages: Page[], title: string): Uint8Array {
  const objects: string[] = [];
  const add = (body: string) => objects.push(body); // = 1-based object number
  const catalog = add("<< /Type /Catalog /Pages 2 0 R >>");
  add(""); // Pages, filled below
  const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const kids: number[] = [];
  for (const p of pages) {
    const content = p.content;
    const stream = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    kids.push(
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(p.wCm * PT)} ${n(p.height * PT)}] ` +
          `/Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${stream} 0 R >>`,
      ),
    );
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;
  const info = add(`<< /Title ${pdfString(title)} /Creator (Couture - atelier 3D) /Producer (Couture) >>`);

  let out = "%PDF-1.4\n%âãÏÓ\n";
  const offsets: number[] = [];
  const bytes = (s: string) => s.length; // everything is single-byte (latin-1 header, ASCII bodies)
  let pos = bytes(out);
  objects.forEach((body, i) => {
    offsets.push(pos);
    const obj = `${i + 1} 0 obj\n${body}\nendobj\n`;
    out += obj;
    pos += bytes(obj);
  });
  const xref = pos;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const u8 = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) u8[i] = out.charCodeAt(i) & 0xff;
  return u8;
}

// In the language of the page (lib/i18n).
localized(PAPERS.letter as { label: string; size: string }, { en: { label: "US Letter", size: "8.5 × 11 in" }, es: { label: "Carta EE. UU.", size: "8,5 × 11 pulg" }, de: { label: "US Letter", size: "8,5 × 11 Zoll" } });
localized(PAPERS.legal as { label: string; size: string }, { en: { label: "US Legal", size: "8.5 × 14 in" }, es: { label: "Oficio EE. UU.", size: "8,5 × 14 pulg" }, de: { label: "US Legal", size: "8,5 × 14 Zoll" } });
localized(PAPERS.tabloid as { label: string; size: string }, { en: { label: "Tabloid", size: "11 × 17 in" }, es: { label: "Tabloide", size: "11 × 17 pulg" }, de: { label: "Tabloid", size: "11 × 17 Zoll" } });
localized(PAPERS.a4 as { label: string; size: string }, { en: { label: "A4", size: "21 × 29.7 cm" }, es: { label: "A4", size: "21 × 29,7 cm" }, de: { label: "A4", size: "21 × 29,7 cm" } });
localized(PAPERS.a3 as { label: string; size: string }, { en: { label: "A3", size: "29.7 × 42 cm" }, es: { label: "A3", size: "29,7 × 42 cm" }, de: { label: "A3", size: "29,7 × 42 cm" } });
localized(PAPERS.roll61 as { label: string; size: string }, { en: { label: "Roll 61 cm", size: "24 in" }, es: { label: "Rollo 61 cm", size: "24 pulg" }, de: { label: "Rolle 61 cm", size: "24 Zoll" } });
localized(PAPERS.roll91 as { label: string; size: string }, { en: { label: "Roll 91.4 cm", size: "36 in" }, es: { label: "Rollo 91,4 cm", size: "36 pulg" }, de: { label: "Rolle 91,4 cm", size: "36 Zoll" } });
localized(PAPERS.roll107 as { label: string; size: string }, { en: { label: "Roll 106.7 cm", size: "42 in" }, es: { label: "Rollo 106,7 cm", size: "42 pulg" }, de: { label: "Rolle 106,7 cm", size: "42 Zoll" } });
localized(PAPERS.roll152 as { label: string; size: string }, { en: { label: "Roll 152.4 cm", size: "60 in" }, es: { label: "Rollo 152,4 cm", size: "60 pulg" }, de: { label: "Rolle 152,4 cm", size: "60 Zoll" } });
localized(PAPERS.a2 as { label: string; size: string }, { en: { label: "A2", size: "42 × 59.4 cm" }, es: { label: "A2", size: "42 × 59,4 cm" }, de: { label: "A2", size: "42 × 59,4 cm" } });
localized(PAPERS.a1 as { label: string; size: string }, { en: { label: "A1", size: "59.4 × 84.1 cm" }, es: { label: "A1", size: "59,4 × 84,1 cm" }, de: { label: "A1", size: "59,4 × 84,1 cm" } });
localized(PAPERS.a0 as { label: string; size: string }, { en: { label: "A0", size: "84.1 × 118.9 cm" }, es: { label: "A0", size: "84,1 × 118,9 cm" }, de: { label: "A0", size: "84,1 × 118,9 cm" } });
localized(PAPERS.archD as { label: string; size: string }, { en: { label: "Arch D", size: "24 × 36 in" }, es: { label: "Arch D", size: "24 × 36 pulg" }, de: { label: "Arch D", size: "24 × 36 Zoll" } });
localized(PAPERS.archE as { label: string; size: string }, { en: { label: "Arch E", size: "36 × 48 in" }, es: { label: "Arch E", size: "36 × 48 pulg" }, de: { label: "Arch E", size: "36 × 48 Zoll" } });
