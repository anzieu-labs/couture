import { LOCALE, currentLanguage, messages, plural, tr } from "../i18n";
import { term } from "../i18n/terms";
import { formatFabricLength, noteLength, type Units } from "../units";
import { ELASTIC_WIDTH, BELT_WIDTH, beltPieces, ringLength } from "./belt";
import { isRow, rowLength, rowPoints, zipSeam } from "./fastener";
import { BIAS_WIDTH, finishesOf, finishPieces, isFrontFacing, ringLabelOf, withoutFinishBands } from "./finish";
import { cutPieces, pieceBounds, type Allowances } from "./markings";
import { isDoubled, seamSideLength, type Pattern } from "./types";

/**
 * What to buy to sew a pattern — the back of a pattern envelope, a CLO 3D bill of materials —,
 * worked out from what is on it: the fabric (its cutting layout: marker.ts), the rib knit and the
 * bias of its finishes, the thread its seams take, the elastic and the interfacing of its belts,
 * its closures, a bag's webbing, a cushion's filling. Shown before the files
 * (components/PatternPanel.tsx) and printed with the sewing order (export/index.ts).
 */

export type SupplyKind = "fabric" | "rib" | "bias" | "interfacing" | "thread" | "elastic" | "button" | "snap" | "zip" | "clasp" | "webbing" | "buckle" | "filling" | "embroidery";

export interface Supply {
  kind: SupplyKind;
  /** What it is, how much of it, and what to know to buy it. */
  label: string;
  quantity: string;
  detail?: string;
  /** Advice that goes with it: told in print and in the panel, left out of the sheet beside the mannequin. */
  note?: string;
}

export interface SupplyOptions {
  allowances: Allowances;
  units?: Units;
  /** The fabric chosen: its name, its width (cm), the length to buy (cm; null when a piece does not fit on it), and whether it is a knit. */
  fabric: { name: string; width: number; length: number | null; knit: boolean };
  /** What it is filled with, for a thing that is (garments.ts isFilled): density in g/L. */
  filling?: { name: string; density: number } | null;
  /** How many colours the embroidery on it has. */
  embroidery?: number;
  /** A miniature's reduction: what is told as a volume follows it too (the pattern is given already reduced). */
  reduce?: number;
}

/**
 * Metres of thread per metre of stitching, needle and bobbin together, as Coats gives them
 * (coats.com, thread consumption): a lockstitch (301), a zigzag (304), which also overcasts the
 * raw edges on a home machine — a three-thread overlocker (504) takes twice as much.
 */
const THREAD = { straight: 2.5, zigzag: 7 };
/** Thread of a buttonhole, and to sew a button or a snap on (m). */
const THREAD_HOLE = 1, THREAD_SEWN = 0.5;
/** Ends cut at each seam, tests, unpicking: more than a workshop's 15 %. */
const THREAD_SPARE = 0.25;
/** Spools sold (m). */
const SPOOLS = [100, 200, 500, 1000];
/** Overlap where an elastic's ends, or a bias's, are joined (cm); the lengths they are bought by (cm). */
const JOIN = 2, STEP = 10;
/** A zip in the band of a bag runs into the seams at both ends (cm): lib/pattern/bag.ts. */
const ZIP_CAUGHT = 2;

