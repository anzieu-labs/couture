import { openingLength, turningOpening } from "./opening";
import { finishesOf, withoutFinishBands, type Finish, type FinishKind } from "./finish";
import { messages, plural, tr } from "../i18n";
import { term } from "../i18n/terms";
import { noteLength, type Units } from "../units";
import { isRow, rowLength, rowPoints, zipSeam, type Row } from "./fastener";
import { gathered } from "./shaping";
import { isDoubled, standsAlone, type Pattern, type Piece, type Seam } from "./types";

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
    yoke: (j: string) => `Empiècement : prendre le haut du dos entre les deux empiècements, endroit contre endroit, ${j}, les rabattre vers le haut et surpiquer.`,
    shoulder: (j: string) => `Épaules : coudre ${j}.`,
    cuffs: (j: string) => `Poignets : entoiler un poignet sur deux, les assembler par paires endroit contre endroit sur les bouts et le bas, retourner et repasser ; coudre la couche entoilée sur l'endroit de la manche froncée, ${j}, puis rabattre l'autre sur l'envers et piquer tout autour.`,
    collar: (j: string) => `Col : entoiler un col et un pied de col sur deux ; coudre les deux cols endroit contre endroit sur les pointes et le bord extérieur, dégarnir les angles, retourner et surpiquer ; le prendre entre les deux pieds de col, ${j}, milieu sur milieu, puis retourner.`,
    stand: (j: string) => `Encolure : coudre la couche entoilée du pied de col à l'encolure, ${j}, milieu dos et coutures d'épaule en face des crans ; rabattre l'autre couche sur la couture et piquer tout autour.`,
    eachOf: (piece: string) => `chaque ${piece}`,
    otherEnd: "l'autre bout",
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
    gussetFront: (j: string) => `Soufflet : le coudre au devant, d'un haut à l'autre, ${j}, crans face à face ; cranter la marge du soufflet aux coins du fond.`,
    gussetBack: (j: string) => `Dos : coudre l'autre bord du soufflet au dos de la même façon, ${j}.`,
    handles: (j: string) => `Anses : glisser chaque bout sous l'ourlet du haut, sur l'envers, ${j}, l'anse bien à plat, et le fixer par un carré piqué en croix.`,
    darts: (pieces: string) => `Pinces : piquer les pinces de ${pieces}, du bord jusqu'à la pointe, crans face à face ; nouer les fils à la pointe et coucher chaque pince au fer dans le sens de sa flèche.`,
    pleats: (pieces: string, down: boolean) => `Plis : sur ${pieces}, plier chaque pli en amenant le trait plein sur le trait en tirets, dans le sens de la flèche, et le bâtir dans la marge${down ? " ; piquer ceux qui sont barrés d'un trait, du bord jusqu'à ce trait" : ""}.`,
    gathers: (list: string) => `Fronces : passer deux fils de fronce dans la marge entre les crans, puis froncer ${list}, avant de coudre ces bords.`,
    pockets: (list: string) => `Poches : remplier deux fois le haut et le piquer, replier les autres marges sur l'envers, puis piquer ${list} sur trois côtés, le haut ouvert, avec un point d'arrêt à chaque coin.`,
    pocketOn: (pocket: string, piece: string) => `${pocket} sur ${piece}`,
    gatherOn: (piece: string, from: string, to: string) => `${piece} de ${from} à ${to}`,
    edges: {
      shoulder: "l'épaule", side: "le côté", arm: "l'emmanchure", neck: "l'encolure", hem: "le bas", waist: "la taille", cf: "le bord devant", yoke: "l'empiècement", slit: "la fente de manche", face: "le tour du visage",
      top: "le haut", mouth: "le haut", inner: "le bord long", outer: "le bord long", bottom: "le bas", back: "le milieu dos", underFront: "le dessous de bras", underBack: "le dessous de bras", capFront: "la tête de manche",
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
    rib: (edges: string) => `Bord-côte : fermer chaque bande en anneau, la plier en deux sur la longueur, puis la coudre sur ${edges} en l'étirant régulièrement, crans répartis en quatre.`,
    bias: (edges: string) => `Biais : plier la bande en quatre, l'ouvrir et la coudre endroit contre endroit sur ${edges}, la rabattre sur l'envers et piquer.`,
    facing: (edges: string) => `Parementure : assembler les parementures entre elles, les coudre endroit contre endroit sur ${edges}, cranter la marge dans les courbes, retourner sur l'envers et surpiquer.`,
    raw: (edges: string) => `Bords francs : surfiler ou laisser brut ${edges}.`,
    hems: (edges: string) => `Ourlets : remplier deux fois la marge et piquer ${edges}.`,
    bothOf: (piece: string) => `les deux ${piece}`,
    clasp: (ends: string) => `Fermoir : coudre une agrafe ou une pression qui joint ${ends}.`,
    other: (piece: string) => `l'autre ${piece}`,
    zipSeam: (length: string, along: string) => `Fermeture à glissière : poser une fermeture de ${length} dans ${along}, du haut jusqu'au cran d'arrêt, avant de fermer le reste de la couture.`,
    zipFree: (length: string, on: string, under: string) => `Fermeture à glissière : poser une fermeture de ${length} entre ${on} et ${under}, endroit contre endroit, aux repères.`,
    buttons: (n: number, length: string, size: string, on: string, under: string) => `Boutonnières : faire ${n} ${plural(n, "boutonnière", "boutonnières")} de ${length} sur ${on} aux repères, puis coudre ${n} ${plural(n, "bouton", "boutons")} de ${size} sur ${under}, en face.`,
    snaps: (n: number, size: string, on: string, under: string) => `Pressions : coudre ${n} ${plural(n, "pression", "pressions")} de ${size} aux repères, la partie mâle sur ${on}, la partie femelle sur ${under}.`,
    roundHemmed: (j: string) => `Tour : coudre ${j}, sauf les bords ourlés, crans face à face.`,
    roundZip: (j: string) => `Tour : coudre ${j} tout autour, crans face à face.`,
    roundOpening: (j: string, opening: string) => `Tour : coudre ${j} tout autour, crans face à face, en laissant ouverte, entre ses deux crans, l'ouverture de ${opening} tracée sur le patron.`,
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
    yoke: (j: string) => `Yoke: catch the top of the back between the two yokes, right sides together, ${j}, turn them up and topstitch.`,
    shoulder: (j: string) => `Shoulders: sew ${j}.`,
    cuffs: (j: string) => `Cuffs: interface one cuff out of two, sew them in pairs right sides together along the ends and the bottom, turn and press; sew the interfaced layer to the right side of the gathered sleeve, ${j}, then fold the other one over to the wrong side and stitch all round.`,
    collar: (j: string) => `Collar: interface one collar and one collar stand out of two; sew the two collars right sides together along the points and the outer edge, trim the corners, turn and topstitch; catch it between the two stands, ${j}, centre on centre, then turn.`,
    stand: (j: string) => `Neckline: sew the interfaced layer of the stand to the neckline, ${j}, centre back and shoulder seams on the notches; fold the other layer over the seam and stitch all round.`,
    eachOf: (piece: string) => `each ${piece}`,
    otherEnd: "its other end",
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
    gussetFront: (j: string) => `Gusset: sew it to the front, from one top to the other, ${j}, notches matched; clip the gusset's allowance at the bottom corners.`,
    gussetBack: (j: string) => `Back: sew the other edge of the gusset to the back the same way, ${j}.`,
    handles: (j: string) => `Handles: slip each end under the top hem, on the wrong side, ${j}, the handle lying flat, and stitch it down with a box and a cross.`,
    darts: (pieces: string) => `Darts: stitch the darts of ${pieces}, from the edge to the point, notches matched; tie the threads at the point and press each dart the way of its arrow.`,
    pleats: (pieces: string, down: boolean) => `Pleats: on ${pieces}, fold each pleat by bringing the solid line onto the dashed one, the way of the arrow, and baste it in the allowance${down ? "; stitch down those crossed by a line, from the edge to that line" : ""}.`,
    gathers: (list: string) => `Gathers: run two gathering threads in the allowance between the notches, then gather ${list}, before sewing those edges.`,
    pockets: (list: string) => `Pockets: turn the top under twice and stitch it, fold the other allowances to the wrong side, then stitch ${list} on three sides, the top left open, backstitching at each corner.`,
    pocketOn: (pocket: string, piece: string) => `${pocket} on ${piece}`,
    gatherOn: (piece: string, from: string, to: string) => `${piece} from ${from} to ${to}`,
    edges: {
      shoulder: "the shoulder", side: "the side", arm: "the armhole", neck: "the neckline", hem: "the hem", waist: "the waist", cf: "the front edge", yoke: "the yoke", slit: "the sleeve slit", face: "the face opening",
      top: "the top", mouth: "the top", inner: "the long edge", outer: "the long edge", bottom: "the bottom", back: "the centre back", underFront: "the underarm", underBack: "the underarm", capFront: "the sleeve cap",
      capBack: "the sleeve cap", neckFront: "the neckline", neckBack: "the neckline", inseam: "the inseam", crotch: "the crotch",
    },
    edge: "the edge",
    of: (told: string) => `of ${told}`,
    bare: (told: string) => told.replace(/^the /, ""),
    gathered: "an elastic, stretched while sewing to gather the fabric onto it",
    elastic: "an elastic",
    straight: "a straight waistband",
    belt: (what: string, along: string) => `Belt: put ${what} all along ${along.replace(/^of /, "")}.`,
    rib: (edges: string) => `Rib band: close each band into a ring, fold it in half lengthwise, then sew it to ${edges}, stretching it evenly, matched in quarters.`,
    bias: (edges: string) => `Bias binding: fold the strip in four, open it and sew it right sides together to ${edges}, fold it over to the wrong side and stitch.`,
    facing: (edges: string) => `Facing: join the facings together, sew them right sides together to ${edges}, clip the allowance in the curves, turn to the inside and topstitch.`,
    raw: (edges: string) => `Raw edges: overlock or leave raw ${edges}.`,
    hems: (edges: string) => `Hems: turn the allowance under twice and stitch ${edges}.`,
    bothOf: (piece: string) => `the two ${piece}`,
    clasp: (ends: string) => `Clasp: sew a hook or a snap that joins ${ends}.`,
    other: (piece: string) => `the other ${piece}`,
    zipSeam: (length: string, along: string) => `Zip: set a ${length} zip in ${along}, from the top down to the stop notch, before closing the rest of the seam.`,
    zipFree: (length: string, on: string, under: string) => `Zip: set a ${length} zip between ${on} and ${under}, right sides together, at the marks.`,
    buttons: (n: number, length: string, size: string, on: string, under: string) => `Buttonholes: make ${n} ${plural(n, "buttonhole", "buttonholes")} of ${length} on ${on} at the marks, then sew ${n} ${size} ${plural(n, "button", "buttons")} on ${under}, facing them.`,
    snaps: (n: number, size: string, on: string, under: string) => `Snaps: sew ${n} ${size} ${plural(n, "snap", "snaps")} at the marks, the stud on ${on}, the socket on ${under}.`,
    roundHemmed: (j: string) => `Round: sew ${j}, except the hemmed edges, notches matched.`,
    roundZip: (j: string) => `Round: sew ${j} all the way round, notches matched.`,
    roundOpening: (j: string, opening: string) => `Round: sew ${j} all the way round, notches matched, leaving open, between its two notches, the ${opening} opening drawn on the pattern.`,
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
    yoke: (j: string) => `Canesú: coger la parte alta de la espalda entre los dos canesúes, derecho con derecho, ${j}, volverlos hacia arriba y pespuntear.`,
    shoulder: (j: string) => `Hombros: coser ${j}.`,
    cuffs: (j: string) => `Puños: entretelar un puño de cada dos, unirlos por pares derecho con derecho por los extremos y la parte de abajo, dar la vuelta y planchar; coser la capa entretelada al derecho de la manga fruncida, ${j}, luego doblar la otra sobre el revés y pespuntear todo alrededor.`,
    collar: (j: string) => `Cuello: entretelar un cuello y un pie de cuello de cada dos; coser los dos cuellos derecho con derecho por las puntas y el borde exterior, recortar las esquinas, dar la vuelta y pespuntear; cogerlo entre los dos pies de cuello, ${j}, centro sobre centro, y dar la vuelta.`,
    stand: (j: string) => `Escote: coser la capa entretelada del pie de cuello al escote, ${j}, centro de la espalda y costuras de hombro sobre los piquetes; doblar la otra capa sobre la costura y pespuntear todo alrededor.`,
    eachOf: (piece: string) => `cada ${piece}`,
    otherEnd: "el otro extremo",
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
    gussetFront: (j: string) => `Fuelle: coserlo al delantero, de un extremo de arriba al otro, ${j}, piquetes enfrentados; piquetear el margen del fuelle en las esquinas del fondo.`,
    gussetBack: (j: string) => `Espalda: coser el otro borde del fuelle a la espalda del mismo modo, ${j}.`,
    handles: (j: string) => `Asas: meter cada extremo bajo el dobladillo de arriba, por el revés, ${j}, el asa bien plana, y fijarlo con un cuadrado pespunteado en cruz.`,
    darts: (pieces: string) => `Pinzas: pespuntear las pinzas de ${pieces}, del borde hasta la punta, piquetes enfrentados; anudar los hilos en la punta y planchar cada pinza en el sentido de su flecha.`,
    pleats: (pieces: string, down: boolean) => `Pliegues: en ${pieces}, doblar cada pliegue llevando la línea continua sobre la discontinua, en el sentido de la flecha, e hilvanarlo en el margen${down ? "; pespuntear los que cruza una línea, del borde hasta esa línea" : ""}.`,
    gathers: (list: string) => `Frunces: pasar dos hilos de fruncir en el margen entre los piquetes y fruncir ${list}, antes de coser esos bordes.`,
    pockets: (list: string) => `Bolsillos: doblar dos veces la parte de arriba y pespuntearla, doblar los otros márgenes hacia el revés y pespuntear ${list} por tres lados, con la parte de arriba abierta, rematando en cada esquina.`,
    pocketOn: (pocket: string, piece: string) => `${pocket} sobre ${piece}`,
    gatherOn: (piece: string, from: string, to: string) => `${piece} de ${from} a ${to}`,
    edges: {
      shoulder: "el hombro", side: "el costado", arm: "la sisa", neck: "el escote", hem: "el bajo", waist: "la cintura", cf: "el borde delantero", yoke: "el canesú", slit: "la abertura de manga", face: "el contorno de la cara",
      top: "la parte de arriba", mouth: "la parte de arriba", inner: "el borde largo", outer: "el borde largo", bottom: "la parte de abajo", back: "el centro de la espalda", underFront: "el bajo del brazo", underBack: "el bajo del brazo", capFront: "la copa de la manga",
      capBack: "la copa de la manga", neckFront: "el escote", neckBack: "el escote", inseam: "la entrepierna", crotch: "el tiro",
    },
    edge: "el borde",
    of: (told: string) => (told.startsWith("el ") ? `del ${told.slice(3)}` : `de ${told}`),
    bare: (told: string) => told.replace(/^(el |la |los |las )/, ""),
    gathered: "un elástico, estirado al coser para fruncir la tela sobre él",
    elastic: "un elástico",
    straight: "una cinturilla recta",
    belt: (what: string, along: string) => `Cinturilla: colocar ${what} a lo largo ${along}.`,
    rib: (edges: string) => `Canalé: cerrar cada banda en anillo, doblarla por la mitad a lo largo y coserla sobre ${edges} estirándola por igual, repartida en cuatro.`,
    bias: (edges: string) => `Bies: doblar la tira en cuatro, abrirla y coserla derecho con derecho sobre ${edges}, volverla al revés y pespuntear.`,
    facing: (edges: string) => `Vista: unir las vistas entre sí, coserlas derecho con derecho sobre ${edges}, piquetear el margen en las curvas, volver al revés y pespuntear.`,
    raw: (edges: string) => `Bordes crudos: sobrehilar o dejar sin acabar ${edges}.`,
    hems: (edges: string) => `Dobladillos: doblar dos veces el margen y pespuntear ${edges}.`,
    bothOf: (piece: string) => `las dos ${piece}`,
    clasp: (ends: string) => `Cierre: coser un corchete o un automático que una ${ends}.`,
    other: (piece: string) => `la otra ${piece}`,
    zipSeam: (length: string, along: string) => `Cremallera: coser una cremallera de ${length} en ${along}, de arriba hasta el piquete de tope, antes de cerrar el resto de la costura.`,
    zipFree: (length: string, on: string, under: string) => `Cremallera: coser una cremallera de ${length} entre ${on} y ${under}, derecho con derecho, en las marcas.`,
    buttons: (n: number, length: string, size: string, on: string, under: string) => `Ojales: hacer ${n} ${plural(n, "ojal", "ojales")} de ${length} en ${on} en las marcas, y luego coser ${n} ${plural(n, "botón", "botones")} de ${size} en ${under}, enfrente.`,
    snaps: (n: number, size: string, on: string, under: string) => `Automáticos: coser ${n} ${plural(n, "automático", "automáticos")} de ${size} en las marcas, la parte macho en ${on}, la hembra en ${under}.`,
    roundHemmed: (j: string) => `Contorno: coser ${j}, salvo los bordes con dobladillo, piquetes enfrentados.`,
    roundZip: (j: string) => `Contorno: coser ${j} por todo el contorno, piquetes enfrentados.`,
    roundOpening: (j: string, opening: string) => `Contorno: coser ${j} por todo el contorno, piquetes enfrentados, dejando abierta, entre sus dos piquetes, la abertura de ${opening} trazada en el patrón.`,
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
    yoke: (j: string) => `Passe: die Oberkante des Rückenteils zwischen die beiden Passen fassen, rechts auf rechts, ${j}, nach oben klappen und absteppen.`,
    shoulder: (j: string) => `Schultern nähen: ${j}.`,
    cuffs: (j: string) => `Manschetten: jede zweite Manschette mit Einlage bebügeln, paarweise rechts auf rechts an den Enden und der Unterkante zusammennähen, wenden und bügeln; die verstärkte Lage auf die rechte Seite des gekräuselten Ärmels nähen, ${j}, dann die andere nach links umlegen und rundherum absteppen.`,
    collar: (j: string) => `Kragen: je einen Kragen und einen Kragensteg mit Einlage bebügeln; die beiden Kragen rechts auf rechts an den Spitzen und der Außenkante zusammennähen, Ecken zurückschneiden, wenden und absteppen; zwischen die beiden Kragenstege fassen, ${j}, Mitte auf Mitte, dann wenden.`,
    stand: (j: string) => `Ausschnitt: die verstärkte Lage des Kragenstegs an den Ausschnitt nähen, ${j}, hintere Mitte und Schulternähte auf den Knipsmarken; die andere Lage über die Naht legen und rundherum absteppen.`,
    eachOf: (piece: string) => `jedes ${piece}`,
    otherEnd: "das andere Ende",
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
    gussetFront: (j: string) => `Seitenstreifen: an das Vorderteil nähen, von einer Oberkante zur anderen, ${j}, Knipsmarken aufeinander; die Zugabe des Seitenstreifens an den Bodenecken einschneiden.`,
    gussetBack: (j: string) => `Rückseite: die andere Kante des Seitenstreifens ebenso an das Rückenteil nähen, ${j}.`,
    handles: (j: string) => `Henkel: jedes Ende auf der linken Seite unter den oberen Saum schieben, ${j}, den Henkel flach, und mit einem Quadrat mit Kreuz feststeppen.`,
    darts: (pieces: string) => `Abnäher: die Abnäher von ${pieces} von der Kante bis zur Spitze steppen, Knipsmarken aufeinander; die Fäden an der Spitze verknoten und jeden Abnäher in Pfeilrichtung bügeln.`,
    pleats: (pieces: string, down: boolean) => `Falten: an ${pieces} jede Falte legen, die durchgezogene Linie auf die gestrichelte, in Pfeilrichtung, und in der Zugabe heften${down ? "; die mit einem Querstrich bis zu diesem Strich absteppen" : ""}.`,
    gathers: (list: string) => `Kräuseln: zwei Reihfäden in der Zugabe zwischen den Knipsmarken einziehen, dann ${list} einkräuseln, bevor diese Kanten genäht werden.`,
    pockets: (list: string) => `Taschen: die Oberkante doppelt einschlagen und steppen, die übrigen Zugaben nach links umlegen, dann ${list} an drei Seiten aufsteppen, oben offen, Ecken verriegeln.`,
    pocketOn: (pocket: string, piece: string) => `${pocket} auf ${piece}`,
    gatherOn: (piece: string, from: string, to: string) => `${piece} von ${from} auf ${to}`,
    edges: {
      shoulder: "die Schulter", side: "die Seite", arm: "das Armloch", neck: "der Ausschnitt", hem: "der Saum", waist: "die Taille", cf: "die Vorderkante", yoke: "die Passe", slit: "der Ärmelschlitz", face: "die Gesichtsöffnung",
      top: "die Oberkante", mouth: "die Oberkante", inner: "die Längskante", outer: "die Längskante", bottom: "die Unterkante", back: "die hintere Mitte", underFront: "die Achsel", underBack: "die Achsel", capFront: "die Armkugel",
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
    other: (piece: string) => `das andere ${piece}`,
    zipSeam: (length: string, along: string) => `Reißverschluss: einen ${length} langen Reißverschluss in ${along} einnähen, von oben bis zur Endknipsmarke, bevor der Rest der Naht geschlossen wird.`,
    zipFree: (length: string, on: string, under: string) => `Reißverschluss: einen ${length} langen Reißverschluss zwischen ${on} und ${under} einnähen, rechts auf rechts, an den Markierungen.`,
    buttons: (n: number, length: string, size: string, on: string, under: string) => `Knopflöcher: ${n} ${plural(n, "Knopfloch", "Knopflöcher")} von ${length} in ${on} an den Markierungen arbeiten, dann ${n} ${plural(n, "Knopf", "Knöpfe")} von ${size} auf ${under} gegenüber annähen.`,
    snaps: (n: number, size: string, on: string, under: string) => `Druckknöpfe: ${n} ${plural(n, "Druckknopf", "Druckknöpfe")} von ${size} an den Markierungen annähen, das Oberteil auf ${on}, das Unterteil auf ${under}.`,
    roundHemmed: (j: string) => `Rund: ${j} nähen, außer den gesäumten Kanten, Knipsmarken aufeinander.`,
    roundZip: (j: string) => `Rund: ${j} rundherum nähen, Knipsmarken aufeinander.`,
    roundOpening: (j: string, opening: string) => `Rund: ${j} rundherum nähen, Knipsmarken aufeinander, dabei die auf dem Schnitt eingezeichnete Öffnung von ${opening} zwischen ihren zwei Knipsen offen lassen.`,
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
  // A shirt's (shirt.ts): its yoke before the shoulders, its cuffs and its collar once the body is closed.
  { kinds: ["yoke"], text: (j) => tr(L).yoke(j) },
  { kinds: ["shoulder"], text: (j) => tr(L).shoulder(j) },
  { kinds: ["armFront", "armBack", "armYoke", "arm"], text: (j, all) => (all.some((s) => kindOf(s) !== "arm") ? tr(L).sleevesFlat(j) : tr(L).armholes(j)) },
  { kinds: ["side", "underarm", "outseam"], text: (j, all) => (all.some((s) => kindOf(s) === "underarm") ? tr(L).sidesUnderarm(j) : tr(L).sides(j)) },
  { kinds: ["inseam"], text: (j) => tr(L).inseam(j) },
  { kinds: ["crotch", "crotchFront", "crotchBack", "rise"], text: (j) => tr(L).crotch(j) },
  { kinds: ["neckFront", "neckBack", "neck"], text: (j, all) => (all.some((s) => kindOf(s) !== "neck") ? tr(L).neckHood(j) : tr(L).neck(j)) },
  { kinds: ["collar"], text: (j) => tr(L).collar(j) },
  { kinds: ["standFront", "standBack"], text: (j) => tr(L).stand(j) },
  { kinds: ["cuffFront", "cuffBack"], text: (j) => tr(L).cuffs(j) },
  { kinds: ["waist", "waistband"], text: (j) => tr(L).waist(j) },
];

/** The kinds of seams of a thing that stands by itself (a bag, a cushion), in the order they are sewn. */
const ALONE: Group[] = [
  { kinds: ["zip"], text: (j) => tr(L).zip(j) },
  { kinds: ["endLow", "endHigh"], text: (j) => tr(L).ends(j) },
  { kinds: ["gussetFront", "bandFront"], text: (j) => tr(L).front(j) },
  { kinds: ["gussetBack", "bandBack"], text: (j) => tr(L).back(j) },
  // A tote's (tote.ts): the gusset round the front, then the back, then the handles into the top.
  { kinds: ["bottomFront", "sideFront"], text: (j) => tr(L).gussetFront(j) },
  { kinds: ["bottomBack", "sideBack"], text: (j) => tr(L).gussetBack(j) },
  { kinds: ["handleFront", "handleBack"], text: (j) => tr(L).handles(j) },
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
  return assembly(pattern, units, finishes).steps;
}

/**
 * The steps that sew seams, in order (the "Monter pas à pas" of the 2D editor): the number of
 * each among all the steps (from 0), and the seams it sews.
 */
export function seamStages(pattern: Pattern, units: Units = "cm", finishes?: readonly Finish[]): { step: number; text: string; seams: Seam[] }[] {
  const { steps, stages } = assembly(pattern, units, finishes);
  return stages.map((s) => ({ ...s, text: steps[s.step] }));
}

function assembly(withBands: Pattern, units: Units, finishes?: readonly Finish[]): { steps: string[]; stages: { step: number; seams: Seam[] }[] } {
  // A rib band sewn on as a piece (finish.ts withRibBands) is told as the finish it is.
  const pattern = withoutFinishBands(withBands);
  const stages: { step: number; seams: Seam[] }[] = [];
  const numbers = pieceNumbers(pattern);
  const alone = standsAlone(pattern.kind);
  const groups = alone ? ALONE : WORN;
  // The edges no seam joins: under a belt, finished, or hemmed.
  const sewn = new Set(pattern.seams.flatMap((s) => [`${s.a.piece}/${s.a.edge}`, `${s.b.piece}/${s.b.edge}`]));
  const banded = new Set((pattern.bands ?? []).flatMap((b) => b.edges.map((e) => `${e.piece}/${e.edge}`)));
  // A piece cut twice for the simulation (the two sleeves) is told once.
  const seenNames = new Set<string>();
  const once = pattern.pieces.filter((p) => !seenNames.has(p.name) && seenNames.add(p.name));
  // A patch pocket's edges are told in its own step (shapingSteps), a collar's or a cuff's in the one that puts it on.
  const free = once.filter((p) => !p.patch && !isDoubled(p.zone)).flatMap((piece) =>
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
  // A collar's stand goes on over the finished edges of the fronts, a cuff over the slit of its sleeve: these come before.
  const early: Record<string, string> = { cf: "collar", slit: "cuffFront" };
  const before = new Map<string, string[]>();
  for (const kind of ["rib", "facing", "bias", "hem", "raw"] as const) {
    const edges = free.filter((e) => !banded.has(`${e.piece.id}/${e.edge}`) && (finishKind.get(`${e.piece.id}/${e.edge}`) ?? (e.allowance === "hem" ? "hem" : "bias")) === kind);
    const told = (some: typeof edges) => (kind === "hem" ? t.hems : t[kind])(edgesTold(pattern, some, numbers));
    const over = (e: (typeof edges)[number]) => {
      const seam = early[edgeBase(e.edge)];
      return seam && pattern.seams.some((s) => kindOf(s) === seam) ? seam : null;
    };
    for (const seam of new Set(edges.map(over))) {
      const some = edges.filter((e) => over(e) === seam);
      if (seam) before.set(seam, [...(before.get(seam) ?? []), told(some)]);
      else finishing.push(told(some));
    }
  }
  // The closures: a zip between free edges before they are finished; buttons, snaps and clasps once they are.
  const rows = (pattern.clasps ?? []).filter(isRow);
  const sides = (c: Row) => {
    const a = pattern.pieces.find((p) => p.id === c.a.piece)!, b = pattern.pieces.find((p) => p.id === c.b.piece)!;
    const on = ref(a.name, numbers.get(a.name)), under = ref(b.name, numbers.get(b.name));
    // Closed on itself (a cuff, a collar's stand): from one end to the other, on each of its twins.
    if (a.id === b.id) return { on: a.quantity > 2 ? t.eachOf(on) : on, under: t.otherEnd };
    return { on, under: a.name === b.name ? t.other(under) : under };
  };
  const length = (c: Row) => noteLength(rowLength(pattern, c.a, c.row.to.a), units, 0);
  for (const c of rows.filter((c) => c.row.kind === "zip" && !zipSeam(pattern, c))) {
    const { on, under } = sides(c);
    finishing.unshift(t.zipFree(length(c), on, under));
  }
  const told = new Set<string>();
  for (const c of pattern.clasps ?? []) {
    const a = pattern.pieces.find((p) => p.id === c.a.piece), b = pattern.pieces.find((p) => p.id === c.b.piece);
    if (!a || !b || (isRow(c) && c.row.kind === "zip")) continue;
    if (isRow(c)) {
      const { on, under } = sides(c), n = rowPoints(pattern, c).length, size = noteLength(c.row.size, units);
      const line = c.row.kind === "button" ? t.buttons(n, noteLength(c.row.size + 0.3, units), size, on, under) : t.snaps(n, size, on, under);
      // The two cuffs' are told once.
      if (a.id !== b.id || !told.has(line)) finishing.push(line);
      told.add(line);
      continue;
    }
    const ends = a.name === b.name ? t.bothOf(ref(a.name, numbers.get(a.name))) : t.to(ref(a.name, numbers.get(a.name)), ref(b.name, numbers.get(b.name)));
    finishing.push(t.clasp(ends));
  }
  // A zip put in a seam goes in before the seam is closed: the step before the one that sews it.
  const zipsIn = (seams: Seam[]) =>
    rows.filter((c) => c.row.kind === "zip" && seams.includes(zipSeam(pattern, c)!)).map((c) => {
      const piece = pattern.pieces.find((p) => p.id === c.a.piece)!;
      return t.zipSeam(length(c), edgesTold(pattern, [{ piece, edge: c.a.edge }], numbers));
    });

  // Darts, pleats and gathers: made on the pieces before they are sewn together.
  const shaping = shapingSteps(pattern, numbers, units);

  // A thing sewn shut has its open edges hemmed before it is closed; a garment is finished last.
  const steps: string[] = alone ? [...shaping, ...finishing] : [...shaping];
  const done = new Set<Seam>();
  for (const g of groups) {
    const seams = pattern.seams.filter((s) => g.kinds.includes(kindOf(s)));
    if (!seams.length) continue;
    seams.forEach((s) => done.add(s));
    steps.push(...g.kinds.flatMap((k) => before.get(k) ?? []), ...zipsIn(seams), g.text(joined(pairs(pattern, seams, numbers)), seams));
    stages.push({ step: steps.length - 1, seams });
  }

  // What is left: a thing sewn shut is sewn all round at once; a garment's other seams, kind by kind.
  const rest = pattern.seams.filter((s) => !done.has(s));
  const hasZip = pattern.seams.some((s) => kindOf(s) === "zip");
  // The opening drawn on the pattern (opening.ts), as long as it is drawn.
  const opening = noteLength(turningOpening(pattern, units)?.length ?? openingLength(units), units, 0);
  if (alone && rest.length) {
    const j = joined(pairs(pattern, rest, numbers));
    steps.push(...zipsIn(rest));
    const hemmed = free.some((e) => !banded.has(`${e.piece.id}/${e.edge}`));
    steps.push(hemmed ? t.roundHemmed(j) : hasZip ? t.roundZip(j) : t.roundOpening(j, opening));
    stages.push({ step: steps.length - 1, seams: rest });
  } else {
    const kinds = [...new Set(rest.map(kindOf))];
    for (const kind of kinds) {
      const seams = rest.filter((s) => kindOf(s) === kind);
      const name = t.edges[kind];
      const bare = name && t.bare(name);
      steps.push(...zipsIn(seams));
      steps.push(t.sew(bare ? bare[0].toUpperCase() + bare.slice(1) : t.seam, joined(pairs(pattern, seams, numbers))));
      stages.push({ step: steps.length - 1, seams });
    }
  }

  if (!alone) steps.push(...finishing);

  if (alone && pattern.seams.length) {
    const filled = (pattern.sim?.stuffing ?? 0) > 0;
    steps.push(
      hasZip ? t.turnZip : rest.length && filled ? t.turnFill : rest.length && free.length === 0 ? t.turnTopstitch : t.turn,
    );
  } else if (pattern.seams.length) steps.push(t.turnPress);
  return { steps: steps.map((s, i) => `${i + 1}. ${s}`), stages };
}

/** The steps that make the darts, the pleats and the gathers of the pieces (lib/pattern/shaping.ts) and sew their pockets on, before any seam. */
function shapingSteps(pattern: Pattern, numbers: Map<string, number>, units: Units): string[] {
  const t = tr(L);
  const placed = pattern.shaping ?? [];
  const byId = new Map(pattern.pieces.map((p) => [p.id, p]));
  // The pieces they are on, each told once (a piece cut twice is one piece).
  const pieces = (kind: string) => {
    const names = [...new Set(placed.filter((s) => s.kind === kind).map((s) => byId.get(s.piece)?.name).filter((n): n is string => !!n))];
    return list(names.map((n) => ref(n, numbers.get(n))));
  };
  const steps: string[] = [];
  if (placed.some((s) => s.kind === "dart")) steps.push(t.darts(pieces("dart")));
  if (placed.some((s) => s.kind === "pleat")) steps.push(t.pleats(pieces("pleat"), placed.some((s) => s.kind === "pleat" && s.length > 0)));
  const told = new Set<string>();
  const gathers: string[] = [];
  for (const g of placed) {
    if (g.kind !== "gather") continue;
    const piece = byId.get(g.piece), how = gathered(pattern, g);
    if (!piece || !how) continue;
    const line = t.gatherOn(ref(piece.name, numbers.get(piece.name)), noteLength(how.length, units), noteLength(how.to, units));
    if (!told.has(line)) gathers.push(line);
    told.add(line);
  }
  if (gathers.length) steps.push(t.gathers(list(gathers)));
  // Patch pockets: sewn flat on their piece, its darts already closed.
  const pockets = pattern.pieces.flatMap((p) => {
    const host = p.patch && byId.get(p.patch);
    return host ? [t.pocketOn(ref(p.name, numbers.get(p.name)), ref(host.name, numbers.get(host.name)))] : [];
  });
  if (pockets.length) steps.push(t.pockets(list(pockets)));
  return steps;
}

/** What every step takes for granted, said once above them (in the language of the page). */
export const assemblyNote = () => tr(L).note;
