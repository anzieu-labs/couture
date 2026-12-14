import { noteLength, type Units } from "../units";
import { standsAlone, type Pattern, type Piece, type Seam } from "./types";

/**
 * The order the cut pieces are sewn in, told from the pattern's seams, for the exports: every
 * piece is numbered (the number is written on it), and each step names the pieces it joins by
 * their number. The seams of a kind are one step (both shoulders, both sides); the kinds follow
 * the order a dressmaker sews them in — the hood's halves before the hood goes on, the sleeves
 * set in flat before the sides are closed, so that a side and an underarm are one seam. Then
 * what is left of the edges: belts, finishings, hems, and for a thing sewn shut, the opening it
 * is turned out through.
 *
 * Seams of a kind the order does not know (a drawn pattern's "e12·3") come after those it
 * knows, in the pattern's order, each told by the pieces it joins.
 */

/** Number of each piece, by its name: pieces are cut by name (the two sleeves are one piece cut ×2), in the pattern's order. */
export function pieceNumbers(pattern: Pattern): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of pattern.pieces) if (!out.has(p.name)) out.set(p.name, out.size + 1);
  return out;
}

/** A piece as the steps name it: "Devant (1)". */
const ref = (name: string, n: number | undefined) => `${name} (${n ?? "?"})`;

/** The pieces a group of seams joins, told pair by pair: "Devant (1) à Dos (2)". */
function pairs(pattern: Pattern, seams: Seam[], numbers: Map<string, number>): string[] {
  const byId = new Map(pattern.pieces.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of seams) {
    const a = byId.get(s.a.piece), b = byId.get(s.b.piece);
    if (!a || !b) continue;
    const na = numbers.get(a.name), nb = numbers.get(b.name);
    const key = [na, nb].sort().join("/") + (a.id === b.id ? "=" : "");
    if (seen.has(key)) continue;
    seen.add(key);
    if (a.id === b.id) out.push(`${a.quantity > 1 ? "chaque" : "la pièce"} ${ref(a.name, na)} sur elle-même`);
    else if (na === nb) out.push(`les deux ${ref(a.name, na)} entre elles`);
    else out.push(`${ref(a.name, na)} à ${ref(b.name, nb)}`);
  }
  return out;
}

const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`);
/** Pairs of pieces, one after the other: "Devant (1) à Manche (3) ; Dos (2) à Manche (3)". */
const joined = (items: string[]) => items.join(" ; ");

interface Group {
  /** Seam kinds (ids without their side and number). */
  kinds: string[];
  /** The step, from the pieces it joins. */
  text: (joined: string, all: Seam[]) => string;
}

/** The kinds of seams of a worn garment, in the order they are sewn. */
const WORN: Group[] = [
  { kinds: ["hood"], text: (j) => `Milieu de capuche : assembler ${j} le long de la couture arrière, en faisant coïncider les crans.` },
  { kinds: ["shoulder"], text: (j) => `Épaules : coudre ${j}.` },
  {
    kinds: ["armFront", "armBack", "arm"],
    text: (j, all) =>
      all.some((s) => kindOf(s) !== "arm")
        ? `Emmanchures : monter les manches à plat, ${j} ; cran simple côté devant, cran double côté dos, haut de manche sur la couture d'épaule.`
        : `Emmanchures : monter ${j}.`,
  },
  {
    kinds: ["side", "underarm", "outseam"],
    text: (j, all) =>
      all.some((s) => kindOf(s) === "underarm")
        ? `Côtés et dessous de bras, d'une seule couture de l'ourlet du corps à celui de la manche : ${j}.`
        : `Côtés : coudre ${j}.`,
  },
  { kinds: ["inseam"], text: (j) => `Entrejambes : coudre ${j}.` },
  { kinds: ["crotch", "rise"], text: (j) => `Fourche : coudre ${j}, une jambe glissée dans l'autre, endroit contre endroit.` },
  {
    kinds: ["neckFront", "neckBack", "neck"],
    text: (j, all) => (all.some((s) => kindOf(s) !== "neck") ? `Encolure : monter ${j}, milieu de capuche sur le milieu dos.` : `Encolure : monter ${j}.`),
  },
  { kinds: ["waist", "waistband"], text: (j) => `Taille : monter ${j}.` },
];

