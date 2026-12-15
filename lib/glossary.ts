/**
 * The sewing words of the workshop, explained: what a word means, what the workshop does with
 * it, and the drawing that shows it (components/GlossaryFigure.tsx). The panels underline
 * these words and tell them on hover (components/Term.tsx), wherever they are written — in a
 * label of the code or in a sentence of the assistant: `glossarySpans` finds them in a text.
 *
 * To explain a new word: an entry here, and a drawing if one helps.
 *
 * A length is never written out in a text: `{cm:1.5}` is a length in cm, which the card writes in
 * the unit of the settings ("1,5 cm", "0,59 po") — `{n:0.6}` without its symbol, for the first
 * of a range, and `{cm:140:0}` with the decimals it has in cm when that is not one. A text that
 * does not read the same in both units is given for each (`glossaryText`).
 */

import { currentLanguage, localized, type Language } from "@/lib/i18n";
import { noteLength, type Units } from "@/lib/units";
import { GLOSSARY_TEXT } from "./glossary.i18n";

/** The drawings (components/GlossaryFigure.tsx). */
export type GlossaryFigureId =
  | "ease" | "waistShaping" | "neckline" | "armhole" | "sleeveCap" | "sleeveEase" | "flare" | "dart" | "gather"
  | "allowance" | "seamLine" | "cutLine" | "hem" | "fold" | "notch"
  | "grain" | "fabricWidth" | "selvedge" | "fabricLength" | "layout" | "crossGrain" | "shrink" | "tiles"
  | "woven" | "warp" | "weft" | "weaves" | "plain" | "twill" | "satin"
  | "knit" | "wale" | "course" | "rib" | "pique" | "pile"
  | "weight" | "bending" | "drape"
  | "shoulders" | "napeToWaist" | "bust" | "waist" | "hips";

/** A text of a card: one for both units, or one for each. */
export type GlossaryText = string | Record<Units, string>;

export interface GlossaryTerm {
  id: string;
  /** The word as its card is headed. */
  title: string;
  /** The forms it is written in: the source of a regular expression, matched on whole words whatever the case. */
  match: string;
  /** What it is. */
  text: GlossaryText;
  /** What to know to use it: orders of magnitude, how the workshop counts it. */
  note?: GlossaryText;
  figure?: GlossaryFigureId;
  /** Explained only in that part of the workshop (a `GlossaryScope` around it, components/Term.tsx): a word that means something else elsewhere ("cadre", "palette"). */
  scope?: GlossaryScope;
}

/** The parts of the workshop with words of their own. */
export type GlossaryScope = "embroidery";