const W = messages({
  fr: {
    title: "Fournitures",
    colon: " : ",
    fabric: "Tissu",
    wide: (w: string) => `en ${w} de large`,
    tooLarge: "Une pièce ne tient pas sur cette laize : voir le plan de coupe (étape Découpe)",
    rib: "Maille bord-côte",
    bands: (n: number) => `${n} ${plural(n, "bande", "bandes")}`,
    bias: "Biais",
    biasWidth: (w: string) => `${w} fini`,
    biasNote: "À acheter, ou à couper dans les chutes",
    interfacing: "Entoilage thermocollant",
    interfacingNote: (size: string) => `Ceinture : ${size}`,
    interfacingOf: (piece: string, size: string) => `${piece} : ${size}`,
    pieces: (n: number) => `${n} ${plural(n, "pièce", "pièces")}`,
    thread: "Fil à coudre",
    about: (m: string) => `environ ${m} m`,
    spools: (n: number, m: string) => `${n} ${plural(n, "bobine", "bobines")} de ${m} m`,
    spoolsNote: "À la surjeteuse, il en faut environ le double",
    elastic: "Élastique",
    elasticNote: (w: string, cuts: string) => `${w} de large ; à couper à ${cuts}`,
    button: (n: number) => plural(n, "Bouton", "Boutons"),
    waistButton: "Bouton ou agrafe de ceinture",
    snap: (n: number) => plural(n, "Pression", "Pressions"),
    zip: "Fermeture à glissière",
    zipFree: "Séparable si l'ouverture va jusqu'en bas ; sinon la taille au-dessus, à raccourcir",
    zipShort: "Ou la taille au-dessus, à raccourcir",
    clasp: (n: number) => plural(n, "Agrafe ou pression", "Agrafes ou pressions"),
    webbing: "Sangle",
    webbingNote: (mm: number) => `${mm} mm de large`,
    clip: "Boucle clip",
    slider: "Boucle de réglage",
    filling: "Garniture",
    embroidery: "Fil à broder",
    colors: (n: number) => `${n} ${plural(n, "couleur", "couleurs")}`,
    embroideryNote: "Et un stabilisateur ; les teintes sont dans l'onglet Broderie",
  },
  en: {
    title: "Supplies",
    colon: ": ",
    fabric: "Fabric",
    wide: (w: string) => `${w} wide`,
    tooLarge: "A piece does not fit on this width: see the cutting layout (Cutting step)",
    rib: "Rib knit",
    bands: (n: number) => `${n} ${plural(n, "band", "bands")}`,
    bias: "Bias tape",
    biasWidth: (w: string) => `${w} finished`,
    biasNote: "Bought, or cut from the scraps",
    interfacing: "Fusible interfacing",
    interfacingNote: (size: string) => `Waistband: ${size}`,
    interfacingOf: (piece: string, size: string) => `${piece}: ${size}`,
    pieces: (n: number) => `${n} ${plural(n, "piece", "pieces")}`,
    thread: "Sewing thread",
    about: (m: string) => `about ${m} m`,
    spools: (n: number, m: string) => `${n} ${plural(n, "spool", "spools")} of ${m} m`,
    spoolsNote: "An overlocker takes about twice as much",
    elastic: "Elastic",
    elasticNote: (w: string, cuts: string) => `${w} wide; cut to ${cuts}`,
    button: (n: number) => plural(n, "Button", "Buttons"),
    waistButton: "Waistband button or hook",
    snap: (n: number) => plural(n, "Snap", "Snaps"),
    zip: "Zip",
    zipFree: "Open-ended if the opening goes all the way down; otherwise the next size up, shortened",
    zipShort: "Or the next size up, shortened",
    clasp: (n: number) => plural(n, "Hook or snap", "Hooks or snaps"),
    webbing: "Webbing",
    webbingNote: (mm: number) => `${mm} mm wide`,
    clip: "Clip buckle",
    slider: "Slider buckle",
    filling: "Filling",
    embroidery: "Embroidery thread",
    colors: (n: number) => `${n} ${plural(n, "colour", "colours")}`,
    embroideryNote: "And a stabiliser; the shades are in the Embroidery tab",
  },
  es: {
    title: "Materiales",
    colon: ": ",
    fabric: "Tela",
    wide: (w: string) => `de ${w} de ancho`,
    tooLarge: "Una pieza no cabe en este ancho: ver el plano de corte (paso Recorte)",
    rib: "Punto de canalé",
    bands: (n: number) => `${n} ${plural(n, "banda", "bandas")}`,
    bias: "Bies",
    biasWidth: (w: string) => `${w} acabado`,
    biasNote: "Comprado, o cortado de los retales",
    interfacing: "Entretela termoadhesiva",
    interfacingNote: (size: string) => `Pretina: ${size}`,
    interfacingOf: (piece: string, size: string) => `${piece}: ${size}`,
    pieces: (n: number) => `${n} ${plural(n, "pieza", "piezas")}`,
    thread: "Hilo de coser",
    about: (m: string) => `unos ${m} m`,
    spools: (n: number, m: string) => `${n} ${plural(n, "bobina", "bobinas")} de ${m} m`,
    spoolsNote: "Con remalladora hace falta cerca del doble",
    elastic: "Elástico",
    elasticNote: (w: string, cuts: string) => `${w} de ancho; cortar a ${cuts}`,
    button: (n: number) => plural(n, "Botón", "Botones"),
    waistButton: "Botón o corchete de pretina",
    snap: (n: number) => plural(n, "Automático", "Automáticos"),
    zip: "Cremallera",
    zipFree: "Separable si la abertura llega hasta abajo; si no, la talla siguiente, acortada",
    zipShort: "O la talla siguiente, acortada",
    clasp: (n: number) => plural(n, "Corchete o automático", "Corchetes o automáticos"),
    webbing: "Cinta de mochila",
    webbingNote: (mm: number) => `${mm} mm de ancho`,
    clip: "Hebilla de clip",
    slider: "Hebilla de ajuste",
    filling: "Relleno",
    embroidery: "Hilo de bordar",
    colors: (n: number) => `${n} ${plural(n, "color", "colores")}`,
    embroideryNote: "Y un estabilizador; los tonos están en la pestaña Bordado",
  },
  de: {
    title: "Material",
    colon: ": ",
    fabric: "Stoff",
    wide: (w: string) => `${w} breit`,
    tooLarge: "Ein Teil passt nicht auf diese Breite: siehe Zuschnittplan (Schritt Zuschnitt)",
    rib: "Bündchenware",
    bands: (n: number) => `${n} Streifen`,
    bias: "Schrägband",
    biasWidth: (w: string) => `${w} fertig`,
    biasNote: "Gekauft oder aus den Resten geschnitten",
    interfacing: "Bügeleinlage",
    interfacingNote: (size: string) => `Bund: ${size}`,
    interfacingOf: (piece: string, size: string) => `${piece}: ${size}`,
    pieces: (n: number) => `${n} ${plural(n, "Teil", "Teile")}`,
    thread: "Nähgarn",
    about: (m: string) => `etwa ${m} m`,
    spools: (n: number, m: string) => `${n} ${plural(n, "Spule", "Spulen")} zu ${m} m`,
    spoolsNote: "Mit der Overlock etwa doppelt so viel",
    elastic: "Gummiband",
    elasticNote: (w: string, cuts: string) => `${w} breit; zuschneiden auf ${cuts}`,
    button: (n: number) => plural(n, "Knopf", "Knöpfe"),
    waistButton: "Bundknopf oder -haken",
    snap: (n: number) => plural(n, "Druckknopf", "Druckknöpfe"),
    zip: "Reißverschluss",
    zipFree: "Teilbar, wenn die Öffnung bis unten geht; sonst die nächste Größe, gekürzt",
    zipShort: "Oder die nächste Größe, gekürzt",
    clasp: (n: number) => plural(n, "Haken oder Druckknopf", "Haken oder Druckknöpfe"),
    webbing: "Gurtband",
    webbingNote: (mm: number) => `${mm} mm breit`,
    clip: "Steckschnalle",
    slider: "Leiterschnalle",
    filling: "Füllung",
    embroidery: "Stickgarn",
    colors: (n: number) => `${n} ${plural(n, "Farbe", "Farben")}`,
    embroideryNote: "Und ein Stickvlies; die Farbtöne stehen im Reiter Stickerei",
  },
});