/** The kinds of seams of a thing that stands by itself (a bag, a cushion), in the order they are sewn. */
const ALONE: Group[] = [
  { kinds: ["zip"], text: (j) => `Fermeture à glissière : la piquer entre les bandes, ${j}, puis l'ouvrir à moitié.` },
  { kinds: ["endLow", "endHigh"], text: (j) => `Bouts : fermer l'anneau en cousant ${j}, les bouts de la sangle pris dans la couture.` },
  { kinds: ["gussetFront", "bandFront"], text: (j) => `Devant : coudre l'anneau tout autour, ${j}, crans face à face.` },
  { kinds: ["gussetBack", "bandBack"], text: (j) => `Dos : coudre l'anneau tout autour, ${j}, crans face à face.` },
];

/** What a seam of a kind no group knows is called, by the edge it is named after (a drawn pattern's). */
const EDGE_NAMES: Record<string, string> = {
  shoulder: "l'épaule",
  side: "le côté",
  arm: "l'emmanchure",
  neck: "l'encolure",
  hem: "le bas",
  waist: "la taille",
  cf: "le milieu devant",
  face: "le tour du visage",
  top: "le haut",
  bottom: "le bas",
  back: "le milieu dos",
  underFront: "le dessous de bras",
  underBack: "le dessous de bras",
  capFront: "la tête de manche",
  capBack: "la tête de manche",
  neckFront: "l'encolure",
  neckBack: "l'encolure",
  inseam: "l'entrejambe",
  crotch: "la fourche",
};

/** A seam's kind: its id without its side ("shoulder+") or its number (a drawn pattern's "shoulder·2"). */
const kindOf = (s: Seam) => s.id.replace(/·\d+$/, "").replace(/[+-]$/, "");
const edgeBase = (id: string) => id.replace(/[+-]$/, "");
const edgeName = (id: string) => EDGE_NAMES[edgeBase(id)] ?? "le bord";
/** "de" before a name with its article: "du bas", "de la taille", "de l'encolure". */
const of = (told: string) => (told.startsWith("le ") ? `du ${told.slice(3)}` : told.startsWith("les ") ? `des ${told.slice(4)}` : `de ${told}`);

/** Edges, piece by piece, told by name with the pieces they are on: "bas (1, 2) et encolure (1)". */
function edgesTold(pattern: Pattern, edges: { piece: Piece; edge: string }[], numbers: Map<string, number>): string {
  const by = new Map<string, Set<number>>();
  for (const { piece, edge } of edges) {
    const name = edgeName(edge);
    if (!by.has(name)) by.set(name, new Set());
    by.get(name)!.add(numbers.get(piece.name) ?? 0);
  }
  return list([...by].map(([name, ns]) => `${name} (${[...ns].sort((a, b) => a - b).join(", ")})`));
}

/**
 * The steps, numbered, to sew the cut pieces together and finish them. `units`: the unit the
 * opening of a thing sewn shut is told in.
 */