export const GLOSSARY: GlossaryTerm[] = [
  // ------------------------------------------------------------------ the cut of a garment
  {
    id: "aisance",
    title: "Aisance",
    match: "aisances?",
    text: "Ce qu'on ajoute aux mesures du corps pour que le vêtement ne soit pas une seconde peau : de quoi bouger, respirer, et lui donner son allure. Mesure du vêtement = mesure du corps + aisance.",
    note: "Négative, le vêtement est plus petit que le corps : il ne se porte que dans un tissu qui s'étire (maille).",
    figure: "ease",
  },
  {
    id: "cintrage",
    title: "Cintrage",
    match: "cintrages?|cintrée?s?",
    text: "Resserrer le vêtement à la taille pour suivre le creux du corps : la couture de côté rentre vers l'intérieur au lieu de descendre droit.",
    note: "Donné par côté : chaque couture de côté rentre d'autant, devant comme dos.",
    figure: "waistShaping",
  },
  {
    id: "encolure",
    title: "Encolure",
    match: "encolures?",
    text: "L'ouverture par où passe la tête, et le bord du vêtement qui fait le tour du cou. Plus on l'abaisse, plus le décolleté est profond.",
    figure: "neckline",
  },
  {
    id: "emmanchure",
    title: "Emmanchure",
    match: "emmanchures?",
    text: "L'ouverture du buste où se coud la manche — ou par où sort le bras, sur un débardeur. C'est la courbe qui va de la pointe d'épaule au dessous de bras.",
    figure: "armhole",
  },
  {
    id: "tete-de-manche",
    title: "Tête de manche",
    match: "têtes? de manche",
    text: "Le haut arrondi de la manche, qui se coud dans l'emmanchure. Haute, la manche tombe le long du corps ; basse, elle part plus à l'horizontale et laisse le bras plus libre.",
    figure: "sleeveCap",
  },
  {
    id: "embu",
    title: "Embu",
    match: "embus?",
    text: "Le surplus de longueur d'un bord sur celui auquel il se coud. La tête de manche est tracée un peu plus longue que l'emmanchure : on répartit ce surplus en cousant, sans faire de pli, et la manche s'arrondit sur l'épaule.",
    note: "De {n:0} à {cm:1.5} ici. Au-delà, il ne se résorbe plus ; négatif, la manche est trop courte et tire.",
    figure: "sleeveEase",
  },
  {
    id: "evasement",
    title: "Évasement",
    match: "évasements?|évasée?s?",
    text: "L'élargissement du vêtement vers le bas : à partir de la hanche, la couture de côté s'écarte de la verticale.",
    note: "Donné par côté, mesuré au bas du vêtement.",
    figure: "flare",
  },
  {
    id: "pince",
    title: "Pince",
    match: "pinces?",
    text: "Un pli cousu en pointe, qui retire du tissu là où le corps se creuse (la taille) et laisse du volume là où il se bombe (poitrine, hanches). C'est elle qui met en forme un tissu plat.",
    figure: "dart",
  },
  {
    id: "fronce",
    title: "Fronces",
    match: "fronces?|froncée?s?",
    text: "Du tissu resserré sur une longueur plus courte que la sienne : il forme de petits plis serrés, et de l'ampleur en dessous.",
    figure: "gather",
  },
  {
    id: "taille-naturelle",
    title: "Taille naturelle",
    match: "taille naturelle",
    text: "La taille du corps, au plus creux du buste, entre les côtes et les hanches — par opposition à une taille basse, portée sur les hanches.",
    figure: "waist",
  },
  {
    id: "fourche",
    title: "Fourche",
    match: "fourches?",
    text: "La couture qui passe entre les jambes d'un pantalon, du milieu devant de la taille au milieu dos : elle joint la jambe gauche à la droite. Sur le patron, la courbe du devant ou du dos qui descend du milieu et s'arrondit sous le corps.",
    note: "Plus longue et plus creusée au dos, où est l'assise. Sa profondeur suit celle du corps, de la taille à l'entrejambe, plus {cm:2} environ d'aisance : trop courte, le pantalon tire ; trop longue, il pend entre les jambes.",
  },
  {
    id: "entrejambe",
    title: "Entrejambe",
    match: "entrejambes?",
    text: "L'intérieur de la jambe d'un pantalon, de la fourche jusqu'en bas, et la couture qui le ferme en joignant le devant et le dos de la même jambe.",
    note: "Ses deux bords ont la même longueur : le dos, plus large, descend un peu plus bas à la fourche pour cela.",
  },

  // ------------------------------------------------------------------ the lines of a pattern
  {
    id: "marge",
    title: "Marge de couture",
    match: "marges?(?: de couture)?",
    text: "La bande de tissu ajoutée autour de chaque pièce, entre la ligne de couture (où passe le point) et la ligne de coupe (où passent les ciseaux). Sans elle, la couture n'aurait rien pour tenir — et le vêtement serait trop petit.",
    note: "{cm:1} le plus souvent ; {n:0.6} à {cm:0.7} pour une maille cousue à la surjeteuse ; {cm:1.5} pour un tissu qui s'effiloche.",
    figure: "allowance",
  },
  {
    id: "ligne-de-couture",
    title: "Ligne de couture",
    match: "lignes? de couture",
    text: "Le tracé où passe le point : le contour de la pièce une fois le vêtement cousu. C'est elle que l'on dessine ; la coupe s'en déduit.",
    figure: "seamLine",
  },
  {
    id: "ligne-de-coupe",
    title: "Ligne de coupe",
    match: "lignes? de coupe",
    text: "Le tracé que suivent les ciseaux : la ligne de couture, plus la marge de couture ou d'ourlet.",
    figure: "cutLine",
  },
  {
    id: "ourlet",
    title: "Ourlet",
    match: "ourlets?",
    text: "La finition du bas du vêtement et des manches : le bord est replié vers l'intérieur, puis piqué. Sa marge est plus large que celle d'une couture, puisqu'elle se replie.",
    note: "{n:2} à {cm:3} en général ; {cm:1} suffit pour un ourlet de t-shirt.",
    figure: "hem",
  },
  {
    id: "pli",
    title: "Au pli",
    match: "(?:au )?pli(?: du tissu)?",
    text: "Une pièce symétrique se coupe en une fois dans le tissu plié en deux : on n'en trace que la moitié, son milieu posé exactement sur le pli. Dépliée, elle est entière, sans couture au milieu.",
    note: "Sur le patron, le bord à poser sur le pli est en trait mixte : on ne le coupe pas, et il n'a pas de marge.",
    figure: "fold",
  },
  {
    id: "cran",
    title: "Cran",
    match: "crans?",
    text: "Un petit repère sur le bord d'une pièce : une petite entaille dans la marge de couture. Les crans de deux pièces se font face ; on les fait coïncider avant de coudre, et les bords s'assemblent au bon endroit.",
    note: "Par convention, un cran double désigne le côté dos.",
    figure: "notch",
  },

  // ------------------------------------------------------------------ the fabric and its cutting
  {
    id: "droit-fil",
    title: "Droit-fil",
    match: "droits?[- ]fils?",
    text: "Le sens des fils de chaîne, parallèle aux lisières : celui où le tissu se déforme le moins. Chaque pièce porte une flèche de droit-fil, à poser parallèlement à la lisière ; coupée de travers, elle vrille et tombe mal.",
    figure: "grain",
  },
  {
    id: "laize",
    title: "Laize",
    match: "laizes?",
    text: "La largeur du tissu, d'une lisière à l'autre. Elle est fixée par le métier qui l'a fabriqué : on achète un tissu à la longueur, sa laize est donnée.",
    note: "{n:140:0} à {cm:150:0} le plus souvent ; {cm:110:0} pour certains cotons.",
    figure: "fabricWidth",
  },
  {
    id: "lisiere",
    title: "Lisière",
    match: "lisières?",
    text: "Les deux bords longs du tissu, tissés plus serré : ils ne s'effilochent pas. Ils donnent la direction du droit-fil, et on ne coupe pas de pièce dedans.",
    figure: "selvedge",
  },
  {
    id: "metrage",
    title: "Métrage",
    match: "métrages?",
    text: "La longueur de tissu à acheter, mesurée le long de la lisière. Il dépend de la laize : plus le tissu est large, plus les pièces tiennent côte à côte, et moins il en faut.",
    figure: "fabricLength",
  },
  {
    id: "plan-de-coupe",
    title: "Plan de coupe",
    match: "plans? de coupe",
    text: "La disposition des pièces du patron sur le tissu avant de couper : toutes dans le droit-fil, et serrées pour en perdre le moins possible. Sa longueur donne le métrage.",
    figure: "layout",
  },
  {
    id: "travers",
    title: "En travers",
    match: "en travers",
    text: "Une pièce tournée d'un quart de tour, dans la largeur du tissu (le sens de la trame). Le tissu ne tombe ni ne s'étire pareil dans ce sens : on ne s'y résout que pour une pièce plus large que la laize.",
    figure: "crossGrain",
  },
  {
    id: "retrait",
    title: "Retrait",
    match: "retraits?",
    text: "Le rétrécissement du tissu au premier lavage : quelques pour cent pour un coton, souvent plus pour une maille. On lave donc le tissu avant de le couper, et on en achète un peu plus.",
    figure: "shrink",
  },
  {
    id: "chute",
    title: "Chute",
    match: "chutes?",
    text: "Un reste de tissu, tombé d'une coupe précédente : de quoi essayer un point, un réglage de machine ou un petit montage.",
  },
  {
    id: "montage",
    title: "Montage",
    match: "montages?",
    text: "L'assemblage des pièces coupées : l'ordre des coutures qui en fait un vêtement.",
  },
  {
    id: "tuile",
    title: "Patron tuilé",
    match: "tuilée?s?",
    text: "Un patron plus grand qu'une feuille est réparti sur plusieurs pages, comme des tuiles : on les imprime à l'échelle 1, on les assemble bord à bord d'après leurs repères, puis on découpe les pièces.",
    figure: "tiles",
  },

  // ------------------------------------------------------------------ what a fabric is made of
  {
    id: "chaine-et-trame",
    title: "Chaîne et trame",
    match: "chaîne et trame",
    text: "Un tissu tissé : deux nappes de fils se croisent à angle droit. Les fils de chaîne courent sur toute la longueur ; le fil de trame les traverse dans la largeur, dessus, dessous. Stable et peu extensible — sauf en biais.",
    figure: "woven",
  },
  {
    id: "chaine",
    title: "Chaîne",
    match: "chaînes?",
    text: "Les fils tendus dans la longueur du tissu, parallèles aux lisières. C'est son sens le plus stable : celui du droit-fil.",
    figure: "warp",
  },
  {
    id: "trame",
    title: "Trame",
    match: "trames?",
    text: "Le fil qui traverse le tissu dans sa largeur, d'une lisière à l'autre, en passant dessus et dessous les fils de chaîne. Ce sens prête un peu plus que la chaîne.",
    figure: "weft",
  },
  {
    id: "maille",
    title: "Maille",
    match: "mailles?",
    text: "Un tricot : un seul fil forme des boucles accrochées les unes aux autres, au lieu de fils qui se croisent. De là vient son élasticité, même sans fil élastique — t-shirts, pulls, joggings.",
    note: "Une maille a un sens (ses V pointent vers le bas) : toutes les pièces se coupent dans le même.",
    figure: "knit",
  },
  {
    id: "colonne",
    title: "Colonne de mailles",
    match: "colonnes?",
    text: "Dans une maille, une file de boucles dans la longueur du tricot : l'équivalent de la chaîne d'un tissu tissé.",
    figure: "wale",
  },
  {
    id: "rangee",
    title: "Rangée de mailles",
    match: "rangées?",
    text: "Dans une maille, une ligne de boucles dans la largeur du tricot : l'équivalent de la trame. C'est le sens où une maille s'étire le plus.",
    figure: "course",
  },
  {
    id: "velours",
    title: "Velours",
    match: "velours",
    text: "Un tissu couvert de poils dressés. Ces poils sont couchés dans un sens : à rebrousse-poil, la couleur paraît plus sombre. Toutes les pièces se coupent donc dans le même sens.",
    figure: "pile",
  },
  {
    id: "armure",
    title: "Armure",
    match: "armures?",
    text: "La façon dont les fils s'entrecroisent : toile, sergé ou satin pour un tissé ; jersey, côtes ou piqué pour une maille. À fil égal, c'est elle qui fait l'aspect, la souplesse et la solidité du tissu.",
    figure: "weaves",
  },
  {
    id: "toile",
    title: "Toile",
    match: "toiles?",
    text: "L'armure la plus simple : le fil de trame passe dessus un fil de chaîne, dessous le suivant, et l'inverse au rang d'après. Un tissu plat, solide, le même des deux côtés — popeline, batiste, drap de coton.",
    figure: "plain",
  },
  {
    id: "serge",
    title: "Sergé",
    match: "sergés?",
    text: "Une armure dont les croisements se décalent d'un fil à chaque rang : ils dessinent des côtes en diagonale. Plus dense et plus souple qu'une toile — jean, gabardine, chino.",
    note: "3/1 : le fil de chaîne passe dessus trois trames, puis dessous une.",
    figure: "twill",
  },
  {
    id: "satin",
    title: "Satin",
    match: "satins?",
    text: "Une armure aux croisements rares et dispersés : les fils flottent longtemps en surface, qui devient lisse et brillante. Fluide, mais fragile, et glissant sous l'aiguille.",
    note: "5 lisses : le motif se répète tous les cinq fils.",
    figure: "satin",
  },
  {
    id: "jersey",
    title: "Jersey",
    match: "jerseys?",
    text: "La maille la plus courante, celle du t-shirt : des V sur l'endroit, des vagues sur l'envers. Fin, extensible surtout dans la largeur ; ses bords roulent sur eux-mêmes une fois coupés.",
    figure: "knit",
  },
  {
    id: "bord-cote",
    title: "Bord-côte",
    match: "bords?[- ]côtes?",
    text: "Une maille très élastique où alternent des colonnes à l'endroit et à l'envers : elles forment des côtes en relief. Elle se resserre d'elle-même — cols, poignets, bas de pull.",
    note: "2×2 : deux colonnes à l'endroit, deux à l'envers.",
    figure: "rib",
  },
  {
    id: "pique",
    title: "Piqué",
    match: "piqués?",
    text: "Une maille en relief, à petites alvéoles (le « nid d'abeille ») : celle du polo. Plus épaisse et plus stable qu'un jersey, elle s'étire moins.",
    figure: "pique",
  },
  {
    id: "jauge",
    title: "Jauge",
    match: "jauges?",
    text: {
      cm: "La finesse d'un tricot : le nombre d'aiguilles par pouce (2,54 cm) du métier qui l'a fait. Plus elle est grande, plus la maille est fine.",
      in: "La finesse d'un tricot : le nombre d'aiguilles par pouce du métier qui l'a fait. Plus elle est grande, plus la maille est fine.",
    },
    note: "Jauge 5 : grosse maille de pull. Jauge 28 : jersey fin de t-shirt.",
  },

  // ------------------------------------------------------------------ how a fabric behaves
  {
    id: "grammage",
    title: "Grammage",
    match: "grammages?",
    text: "Le poids du tissu, en grammes par mètre carré. Il dit ce qu'on a en main, quelle que soit la matière.",
    note: "Léger sous 120 g/m² (voile, popeline fine) ; moyen de 150 à 200 (t-shirt, chemise) ; lourd au-delà de 300 (jean, molleton).",
    figure: "weight",
  },
  {
    id: "rigidite",
    title: "Rigidité en flexion",
    match: "rigidités?(?: en flexion)?",
    text: "La résistance du tissu au pliage, mesurée en laboratoire. Faible, il s'affaisse en plis fins et nombreux (satin, viscose) ; forte, il tient sa forme et fait de grands plis ronds (jean, toile épaisse).",
    note: "C'est elle, avec le grammage, qui fait le tombé du vêtement simulé.",
    figure: "bending",
  },
  {
    id: "tombe",
    title: "Tombé",
    match: "tombés?|drapés?",
    text: "La façon dont le tissu pend et fait ses plis sous son propre poids : fluide, souple, structuré ou rigide. Il vient de son grammage et de sa rigidité en flexion.",
    figure: "drape",
  },
  {
    id: "elasticite",
    title: "Élasticité",
    match: "élasticités?",
    text: "De combien le tissu s'allonge quand on le tire, en pourcentage de sa longueur. Elle change avec le sens : une maille prête surtout dans sa largeur ; un tissé, presque pas — sauf s'il contient de l'élasthanne.",
  },

  // ------------------------------------------------------------------ the measures of the body
  {
    id: "stature",
    title: "Stature",
    match: "statures?",
    text: "La hauteur du corps debout, pieds nus, du sol au sommet de la tête. Un patron est tracé pour une stature : c'est elle qui place la taille, les hanches et les longueurs.",
  },
  {
    id: "carrure",
    title: "Carrure",
    match: "carrures?",
    text: "La largeur des épaules, d'une pointe d'épaule à l'autre. Elle fixe la longueur des coutures d'épaule et la place des emmanchures.",
    figure: "shoulders",
  },
  {
    id: "nuque-taille",
    title: "Longueur nuque-taille",
    match: "(?:longueur )?nuque[- ]taille",
    text: "La hauteur du dos, de l'os saillant à la base de la nuque jusqu'à la taille. Elle place la ligne de taille du vêtement.",
    figure: "napeToWaist",
  },
  {
    id: "tour-de-poitrine",
    title: "Tour de poitrine",
    match: "tours? de poitrine",
    text: "Le tour du buste au plus fort de la poitrine, le ruban bien à l'horizontale, passé sous les bras.",
    figure: "bust",
  },
  {
    id: "tour-de-taille",
    title: "Tour de taille",
    match: "tours? de taille",
    text: "Le tour du buste à son plus creux, entre les côtes et les hanches.",
    figure: "waist",
  },
  {
    id: "tour-de-hanches",
    title: "Tour de hanches",
    match: "tours? de hanches",
    text: "Le tour du bassin à son plus fort, fesses comprises — environ {cm:20:0} sous la taille.",
    figure: "hips",
  },
  // ------------------------------------------------------------------ embroidery
  {
    id: "cadre-broderie",
    scope: "embroidery",
    title: "Cadre",
    match: "cadres?(?: de broderie)?",
    text: "Les deux anneaux (ou rectangles) qui serrent le tissu bien tendu sous l'aiguille de la brodeuse. Le motif doit tenir à l'intérieur : sa taille est celle du plus grand cadre de la machine.",
    note: "Le tissu est tendu, pas étiré : un tissu déformé dans le cadre se resserre une fois sorti, et le motif plisse.",
  },
  {
    id: "densite-broderie",
    scope: "embroidery",
    title: "Densité",
    match: "densités?|couvertures?",
    text: "L'écart entre deux rangs de points d'une surface brodée. Serrés, ils couvrent bien le tissu mais le rigidifient ; espacés, la broderie est plus souple et laisse voir le tissu.",
    note: "Environ 0,4 mm pour couvrir ; plus large sur un tissu fin, pour qu'il ne fronce pas.",
  },
  {
    id: "longueur-point",
    scope: "embroidery",
    title: "Longueur de point",
    match: "longueurs? de points?",
    text: "La longueur de chaque point posé par la machine, d'une piqûre de l'aiguille à la suivante. Courts, ils suivent bien les courbes ; longs, ils brillent davantage mais accrochent.",
    note: "De 0,3 à 7 mm : plus court, l'aiguille pique trop au même endroit ; plus long, le fil flotte et s'accroche.",
  },
  {
    id: "direction-rangs",
    scope: "embroidery",
    title: "Direction des rangs",
    match: "(?:direction des )?rangs?",
    text: "L'angle des rangs de points qui remplissent une surface. Ils reflètent la lumière selon leur sens : deux surfaces de la même couleur, brodées dans deux directions, se distinguent.",
  },
  {
    id: "sous-couche",
    scope: "embroidery",
    title: "Sous-couche",
    match: "sous-couches?",
    text: "Des points légers brodés d'abord, sous le remplissage, souvent en travers de lui. Ils plaquent le tissu, empêchent les poils ou les mailles de ressortir et donnent du relief aux points du dessus.",
    note: "Utile sur la maille, le velours, l'éponge ; inutile sur un petit motif fin.",
  },
  {
    id: "changement-fil",
    scope: "embroidery",
    title: "Changement de fil",
    match: "changements? de fils?",
    text: "Le moment où la machine s'arrête pour qu'on enfile la couleur suivante. Chaque couleur du motif en demande un.",
    note: "Les machines à une aiguille s'arrêtent à chacun : moins de couleurs, c'est une broderie plus rapide.",
  },
  {
    id: "saut",
    scope: "embroidery",
    title: "Saut",
    match: "sauts?",
    text: "Un déplacement de l'aiguille sans broder, d'une zone du motif à une autre : il laisse un fil tendu en surface, à couper après la broderie.",
    note: "Certaines machines les coupent seules ; sinon, des ciseaux à broder.",
  },
  {
    id: "numerisation",
    scope: "embroidery",
    title: "Numérisation",
    match: "numérisations?|numériseurs?",
    text: "Transformer une image en points de broderie : choisir les zones, l'ordre, la direction et la densité des rangs. C'est un métier : le numériseur adapte chaque motif à son tissu.",
    note: "Ici, elle est automatique : de bons résultats sur un logo aux couleurs franches, moins sur une photo ou des détails très fins.",
  },
  {
    id: "entoilage-broderie",
    scope: "embroidery",
    title: "Entoilage de broderie",
    match: "entoilages?(?: de broderie)?",
    text: "Une toile non tissée placée sous le tissu, dans le cadre : elle le soutient pendant que l'aiguille pique des milliers de fois, et l'empêche de froncer ou de se déformer.",
    note: "À déchirer pour un tissé, à découper pour une maille, soluble à l'eau pour un tissu fin.",
  },
  {
    id: "palette-fils",
    scope: "embroidery",
    title: "Palette de fils",
    match: "palettes?(?: de fils)?",
    text: "Le nuancier d'une marque de fils à broder (Brother, Madeira, Isacord…) : chaque couleur y a un numéro, que la machine affiche pour dire quel fil enfiler.",
  },
  {
    id: "compensation-traction",
    scope: "embroidery",
    title: "Compensation de traction",
    match: "compensations? de traction",
    text: "Le fil, en serrant, tire le tissu vers l'intérieur du motif : une forme brodée sort un peu plus étroite que dessinée, et laisse des jours entre ses voisines. On fait donc déborder chaque rang d'un rien au-delà du bord.",
    note: "0,15 à 0,3 mm le plus souvent ; davantage sur une maille ou un tissu souple, qui se resserre plus.",
  },
  {
    id: "colonne-satin",
    scope: "embroidery",
    title: "Colonne satin",
    match: "colonnes? satin|points? satin|satin",
    text: "Un trait étroit — le jambage d'une lettre, un contour — brodé en points qui le traversent d'un bord à l'autre, côte à côte, sans piquer au milieu : la surface est lisse, brillante et pleine. C'est ce qui rend des lettres nettes.",
    note: "Jusqu'à 7 mm de large ; au-delà, les fils trop longs s'accrochent et la forme est brodée en remplissage.",
  },
];