const number = (v: number, digits = 0) => v.toLocaleString(LOCALE[currentLanguage()], { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** The same things told once, with how many: "2 × 40 cm, 52 cm". */
function counted(items: string[]): string {
  const by = new Map<string, number>();
  for (const i of items) by.set(i, (by.get(i) ?? 0) + 1);
  return [...by].map(([what, n]) => (n > 1 ? `${n} × ${what}` : what)).join(", ");
}

/**
 * Thread the pattern takes (m), to the next ten: its seams, their raw edges overcast, its finishes, its closures.
 * A knit does not fray: its seams' two edges are overcast together, in one zigzag, where a woven's are one by one.
 */
export function threadLength(withBands: Pattern, allowances: Allowances, knit = false): number {
  const pattern = withoutFinishBands(withBands);
  // Lengths of stitching, in cm.
  let straight = 0, zigzag = 0, metres = 0;
  for (const s of pattern.seams) {
    const a = seamSideLength(pattern, s.a), b = seamSideLength(pattern, s.b);
    // Sewn along the shorter side (the other gathers on it).
    straight += Math.min(a, b);
    zigzag += knit ? Math.min(a, b) : a + b;
  }
  for (const { ring, kind } of finishesOf(pattern, allowances.finishes)) {
    // A hem, a bias's second side, a facing's topstitching: one line; a rib, a bias and a facing are sewn on first.
    if (kind !== "raw") straight += ring.length * (kind === "bias" || kind === "facing" ? 2 : 1);
    if (kind === "rib" || kind === "facing" || kind === "raw") zigzag += ring.length;
  }
  // A belt is sewn on, then folded over and stitched down.
  for (const band of pattern.bands ?? []) straight += 2 * ringLength(pattern, band.edges);
  // A patch pocket: its edges overcast, its top hemmed, its three other sides stitched on.
  for (const p of pattern.pieces.filter((x) => x.patch)) {
    const round = p.edges.reduce((l, e) => l + seamSideLength(pattern, { piece: p.id, edge: e.id, reverse: false }), 0);
    straight += round;
    zigzag += round;
  }
  for (const s of pattern.shaping ?? []) if (s.kind !== "gather") straight += s.length;
  for (const c of pattern.clasps ?? []) {
    if (!isRow(c)) metres += THREAD_SEWN;
    else if (c.row.kind === "zip") straight += 2 * rowLength(pattern, c.a, c.row.to.a);
    else metres += rowPoints(pattern, c).length * (c.row.kind === "button" ? THREAD_HOLE + THREAD_SEWN : 2 * THREAD_SEWN);
  }
  metres += (straight * THREAD.straight + zigzag * THREAD.zigzag) / 100;
  return Math.ceil((metres * (1 + THREAD_SPARE)) / 10) * 10;
}

/** What to buy for a pattern (a miniature: already reduced, its allowances with it), in the language of the page. */
export function suppliesOf(withBands: Pattern, o: SupplyOptions): Supply[] {
  const t = tr(W);
  const units = o.units ?? "cm", scale = o.allowances.finishScale ?? 1;
  const pattern = withoutFinishBands(withBands);
  const size = (w: number, h: number) => `${noteLength(w, units, 0)} × ${noteLength(h, units)}`;
  const bought = (cm: number) => formatFabricLength(Math.ceil(cm / STEP - 1e-6) * STEP, units);
  const out: Supply[] = [
    {
      kind: "fabric",
      label: `${t.fabric} · ${o.fabric.name}`,
      quantity: o.fabric.length === null ? "—" : formatFabricLength(o.fabric.length, units),
      detail: o.fabric.length === null ? t.tooLarge : t.wide(noteLength(o.fabric.width, units, 0)),
    },
  ];

  // The finishes' strips that are not cut from the fabric (markings.ts CutPiece.apart).
  const strips = cutPieces(pattern, o.allowances, { fold: false }).filter((p) => p.apart);
  const ribs = strips.filter((p) => p.id.startsWith("rib:")).flatMap((p) => {
    const b = pieceBounds(p);
    return Array.from({ length: p.quantity }, () => size(b.maxX - b.minX, b.maxY - b.minY));
  });
  if (ribs.length) out.push({ kind: "rib", label: t.rib, quantity: t.bands(ribs.length), detail: counted(ribs) });
  const bias = finishPieces(pattern, o.allowances.finishes, scale)
    .filter((f) => f.piece.id.startsWith("bias:"))
    .reduce((l, f) => l + f.piece.quantity * seamSideLength({ ...pattern, pieces: [f.piece] }, { piece: f.piece.id, edge: "bottom", reverse: false }), 0);
  if (bias) out.push({ kind: "bias", label: t.bias, quantity: bought(bias), detail: t.biasWidth(noteLength(BIAS_WIDTH * scale, units)), note: t.biasNote });

  // The belts: a rigid one is interfaced and buttoned, the others have an elastic in them (belt.ts beltPieces).
  const bands = pattern.bands ?? [];
  const rigid = beltPieces({ ...pattern, bands: bands.filter((b) => b.stretch === 0) }, (edges) => ringLabelOf(pattern, edges), units, scale);
  const waistbands = rigid.flatMap(({ piece }) => {
    const w = seamSideLength({ ...pattern, pieces: [piece] }, { piece: piece.id, edge: "bottom", reverse: false });
    return Array.from({ length: piece.quantity }, () => size(w, 2 * BELT_WIDTH * scale));
  });
  // And one layer of two of a collar, its stand and the cuffs (types.ts isDoubled), and the facings of a front that buttons.
  const cut = cutPieces(pattern, o.allowances, { fold: false });
  const interfaced = cut.flatMap((p) => {
    const own = pattern.pieces.find((x) => x.id === p.id), front = isFrontFacing(p.id);
    if (!front && !isDoubled(own?.zone)) return [];
    const b = pieceBounds(p);
    return [{ name: p.name, count: front ? p.quantity : p.quantity / 2, size: size(b.maxX - b.minX, b.maxY - b.minY) }];
  });
  if (waistbands.length || interfaced.length) {
    const n = waistbands.length + interfaced.reduce((sum, p) => sum + p.count, 0);
    out.push({
      kind: "interfacing",
      label: t.interfacing,
      quantity: interfaced.length ? t.pieces(n) : t.bands(n),
      detail: [...(waistbands.length ? [t.interfacingNote(counted(waistbands))] : []), ...interfaced.map((p) => t.interfacingOf(term(p.name), p.count > 1 ? `${p.count} × ${p.size}` : p.size))].join(" ; "),
    });
  }
  const elastics = bands.filter((b) => b.stretch !== 0).map((b) => ringLength(pattern, b.edges) * Math.min(1, 1 + b.stretch) + JOIN * scale);
  if (elastics.length)
    out.push({
      kind: "elastic",
      label: t.elastic,
      quantity: bought(elastics.reduce((a, b) => a + b, 0)),
      detail: t.elasticNote(noteLength(ELASTIC_WIDTH * scale, units), counted(elastics.map((l) => noteLength(l, units, 0)))),
    });

  const metres = threadLength(pattern, o.allowances, o.fabric.knit);
  if (metres > 0) {
    const spool = SPOOLS.find((m) => m >= metres) ?? SPOOLS[SPOOLS.length - 1];
    out.push({ kind: "thread", label: t.thread, quantity: t.about(number(metres)), detail: t.spools(Math.ceil(metres / spool), number(spool)), note: t.spoolsNote });
  }

  // The closures: buttons and snaps by size, each zip by its length.
  const rows = (pattern.clasps ?? []).filter(isRow);
  for (const kind of ["button", "snap"] as const) {
    const bySize = new Map<string, number>();
    for (const c of rows) if (c.row.kind === kind) bySize.set(noteLength(c.row.size, units), (bySize.get(noteLength(c.row.size, units)) ?? 0) + rowPoints(pattern, c).length);
    for (const [diameter, n] of bySize) out.push({ kind, label: t[kind](n), quantity: String(n), detail: `Ø ${diameter}` });
  }
  if (waistbands.length) out.push({ kind: "button", label: t.waistButton, quantity: String(waistbands.length) });
  const plain = (pattern.clasps ?? []).length - rows.length;
  if (plain) out.push({ kind: "clasp", label: t.clasp(plain), quantity: String(plain) });
  for (const c of rows)
    if (c.row.kind === "zip") out.push({ kind: "zip", label: t.zip, quantity: noteLength(Math.ceil(rowLength(pattern, c.a, c.row.to.a) - 0.05), units, 0), note: zipSeam(pattern, c) ? t.zipShort : t.zipFree });
  // A bag's zip is a seam of its own, between its two bands.
  const zip = pattern.seams.filter((s) => /^zip[+-]?$/.test(s.id)).reduce((l, s) => l + seamSideLength(pattern, s.a), 0);
  if (zip) out.push({ kind: "zip", label: t.zip, quantity: noteLength(Math.ceil(zip + ZIP_CAUGHT), units, 0), note: t.zipShort });
  if (pattern.webbing) {
    const { width, length } = pattern.webbing;
    out.push(
      { kind: "webbing", label: t.webbing, quantity: bought(length), detail: t.webbingNote(width) },
      { kind: "buckle", label: t.clip, quantity: "1", detail: `${width} mm` },
      { kind: "buckle", label: t.slider, quantity: "1", detail: `${width} mm` },
    );
  }

  if (o.filling && pattern.sim?.stuffing) {
    const grams = (pattern.sim.stuffing * 1000 * o.filling.density) / (o.reduce ?? 1) ** 3;
    const step = grams < 100 ? 1 : 10;
    out.push({ kind: "filling", label: `${t.filling} · ${o.filling.name}`, quantity: grams >= 1000 ? `${number(grams / 1000, 2)} kg` : `${Math.ceil(grams / step) * step} g` });
  }
  if (o.embroidery) out.push({ kind: "embroidery", label: t.embroidery, quantity: t.colors(o.embroidery), note: t.embroideryNote });
  return out;
}

export const suppliesTitle = () => tr(W).title;

/** The supplies as printed with the pattern, a line each: "Fil à coudre : environ 80 m (1 bobine de 100 m)". */
export const suppliesTold = (supplies: Supply[]): string[] => supplies.map((s) => `${s.label}${tr(W).colon}${s.quantity}${s.detail || s.note ? ` (${[s.detail, s.note].filter(Boolean).join(". ")})` : ""}`);