export function assemblySteps(pattern: Pattern, units: Units = "cm"): string[] {
  const numbers = pieceNumbers(pattern);
  const alone = standsAlone(pattern.kind);
  const groups = alone ? ALONE : WORN;
  // The edges no seam joins: under a belt, finished, or hemmed.
  const sewn = new Set(pattern.seams.flatMap((s) => [`${s.a.piece}/${s.a.edge}`, `${s.b.piece}/${s.b.edge}`]));
  const banded = new Set((pattern.bands ?? []).flatMap((b) => b.edges.map((e) => `${e.piece}/${e.edge}`)));
  // A piece cut twice for the simulation (the two sleeves) is told once.
  const seenNames = new Set<string>();
  const once = pattern.pieces.filter((p) => !seenNames.has(p.name) && seenNames.add(p.name));
  const free = once.flatMap((piece) =>
    piece.edges.filter((e) => e.allowance !== "none" && !sewn.has(`${piece.id}/${e.id}`)).map((e) => ({ piece, edge: e.id, allowance: e.allowance })),
  );
  const finishing: string[] = [];
  for (const band of pattern.bands ?? []) {
    const edges = band.edges.map((e) => ({ piece: pattern.pieces.find((p) => p.id === e.piece)!, edge: e.edge })).filter((e) => e.piece);
    if (!edges.length) continue;
    const what = band.stretch < 0 ? "un élastique, tendu en cousant pour froncer le tissu dessus" : band.stretch > 0 ? "un élastique" : "une ceinture droite";
    finishing.push(`Ceinture : poser ${what} tout le long ${of(edgesTold(pattern, edges, numbers))}.`);
  }
  const finished = free.filter((e) => e.allowance === "seam" && !banded.has(`${e.piece.id}/${e.edge}`));
  if (finished.length) finishing.push(`Finitions : border ${edgesTold(pattern, finished, numbers)} d'un biais ou d'une parementure.`);
  const hems = free.filter((e) => e.allowance === "hem" && !banded.has(`${e.piece.id}/${e.edge}`));
  if (hems.length) finishing.push(`Ourlets : remplier deux fois la marge et piquer ${edgesTold(pattern, hems, numbers)}.`);
  for (const c of pattern.clasps ?? []) {
    const a = pattern.pieces.find((p) => p.id === c.a.piece), b = pattern.pieces.find((p) => p.id === c.b.piece);
    if (!a || !b) continue;
    const ends = a.name === b.name ? `les deux ${ref(a.name, numbers.get(a.name))}` : `${ref(a.name, numbers.get(a.name))} à ${ref(b.name, numbers.get(b.name))}`;
    finishing.push(`Fermoir : coudre une agrafe ou une pression qui joint ${ends}.`);
  }

  // A thing sewn shut has its open edges hemmed before it is closed; a garment is finished last.
  const steps: string[] = alone ? [...finishing] : [];
  const done = new Set<Seam>();
  for (const g of groups) {
    const seams = pattern.seams.filter((s) => g.kinds.includes(kindOf(s)));
    if (!seams.length) continue;
    seams.forEach((s) => done.add(s));
    steps.push(g.text(joined(pairs(pattern, seams, numbers)), seams));
  }

  // What is left: a thing sewn shut is sewn all round at once; a garment's other seams, kind by kind.
  const rest = pattern.seams.filter((s) => !done.has(s));
  const hasZip = pattern.seams.some((s) => kindOf(s) === "zip");
  const opening = noteLength(units === "in" ? 4 * 2.54 : 10, units, 0);
  if (alone && rest.length) {
    const j = joined(pairs(pattern, rest, numbers));
    const hemmed = free.some((e) => !banded.has(`${e.piece.id}/${e.edge}`));
    steps.push(hemmed ? `Tour : coudre ${j}, sauf les bords ourlés, crans face à face.` : hasZip ? `Tour : coudre ${j} tout autour, crans face à face.` : `Tour : coudre ${j} tout autour, crans face à face, en laissant une ouverture de ${opening} sur un bord droit.`);
  } else {
    const kinds = [...new Set(rest.map(kindOf))];
    for (const kind of kinds) {
      const seams = rest.filter((s) => kindOf(s) === kind);
      const name = EDGE_NAMES[kind];
      const bare = name?.replace(/^(le |la |les |l')/, "");
      steps.push(`${bare ? bare[0].toUpperCase() + bare.slice(1) : "Couture"} : coudre ${joined(pairs(pattern, seams, numbers))}.`);
    }
  }

  if (!alone) steps.push(...finishing);

  if (alone && pattern.seams.length) {
    const filled = (pattern.sim?.stuffing ?? 0) > 0;
    steps.push(
      hasZip
        ? "Retourner sur l'endroit par la fermeture ouverte."
        : rest.length && filled
          ? "Retourner sur l'endroit par l'ouverture, rembourrer, puis la fermer à points glissés."
          : rest.length && free.length === 0
            ? "Retourner sur l'endroit par l'ouverture, la fermer à points glissés, puis surpiquer le tour."
            : "Retourner sur l'endroit.",
    );
  } else if (pattern.seams.length) steps.push("Retourner sur l'endroit et repasser les coutures, marges couchées vers le dos.");
  return steps.map((s, i) => `${i + 1}. ${s}`);
}

/** What every step takes for granted, said once above them. */
export const ASSEMBLY_NOTE = "Coudre endroit contre endroit, sur le trait de couture (tirets), crans face à face. Les numéros renvoient aux pièces du patron.";