// In the language of the page (lib/i18n): the title, the forms and the texts of each word.
for (const term of GLOSSARY) {
  const other = GLOSSARY_TEXT[term.id];
  if (!other) continue;
  const of = (e: (typeof other)["en"]) => ({ title: e.title, match: e.match, text: e.text, note: e.note ?? term.note });
  localized(term, { en: of(other.en), es: of(other.es), de: of(other.de) });
}

const BY_ID = new Map(GLOSSARY.map((t) => [t.id, t]));

export const glossaryTerm = (id: string): GlossaryTerm | undefined => BY_ID.get(id);

/** A text of a card as it reads in a unit: its lengths written in it. */
export const glossaryText = (text: GlossaryText, units: Units): string =>
  (typeof text === "string" ? text : text[units]).replace(/\{(cm|n):([\d.]+)(?::(\d))?\}/g, (_, kind: string, cm: string, digits?: string) => {
    const written = noteLength(Number(cm), units, digits === undefined ? 1 : Number(digits));
    return kind === "n" ? written.slice(0, written.lastIndexOf(" ")) : written;
  });

/**
 * Every form of every word, in the order of the list — a longer form is listed before the word
 * it holds ("chaîne et trame" before "chaîne"). Whole words only, and a letter is whatever
 * Unicode says is one: "plié" is not "pli".
 */
