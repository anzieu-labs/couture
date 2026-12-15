import { finishesOf, type Finish, type FinishKind } from "./finish";
import { messages, tr } from "../i18n";
import { term } from "../i18n/terms";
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
const ref = (name: string, n: number | undefined) => `${term(name)} (${n ?? "?"})`;

/**
 * The words of the steps, in the three languages. An edge is told with its article (`edges`),
 * "of" an edge as each language joins them (`of`).
 */
const L = messages({
  fr: {
    self: (each: boolean, piece: string) => `${each ? "chaque" : "la pièce"} ${piece} sur elle-même`,
    both: (piece: string) => `les deux ${piece} entre elles`,
    to: (a: string, b: string) => `${a} à ${b}`,
    and: " et ",
    hood: (j: string) => `Milieu de capuche : assembler ${j} le long de la couture arrière, en faisant coïncider les crans.`,
    shoulder: (j: string) => `Épaules : coudre ${j}.`,
    sleevesFlat: (j: string) => `Emmanchures : monter les manches à plat, ${j} ; cran simple côté devant, cran double côté dos, haut de manche sur la couture d'épaule.`,
    armholes: (j: string) => `Emmanchures : monter ${j}.`,
    sidesUnderarm: (j: string) => `Côtés et dessous de bras, d'une seule couture de l'ourlet du corps à celui de la manche : ${j}.`,
    sides: (j: string) => `Côtés : coudre ${j}.`,
    inseam: (j: string) => `Entrejambes : coudre ${j}.`,
    crotch: (j: string) => `Fourche : coudre ${j}, une jambe glissée dans l'autre, endroit contre endroit.`,
    neckHood: (j: string) => `Encolure : monter ${j}, milieu de capuche sur le milieu dos.`,
    neck: (j: string) => `Encolure : monter ${j}.`,
    waist: (j: string) => `Taille : monter ${j}.`,
    zip: (j: string) => `Fermeture à glissière : la piquer entre les bandes, ${j}, puis l'ouvrir à moitié.`,
    ends: (j: string) => `Bouts : fermer l'anneau en cousant ${j}, les bouts de la sangle pris dans la couture.`,
    front: (j: string) => `Devant : coudre l'anneau tout autour, ${j}, crans face à face.`,
    back: (j: string) => `Dos : coudre l'anneau tout autour, ${j}, crans face à face.`,
    edges: {
      shoulder: "l'épaule", side: "le côté", arm: "l'emmanchure", neck: "l'encolure", hem: "le bas", waist: "la taille", cf: "le milieu devant", face: "le tour du visage",
      top: "le haut", bottom: "le bas", back: "le milieu dos", underFront: "le dessous de bras", underBack: "le dessous de bras", capFront: "la tête de manche",
      capBack: "la tête de manche", neckFront: "l'encolure", neckBack: "l'encolure", inseam: "l'entrejambe", crotch: "la fourche",
    } as Record<string, string>,
    edge: "le bord",
    /** "de" before a name with its article: "du bas", "de la taille", "de l'encolure". */
    of: (told: string) => (told.startsWith("le ") ? `du ${told.slice(3)}` : told.startsWith("les ") ? `des ${told.slice(4)}` : `de ${told}`),
    bare: (told: string) => told.replace(/^(le |la |les |l')/, ""),
    gathered: "un élastique, tendu en cousant pour froncer le tissu dessus",
    elastic: "un élastique",
    straight: "une ceinture droite",
    belt: (what: string, along: string) => `Ceinture : poser ${what} tout le long ${along}.`,
    rib: (edges: string) => `Bord-côte : fermer chaque bande en anneau, la plier en deux sur la longueur, puis la coudre ${edges} en l'étirant régulièrement, crans répartis en quatre.`,
    bias: (edges: string) => `Biais : plier la bande en quatre, l'ouvrir et la coudre endroit contre endroit ${edges}, la rabattre sur l'envers et piquer.`,
    facing: (edges: string) => `Parementure : assembler les parementures entre elles, les coudre endroit contre endroit ${edges}, cranter la marge dans les courbes, retourner sur l'envers et surpiquer.`,
    raw: (edges: string) => `Bords francs : surfiler ou laisser brut ${edges}.`,
    hems: (edges: string) => `Ourlets : remplier deux fois la marge et piquer ${edges}.`,
    bothOf: (piece: string) => `les deux ${piece}`,
    clasp: (ends: string) => `Fermoir : coudre une agrafe ou une pression qui joint ${ends}.`,
    roundHemmed: (j: string) => `Tour : coudre ${j}, sauf les bords ourlés, crans face à face.`,
    roundZip: (j: string) => `Tour : coudre ${j} tout autour, crans face à face.`,
    roundOpening: (j: string, opening: string) => `Tour : coudre ${j} tout autour, crans face à face, en laissant une ouverture de ${opening} sur un bord droit.`,
    seam: "Couture",
    sew: (what: string, j: string) => `${what} : coudre ${j}.`,
    turnZip: "Retourner sur l'endroit par la fermeture ouverte.",
    turnFill: "Retourner sur l'endroit par l'ouverture, rembourrer, puis la fermer à points glissés.",
    turnTopstitch: "Retourner sur l'endroit par l'ouverture, la fermer à points glissés, puis surpiquer le tour.",
    turn: "Retourner sur l'endroit.",
    turnPress: "Retourner sur l'endroit et repasser les coutures, marges couchées vers le dos.",
    note: "Coudre endroit contre endroit, sur le trait de couture (tirets), crans face à face. Les numéros renvoient aux pièces du patron.",
  },
  en: {
    self: (each: boolean, piece: string) => `${each ? "each" : "the piece"} ${piece} to itself`,
    both: (piece: string) => `the two ${piece} together`,
    to: (a: string, b: string) => `${a} to ${b}`,
    and: " and ",
    hood: (j: string) => `Hood centre: join ${j} along the back seam, matching the notches.`,
    shoulder: (j: string) => `Shoulders: sew ${j}.`,
    sleevesFlat: (j: string) => `Armholes: set the sleeves in flat, ${j}; single notch at the front, double notch at the back, top of the sleeve on the shoulder seam.`,
    armholes: (j: string) => `Armholes: set in ${j}.`,
    sidesUnderarm: (j: string) => `Sides and underarms, in one seam from the body hem to the sleeve hem: ${j}.`,
    sides: (j: string) => `Sides: sew ${j}.`,
    inseam: (j: string) => `Inseams: sew ${j}.`,
    crotch: (j: string) => `Crotch: sew ${j}, one leg slipped inside the other, right sides together.`,
    neckHood: (j: string) => `Neckline: set in ${j}, hood centre on the centre back.`,
    neck: (j: string) => `Neckline: set in ${j}.`,
    waist: (j: string) => `Waist: set in ${j}.`,
    zip: (j: string) => `Zip: stitch it between the bands, ${j}, then open it halfway.`,
    ends: (j: string) => `Ends: close the ring by sewing ${j}, the ends of the strap caught in the seam.`,
    front: (j: string) => `Front: sew the ring all the way round, ${j}, notches matched.`,
    back: (j: string) => `Back: sew the ring all the way round, ${j}, notches matched.`,
    edges: {
      shoulder: "the shoulder", side: "the side", arm: "the armhole", neck: "the neckline", hem: "the hem", waist: "the waist", cf: "the centre front", face: "the face opening",
      top: "the top", bottom: "the bottom", back: "the centre back", underFront: "the underarm", underBack: "the underarm", capFront: "the sleeve cap",
      capBack: "the sleeve cap", neckFront: "the neckline", neckBack: "the neckline", inseam: "the inseam", crotch: "the crotch",
    },
    edge: "the edge",
    of: (told: string) => `of ${told}`,
    bare: (told: string) => told.replace(/^the /, ""),
    gathered: "an elastic, stretched while sewing to gather the fabric onto it",
    elastic: "an elastic",
    straight: "a straight waistband",
    belt: (what: string, along: string) => `Belt: put ${what} all along ${along.replace(/^of /, "")}.`,
    rib: (edges: string) => `Rib band: close each band into a ring, fold it in half lengthwise, then sew it ${edges}, stretching it evenly, matched in quarters.`,
    bias: (edges: string) => `Bias binding: fold the strip in four, open it and sew it right sides together ${edges}, fold it over to the wrong side and stitch.`,
    facing: (edges: string) => `Facing: join the facings together, sew them right sides together ${edges}, clip the allowance in the curves, turn to the inside and topstitch.`,
    raw: (edges: string) => `Raw edges: overlock or leave raw ${edges}.`,
    hems: (edges: string) => `Hems: turn the allowance under twice and stitch ${edges}.`,
    bothOf: (piece: string) => `the two ${piece}`,
    clasp: (ends: string) => `Clasp: sew a hook or a snap that joins ${ends}.`,
    roundHemmed: (j: string) => `Round: sew ${j}, except the hemmed edges, notches matched.`,
    roundZip: (j: string) => `Round: sew ${j} all the way round, notches matched.`,
    roundOpening: (j: string, opening: string) => `Round: sew ${j} all the way round, notches matched, leaving a ${opening} opening on a straight edge.`,
    seam: "Seam",
    sew: (what: string, j: string) => `${what}: sew ${j}.`,
    turnZip: "Turn right side out through the open zip.",
    turnFill: "Turn right side out through the opening, fill, then close it with a slip stitch.",
    turnTopstitch: "Turn right side out through the opening, close it with a slip stitch, then topstitch all round.",
    turn: "Turn right side out.",
    turnPress: "Turn right side out and press the seams, allowances towards the back.",
    note: "Sew right sides together, on the stitching line (dashes), notches matched. The numbers refer to the pieces of the pattern.",
  },
  es: {
    self: (each: boolean, piece: string) => `${each ? "cada" : "la pieza"} ${piece} sobre sí misma`,
    both: (piece: string) => `las dos ${piece} entre sí`,
    to: (a: string, b: string) => `${a} con ${b}`,
    and: " y ",
    hood: (j: string) => `Centro de la capucha: unir ${j} a lo largo de la costura trasera, haciendo coincidir los piquetes.`,
    shoulder: (j: string) => `Hombros: coser ${j}.`,
    sleevesFlat: (j: string) => `Sisas: montar las mangas en plano, ${j}; piquete simple delante, piquete doble detrás, parte alta de la manga sobre la costura del hombro.`,
    armholes: (j: string) => `Sisas: montar ${j}.`,
    sidesUnderarm: (j: string) => `Costados y bajo del brazo, en una sola costura del bajo del cuerpo al de la manga: ${j}.`,
    sides: (j: string) => `Costados: coser ${j}.`,
    inseam: (j: string) => `Entrepiernas: coser ${j}.`,
    crotch: (j: string) => `Tiro: coser ${j}, una pierna metida dentro de la otra, derecho con derecho.`,
    neckHood: (j: string) => `Escote: montar ${j}, centro de la capucha sobre el centro de la espalda.`,
    neck: (j: string) => `Escote: montar ${j}.`,
    waist: (j: string) => `Cintura: montar ${j}.`,
    zip: (j: string) => `Cremallera: pespuntearla entre las bandas, ${j}, y luego abrirla a medias.`,
    ends: (j: string) => `Extremos: cerrar el anillo cosiendo ${j}, con los extremos de la correa dentro de la costura.`,
    front: (j: string) => `Delantero: coser el anillo por todo el contorno, ${j}, piquetes enfrentados.`,
    back: (j: string) => `Espalda: coser el anillo por todo el contorno, ${j}, piquetes enfrentados.`,
    edges: {
      shoulder: "el hombro", side: "el costado", arm: "la sisa", neck: "el escote", hem: "el bajo", waist: "la cintura", cf: "el centro delantero", face: "el contorno de la cara",
      top: "la parte de arriba", bottom: "la parte de abajo", back: "el centro de la espalda", underFront: "el bajo del brazo", underBack: "el bajo del brazo", capFront: "la copa de la manga",
      capBack: "la copa de la manga", neckFront: "el escote", neckBack: "el escote", inseam: "la entrepierna", crotch: "el tiro",
    },
    edge: "el borde",
    of: (told: string) => (told.startsWith("el ") ? `del ${told.slice(3)}` : `de ${told}`),
    bare: (told: string) => told.replace(/^(el |la |los |las )/, ""),
    gathered: "un elástico, estirado al coser para fruncir la tela sobre él",
    elastic: "un elástico",
    straight: "una cinturilla recta",
    belt: (what: string, along: string) => `Cinturilla: colocar ${what} a lo largo ${along}.`,
    rib: (edges: string) => `Canalé: cerrar cada banda en anillo, doblarla por la mitad a lo largo y coserla ${edges} estirándola por igual, repartida en cuatro.`,
    bias: (edges: string) => `Bies: doblar la tira en cuatro, abrirla y coserla derecho con derecho ${edges}, volverla al revés y pespuntear.`,
    facing: (edges: string) => `Vista: unir las vistas entre sí, coserlas derecho con derecho ${edges}, piquetear el margen en las curvas, volver al revés y pespuntear.`,
    raw: (edges: string) => `Bordes crudos: sobrehilar o dejar sin acabar ${edges}.`,
    hems: (edges: string) => `Dobladillos: doblar dos veces el margen y pespuntear ${edges}.`,
    bothOf: (piece: string) => `las dos ${piece}`,
    clasp: (ends: string) => `Cierre: coser un corchete o un automático que una ${ends}.`,
    roundHemmed: (j: string) => `Contorno: coser ${j}, salvo los bordes con dobladillo, piquetes enfrentados.`,
    roundZip: (j: string) => `Contorno: coser ${j} por todo el contorno, piquetes enfrentados.`,
    roundOpening: (j: string, opening: string) => `Contorno: coser ${j} por todo el contorno, piquetes enfrentados, dejando una abertura de ${opening} en un borde recto.`,
    seam: "Costura",
    sew: (what: string, j: string) => `${what}: coser ${j}.`,
    turnZip: "Dar la vuelta al derecho por la cremallera abierta.",
    turnFill: "Dar la vuelta al derecho por la abertura, rellenar y luego cerrarla a punto escondido.",
    turnTopstitch: "Dar la vuelta al derecho por la abertura, cerrarla a punto escondido y luego pespuntear el contorno.",
    turn: "Dar la vuelta al derecho.",
    turnPress: "Dar la vuelta al derecho y planchar las costuras, con los márgenes hacia la espalda.",
    note: "Coser derecho con derecho, sobre la línea de costura (trazos), piquetes enfrentados. Los números remiten a las piezas del patrón.",
  },
  de: {
    self: (each: boolean, piece: string) => `${each ? "jedes" : "das Teil"} ${piece} mit sich selbst`,
    both: (piece: string) => `die beiden ${piece} zusammen`,
    to: (a: string, b: string) => `${a} an ${b}`,
    and: " und ",
    hood: (j: string) => `Kapuzenmitte verbinden: ${j} entlang der hinteren Naht, Knipsmarken aufeinander.`,
    shoulder: (j: string) => `Schultern nähen: ${j}.`,
    sleevesFlat: (j: string) => `Armlöcher: die Ärmel flach einsetzen, ${j}; einfache Knipsmarke vorne, doppelte hinten, Ärmelspitze auf der Schulternaht.`,
    armholes: (j: string) => `Armlöcher einsetzen: ${j}.`,
    sidesUnderarm: (j: string) => `Seiten und Unterarme in einer Naht, vom Saum bis zum Ärmelsaum: ${j}.`,
    sides: (j: string) => `Seiten nähen: ${j}.`,
    inseam: (j: string) => `Innere Beinnähte nähen: ${j}.`,
    crotch: (j: string) => `Schritt nähen: ${j}, ein Bein ins andere gesteckt, rechts auf rechts.`,
    neckHood: (j: string) => `Ausschnitt einsetzen: ${j}, Kapuzenmitte auf der hinteren Mitte.`,
    neck: (j: string) => `Ausschnitt einsetzen: ${j}.`,
    waist: (j: string) => `Taille einsetzen: ${j}.`,
    zip: (j: string) => `Reißverschluss: zwischen die Blenden steppen, ${j}, dann halb öffnen.`,
    ends: (j: string) => `Enden: den Ring schließen durch Nähen von ${j}, die Gurtenden in der Naht mitgefasst.`,
    front: (j: string) => `Vorderseite: den Ring rundherum nähen, ${j}, Knipsmarken aufeinander.`,
    back: (j: string) => `Rückseite: den Ring rundherum nähen, ${j}, Knipsmarken aufeinander.`,
    edges: {
      shoulder: "die Schulter", side: "die Seite", arm: "das Armloch", neck: "der Ausschnitt", hem: "der Saum", waist: "die Taille", cf: "die vordere Mitte", face: "die Gesichtsöffnung",
      top: "die Oberkante", bottom: "die Unterkante", back: "die hintere Mitte", underFront: "die Achsel", underBack: "die Achsel", capFront: "die Armkugel",
      capBack: "die Armkugel", neckFront: "der Ausschnitt", neckBack: "der Ausschnitt", inseam: "die innere Beinnaht", crotch: "der Schritt",
    },
    edge: "die Kante",
    of: (told: string) => `von ${told}`,
    bare: (told: string) => told.replace(/^the /, ""),
    gathered: "ein Gummiband, beim Nähen gedehnt, um den Stoff darauf einzukräuseln",
    elastic: "ein Gummiband",
    straight: "ein gerader Bund",
    belt: (what: string, along: string) => `Bund: ${what} anbringen, entlang: ${along.replace(/^von /, "")}.`,
    rib: (edges: string) => `Bündchen: jeden Streifen zum Ring schließen, längs zur Hälfte falten und gleichmäßig gedehnt annähen: ${edges}, in Vierteln verteilt.`,
    bias: (edges: string) => `Schrägband: Streifen vierfach falten, öffnen und rechts auf rechts annähen: ${edges}, nach links umschlagen und steppen.`,
    facing: (edges: string) => `Beleg: Belege zusammennähen, rechts auf rechts annähen: ${edges}, Zugabe in den Rundungen einschneiden, nach innen wenden und absteppen.`,
    raw: (edges: string) => `Offene Kanten: versäubern oder offen lassen: ${edges}.`,
    hems: (edges: string) => `Säume: Zugabe doppelt einschlagen und steppen: ${edges}.`,
    bothOf: (piece: string) => `die beiden ${piece}`,
    clasp: (ends: string) => `Verschluss: einen Haken oder Druckknopf annähen, der verbindet: ${ends}.`,
    roundHemmed: (j: string) => `Rund: ${j} nähen, außer den gesäumten Kanten, Knipsmarken aufeinander.`,
    roundZip: (j: string) => `Rund: ${j} rundherum nähen, Knipsmarken aufeinander.`,
    roundOpening: (j: string, opening: string) => `Rund: ${j} rundherum nähen, Knipsmarken aufeinander, mit einer Öffnung von ${opening} an einer geraden Kante.`,
    seam: "Naht",
    sew: (what: string, j: string) => `${what} nähen: ${j}.`,
    turnZip: "Durch den offenen Reißverschluss auf rechts wenden.",
    turnFill: "Durch die Öffnung auf rechts wenden, füllen, dann mit Matratzenstich schließen.",
    turnTopstitch: "Durch die Öffnung auf rechts wenden, mit Matratzenstich schließen, dann rundherum absteppen.",
    turn: "Auf rechts wenden.",
    turnPress: "Auf rechts wenden und die Nähte bügeln, Zugaben zum Rücken gelegt.",
    note: "Rechts auf rechts nähen, auf der Nahtlinie (gestrichelt), Knipsmarken aufeinander. Die Nummern verweisen auf die Teile des Schnittmusters.",
  },
});

/** The pieces a group of seams joins, told pair by pair: "Devant (1) à Dos (2)". */
function pairs(pattern: Pattern, seams: Seam[], numbers: Map<string, number>): string[] {
  const t = tr(L);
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
    if (a.id === b.id) out.push(t.self(a.quantity > 1, ref(a.name, na)));
    else if (na === nb) out.push(t.both(ref(a.name, na)));
    else out.push(t.to(ref(a.name, na), ref(b.name, nb)));
  }
  return out;
}

const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")}${tr(L).and}${items[items.length - 1]}`);
/** Pairs of pieces, one after the other: "Devant (1) à Manche (3) ; Dos (2) à Manche (3)". */
const joined = (items: string[]) => items.join(tr(L) === L.fr ? " ; " : "; ");

interface Group {
  /** Seam kinds (ids without their side and number). */
  kinds: string[];
  /** The step, from the pieces it joins. */
  text: (joined: string, all: Seam[]) => string;
}

/** The kinds of seams of a worn garment, in the order they are sewn. */
const WORN: Group[] = [
  { kinds: ["hood"], text: (j) => tr(L).hood(j) },
  { kinds: ["shoulder"], text: (j) => tr(L).shoulder(j) },
  { kinds: ["armFront", "armBack", "arm"], text: (j, all) => (all.some((s) => kindOf(s) !== "arm") ? tr(L).sleevesFlat(j) : tr(L).armholes(j)) },
  { kinds: ["side", "underarm", "outseam"], text: (j, all) => (all.some((s) => kindOf(s) === "underarm") ? tr(L).sidesUnderarm(j) : tr(L).sides(j)) },
  { kinds: ["inseam"], text: (j) => tr(L).inseam(j) },
  { kinds: ["crotch", "crotchFront", "crotchBack", "rise"], text: (j) => tr(L).crotch(j) },
  { kinds: ["neckFront", "neckBack", "neck"], text: (j, all) => (all.some((s) => kindOf(s) !== "neck") ? tr(L).neckHood(j) : tr(L).neck(j)) },
  { kinds: ["waist", "waistband"], text: (j) => tr(L).waist(j) },
];

/** The kinds of seams of a thing that stands by itself (a bag, a cushion), in the order they are sewn. */
const ALONE: Group[] = [
  { kinds: ["zip"], text: (j) => tr(L).zip(j) },
  { kinds: ["endLow", "endHigh"], text: (j) => tr(L).ends(j) },
  { kinds: ["gussetFront", "bandFront"], text: (j) => tr(L).front(j) },
  { kinds: ["gussetBack", "bandBack"], text: (j) => tr(L).back(j) },
];

/** A seam's kind: its id without its side ("shoulder+") or its number (a drawn pattern's "shoulder·2"). */
const kindOf = (s: Seam) => s.id.replace(/·\d+$/, "").replace(/[+-]$/, "");
const edgeBase = (id: string) => id.replace(/[+-]$/, "");
const edgeName = (id: string) => tr(L).edges[edgeBase(id)] ?? tr(L).edge;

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
export function assemblySteps(pattern: Pattern, units: Units = "cm", finishes?: readonly Finish[]): string[] {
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
  const t = tr(L);
  const finishing: string[] = [];
  for (const band of pattern.bands ?? []) {
    const edges = band.edges.map((e) => ({ piece: pattern.pieces.find((p) => p.id === e.piece)!, edge: e.edge })).filter((e) => e.piece);
    if (!edges.length) continue;
    const what = band.stretch < 0 ? t.gathered : band.stretch > 0 ? t.elastic : t.straight;
    finishing.push(t.belt(what, t.of(edgesTold(pattern, edges, numbers))));
  }
  // Each free edge as it is finished (finish.ts): a hem, a rib band, a bias, a facing, or left raw.
  const finishKind = new Map<string, FinishKind>();
  for (const { ring, kind } of finishesOf(pattern, finishes)) for (const e of ring.edges) finishKind.set(`${e.piece}/${e.edge}`, kind);
  for (const kind of ["rib", "facing", "bias", "hem", "raw"] as const) {
    const edges = free.filter((e) => !banded.has(`${e.piece.id}/${e.edge}`) && (finishKind.get(`${e.piece.id}/${e.edge}`) ?? (e.allowance === "hem" ? "hem" : "bias")) === kind);
    if (edges.length) finishing.push((kind === "hem" ? t.hems : t[kind])(edgesTold(pattern, edges, numbers)));
  }
  for (const c of pattern.clasps ?? []) {
    const a = pattern.pieces.find((p) => p.id === c.a.piece), b = pattern.pieces.find((p) => p.id === c.b.piece);
    if (!a || !b) continue;
    const ends = a.name === b.name ? t.bothOf(ref(a.name, numbers.get(a.name))) : t.to(ref(a.name, numbers.get(a.name)), ref(b.name, numbers.get(b.name)));
    finishing.push(t.clasp(ends));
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
    steps.push(hemmed ? t.roundHemmed(j) : hasZip ? t.roundZip(j) : t.roundOpening(j, opening));
  } else {
    const kinds = [...new Set(rest.map(kindOf))];
    for (const kind of kinds) {
      const seams = rest.filter((s) => kindOf(s) === kind);
      const name = t.edges[kind];
      const bare = name && t.bare(name);
      steps.push(t.sew(bare ? bare[0].toUpperCase() + bare.slice(1) : t.seam, joined(pairs(pattern, seams, numbers))));
    }
  }

  if (!alone) steps.push(...finishing);

  if (alone && pattern.seams.length) {
    const filled = (pattern.sim?.stuffing ?? 0) > 0;
    steps.push(
      hasZip ? t.turnZip : rest.length && filled ? t.turnFill : rest.length && free.length === 0 ? t.turnTopstitch : t.turn,
    );
  } else if (pattern.seams.length) steps.push(t.turnPress);
  return steps.map((s, i) => `${i + 1}. ${s}`);
}

/** What every step takes for granted, said once above them (in the language of the page). */
export const assemblyNote = () => tr(L).note;