const forms = new Map<string, { pattern: RegExp; terms: GlossaryTerm[] }>();
/** The forms of the words as they are written in the language of the page: a part's own words first, then the others. */
const formsOf = (language: Language, scope?: GlossaryScope) => {
  const key = `${language}/${scope ?? ""}`;
  if (!forms.has(key)) {
    const terms = [...GLOSSARY.filter((t) => scope && t.scope === scope), ...GLOSSARY.filter((t) => !t.scope)];
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${terms.map((t, i) => `(?<t${i}>${t.match})`).join("|")})(?![\\p{L}\\p{N}])`, "giu");
    forms.set(key, { pattern, terms });
  }
  return forms.get(key)!;
};

export interface GlossarySpan {
  text: string;
  /** The word explained, or none: plain text. */
  term?: GlossaryTerm;
}

/** A text cut where its sewing words are: the words explained, and what lies between them. */
export function glossarySpans(text: string, scope?: GlossaryScope): GlossarySpan[] {
  const spans: GlossarySpan[] = [];
  const { pattern, terms } = formsOf(currentLanguage(), scope);
  let at = 0;
  for (const m of text.matchAll(pattern)) {
    const key = Object.keys(m.groups ?? {}).find((k) => m.groups![k] !== undefined);
    if (!key) continue;
    if (m.index > at) spans.push({ text: text.slice(at, m.index) });
    spans.push({ text: m[0], term: terms[Number(key.slice(1))] });
    at = m.index + m[0].length;
  }
  if (at < text.length) spans.push({ text: text.slice(at) });
  return spans;
}
