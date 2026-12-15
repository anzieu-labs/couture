import type { GlossaryText } from "./glossary";

/**
 * The glossary (lib/glossary.ts) in English, Spanish and German, by the id of each word: its title, the
 * forms it is found under in a text (a regular expression, as `match`), what it is and what to
 * know. Lengths are written as in the French: `{cm:1.5}`, `{n:0.6}`.
 */
type Entry = { title: string; match: string; text: GlossaryText; note?: GlossaryText };

export const GLOSSARY_TEXT: Record<string, { en: Entry; es: Entry; de: Entry }> = {
  aisance: {
    en: {
      title: "Ease",
      match: "ease",
      text: "What is added to the body's measurements so that the garment is not a second skin: room to move, to breathe, and to give it its look. Garment measurement = body measurement + ease.",
      note: "Negative, the garment is smaller than the body: it can only be worn in a fabric that stretches (knit).",
    },
    es: {
      title: "Holgura",
      match: "holguras?",
      text: "Lo que se añade a las medidas del cuerpo para que la prenda no sea una segunda piel: espacio para moverse, respirar y darle su caída. Medida de la prenda = medida del cuerpo + holgura.",
      note: "Negativa, la prenda es más pequeña que el cuerpo: solo se puede llevar en una tela que estira (punto).",
    },
    de: {
      title: "Bewegungszugabe",
      match: "Bewegungszugabe",
      text: "Was zu den Körpermaßen hinzugefügt wird, damit das Kleidungsstück keine zweite Haut ist: Raum zum Bewegen, zum Atmen und für seinen Look. Kleidungsmaß = Körpermaß + Bewegungszugabe.",
      note: "Negativ ist das Kleidungsstück kleiner als der Körper: Es lässt sich nur in einem dehnbaren Stoff (Strick) tragen.",
    },
  },
  cintrage: {
    en: {
      title: "Waist shaping",
      match: "waist shaping|shaped at the waist|fitted",
      text: "Taking the garment in at the waist to follow the hollow of the body: the side seam curves inwards instead of going straight down.",
      note: "Given per side: each side seam comes in by that much, front and back.",
    },
    es: {
      title: "Entallado",
      match: "entallad[oa]s?",
      text: "Estrechar la prenda en la cintura para seguir el hueco del cuerpo: la costura del costado entra hacia dentro en lugar de bajar recta.",
      note: "Se da por lado: cada costura del costado entra lo mismo, delante y detrás.",
    },
    de: {
      title: "Taillierung",
      match: "taillierte?[mnrs]?|Taillierung(?:en)?",
      text: "Das Kleidungsstück an der Taille enger machen, um der Kurve des Körpers zu folgen: Die Seitennaht biegt sich nach innen, statt gerade nach unten zu laufen.",
      note: "Pro Seite angegeben: Jede Seitennaht kommt um so viel herein, vorne und hinten.",
    },
  },
  encolure: {
    en: { title: "Neckline", match: "necklines?", text: "The opening the head goes through, and the edge of the garment that goes round the neck. The lower it is, the deeper the neckline." },
    es: { title: "Escote", match: "escotes?", text: "La abertura por donde pasa la cabeza, y el borde de la prenda que rodea el cuello. Cuanto más se baja, más profundo es el escote." },
    de: { title: "Halsausschnitt", match: "Halsausschnitte?|Ausschnitte?", text: "Die Öffnung, durch die der Kopf geht, und die Kante des Kleidungsstücks, die um den Hals läuft. Je tiefer, desto tiefer der Ausschnitt." },
  },
  emmanchure: {
    en: { title: "Armhole", match: "armholes?", text: "The opening of the bodice where the sleeve is sewn in — or where the arm comes out, on a tank top. It is the curve from the shoulder point to the underarm." },
    es: { title: "Sisa", match: "sisas?", text: "La abertura del cuerpo donde se cose la manga — o por donde sale el brazo, en una camiseta de tirantes. Es la curva que va del punto del hombro al bajo del brazo." },
    de: { title: "Armloch", match: "Arml(?:och|öcher)", text: "Die Öffnung des Oberteils, in die der Ärmel eingesetzt wird — oder aus der der Arm kommt, bei einem Top. Es ist die Kurve vom Schulterpunkt bis zur Achsel." },
  },
  "tete-de-manche": {
    en: { title: "Sleeve cap", match: "sleeve caps?", text: "The rounded top of the sleeve, sewn into the armhole. High, the sleeve hangs along the body; low, it goes out more horizontally and leaves the arm freer." },
    es: { title: "Copa de la manga", match: "copas? de (?:la )?manga", text: "La parte alta redondeada de la manga, que se cose en la sisa. Alta, la manga cae a lo largo del cuerpo; baja, sale más en horizontal y deja el brazo más libre." },
    de: { title: "Armkugel", match: "Armkugeln?", text: "Der gerundete obere Teil des Ärmels, in das Armloch eingesetzt. Hoch hängt der Ärmel am Körper entlang; niedrig steht er waagerechter ab und lässt dem Arm mehr Freiheit." },
  },
  embu: {
    en: {
      title: "Sleeve ease",
      match: "sleeve ease",
      text: "The extra length of an edge over the one it is sewn to. The sleeve cap is drawn a little longer than the armhole: this extra is eased in while sewing, without pleats, and the sleeve rounds over the shoulder.",
      note: "From {n:0} to {cm:1.5} here. Beyond that it can no longer be eased in; negative, the sleeve is too short and pulls.",
    },
    es: {
      title: "Embebido",
      match: "embebidos?",
      text: "El exceso de longitud de un borde sobre aquel al que se cose. La copa de la manga se traza un poco más larga que la sisa: ese exceso se reparte al coser, sin hacer pliegues, y la manga se redondea sobre el hombro.",
      note: "De {n:0} a {cm:1.5} aquí. Por encima ya no se absorbe; negativo, la manga es demasiado corta y tira.",
    },
    de: {
      title: "Mehrweite der Armkugel",
      match: "Mehrweite",
      text: "Die zusätzliche Länge einer Kante gegenüber der, an die sie genäht wird. Die Armkugel wird etwas länger gezeichnet als das Armloch: Dieses Mehr wird beim Nähen ohne Falten eingehalten, und der Ärmel rundet sich über die Schulter.",
      note: "Von {n:0} bis {cm:1.5} hier. Darüber lässt es sich nicht mehr einhalten; negativ ist der Ärmel zu kurz und zieht.",
    },
  },
  evasement: {
    en: { title: "Flare", match: "flares?|flared", text: "The widening of the garment towards the hem: from the hip down, the side seam moves away from the vertical.", note: "Given per side, measured at the hem of the garment." },
    es: { title: "Vuelo", match: "vuelos?|con vuelo", text: "El ensanchamiento de la prenda hacia abajo: a partir de la cadera, la costura del costado se aparta de la vertical.", note: "Se da por lado, medido en el bajo de la prenda." },
    de: { title: "Ausstellung", match: "ausgestellte?[mnrs]?|Ausstellung(?:en)?", text: "Die Erweiterung des Kleidungsstücks zum Saum hin: Ab der Hüfte entfernt sich die Seitennaht von der Senkrechten.", note: "Pro Seite angegeben, am Saum des Kleidungsstücks gemessen." },
  },
  pince: {
    en: { title: "Dart", match: "darts?", text: "A fold sewn to a point, which takes fabric away where the body curves in (the waist) and leaves volume where it curves out (bust, hips). It is what shapes a flat fabric." },
    es: { title: "Pinza", match: "pinzas?", text: "Un pliegue cosido en punta, que quita tela donde el cuerpo se ahueca (la cintura) y deja volumen donde se abomba (pecho, caderas). Es lo que da forma a una tela plana." },
    de: { title: "Abnäher", match: "Abnähern?", text: "Eine bis zu einer Spitze genähte Falte, die Stoff dort wegnimmt, wo der Körper einzieht (Taille), und Volumen dort lässt, wo er sich wölbt (Brust, Hüfte). Sie formt einen flachen Stoff." },
  },
  fronce: {
    en: { title: "Gathers", match: "gathers?|gathered", text: "Fabric drawn up onto a length shorter than its own: it forms small tight folds, and fullness below." },
    es: { title: "Frunces", match: "frunces?|fruncid[oa]s?", text: "Tela recogida sobre una longitud más corta que la suya: forma pequeños pliegues apretados y volumen por debajo." },
    de: { title: "Kräuselung", match: "Kräuselung(?:en)?|gekräuselte?[mnrs]?", text: "Stoff, der auf eine kürzere Länge als seine eigene zusammengezogen wird: Er bildet kleine enge Falten und darunter Weite." },
  },
  "taille-naturelle": {
    en: { title: "Natural waist", match: "natural waist", text: "The waist of the body, at the narrowest of the torso, between the ribs and the hips — as opposed to a low waist, worn on the hips." },
    es: { title: "Cintura natural", match: "cintura natural", text: "La cintura del cuerpo, en lo más estrecho del torso, entre las costillas y las caderas — por oposición a un talle bajo, llevado sobre las caderas." },
    de: { title: "Natürliche Taille", match: "natürliche[mnrs]? Taille", text: "Die Taille des Körpers, an der schmalsten Stelle des Rumpfes, zwischen Rippen und Hüften — im Gegensatz zur tiefen Taille, die auf der Hüfte getragen wird." },
  },
  fourche: {
    en: {
      title: "Crotch",
      match: "crotch(?:es)?",
      text: "The seam that runs between the legs of trousers, from the centre front of the waist to the centre back: it joins the left leg to the right. On the pattern, the curve of the front or back that comes down from the centre and rounds under the body.",
      note: "Longer and deeper at the back, where the seat is. Its depth follows the body's, from the waist to the crotch, plus about {cm:2} of ease: too short, the trousers pull; too long, they hang between the legs.",
    },
    es: {
      title: "Tiro",
      match: "tiros?",
      text: "La costura que pasa entre las piernas de un pantalón, del centro delantero de la cintura al centro de la espalda: une la pierna izquierda con la derecha. En el patrón, la curva del delantero o de la espalda que baja del centro y se redondea bajo el cuerpo.",
      note: "Más largo y más hondo en la espalda, donde está el asiento. Su profundidad sigue la del cuerpo, de la cintura a la entrepierna, más unos {cm:2} de holgura: demasiado corto, el pantalón tira; demasiado largo, cuelga entre las piernas.",
    },
    de: {
      title: "Schritt",
      match: "Schritt(?:naht|nähte)?",
      text: "Die Naht zwischen den Beinen einer Hose, von der vorderen Mitte der Taille bis zur hinteren Mitte: Sie verbindet das linke mit dem rechten Bein. Auf dem Schnittmuster die Kurve des Vorder- oder Hinterteils, die von der Mitte herabkommt und sich unter dem Körper rundet.",
      note: "Hinten länger und tiefer, wo das Gesäß ist. Ihre Tiefe folgt der des Körpers, von der Taille bis zum Schritt, plus etwa {cm:2} Bewegungszugabe: zu kurz zieht die Hose; zu lang hängt sie zwischen den Beinen.",
    },
  },
  entrejambe: {
    en: {
      title: "Inseam",
      match: "inseams?",
      text: "The inside of a trouser leg, from the crotch down to the hem, and the seam that closes it by joining the front and back of the same leg.",
      note: "Its two edges are the same length: the back, wider, goes a little lower at the crotch for that.",
    },
    es: {
      title: "Entrepierna",
      match: "entrepiernas?",
      text: "El interior de la pierna de un pantalón, del tiro hasta abajo, y la costura que lo cierra uniendo el delantero y la espalda de la misma pierna.",
      note: "Sus dos bordes tienen la misma longitud: la espalda, más ancha, baja un poco más en el tiro para ello.",
    },
    de: {
      title: "Innere Beinnaht",
      match: "innere[n]? Beinnähte?|innere[n]? Beinnaht",
      text: "Die Innenseite eines Hosenbeins, vom Schritt bis zum Saum, und die Naht, die es schließt, indem sie Vorder- und Hinterteil desselben Beins verbindet.",
      note: "Ihre beiden Kanten sind gleich lang: Das breitere Hinterteil geht dafür am Schritt etwas tiefer.",
    },
  },
  marge: {
    en: {
      title: "Seam allowance",
      match: "(?:seam )?allowances?",
      text: "The band of fabric added round each piece, between the stitching line (where the stitch goes) and the cutting line (where the scissors go). Without it, the seam would have nothing to hold — and the garment would be too small.",
      note: "{cm:1} most often; {n:0.6} to {cm:0.7} for a knit sewn on an overlocker; {cm:1.5} for a fabric that frays.",
    },
    es: {
      title: "Margen de costura",
      match: "márgen(?:es)?(?: de costura)?|margen(?: de costura)?",
      text: "La franja de tela añadida alrededor de cada pieza, entre la línea de costura (por donde pasa la puntada) y la línea de corte (por donde pasan las tijeras). Sin ella, la costura no tendría de dónde sujetarse — y la prenda quedaría pequeña.",
      note: "{cm:1} lo más habitual; de {n:0.6} a {cm:0.7} para un punto cosido con remalladora; {cm:1.5} para una tela que se deshilacha.",
    },
    de: {
      title: "Nahtzugabe",
      match: "(?:Naht)?[Zz]ugaben?",
      text: "Der Stoffstreifen, der um jedes Teil hinzugefügt wird, zwischen der Nahtlinie (wo der Stich verläuft) und der Schnittlinie (wo die Schere schneidet). Ohne ihn hätte die Naht nichts zu halten — und das Kleidungsstück wäre zu klein.",
      note: "Meist {cm:1}; {n:0.6} bis {cm:0.7} für einen auf der Overlock genähten Strick; {cm:1.5} für einen ausfransenden Stoff.",
    },
  },
  "ligne-de-couture": {
    en: { title: "Stitching line", match: "stitching lines?", text: "The line the stitch follows: the outline of the piece once the garment is sewn. It is the one that is drawn; the cutting line follows from it." },
    es: { title: "Línea de costura", match: "líneas? de costura", text: "El trazado por donde pasa la puntada: el contorno de la pieza una vez cosida la prenda. Es la que se dibuja; el corte se deduce de ella." },
    de: { title: "Nahtlinie", match: "Nahtlinien?", text: "Die Linie, der der Stich folgt: der Umriss des Teils, sobald das Kleidungsstück genäht ist. Sie wird gezeichnet; die Schnittlinie ergibt sich daraus." },
  },
  "ligne-de-coupe": {
    en: { title: "Cutting line", match: "cutting lines?", text: "The line the scissors follow: the stitching line, plus the seam or hem allowance." },
    es: { title: "Línea de corte", match: "líneas? de corte", text: "El trazado que siguen las tijeras: la línea de costura, más el margen de costura o de dobladillo." },
    de: { title: "Schnittlinie", match: "Schnittlinien?", text: "Die Linie, der die Schere folgt: die Nahtlinie plus Naht- oder Saumzugabe." },
  },
  ourlet: {
    en: {
      title: "Hem",
      match: "hems?",
      text: "The finish of the bottom of the garment and of the sleeves: the edge is turned to the inside, then stitched. Its allowance is wider than a seam's, since it is folded.",
      note: "{n:2} to {cm:3} in general; {cm:1} is enough for a T-shirt hem.",
    },
    es: {
      title: "Dobladillo",
      match: "dobladillos?",
      text: "El acabado del bajo de la prenda y de las mangas: el borde se dobla hacia dentro y luego se pespuntea. Su margen es más ancho que el de una costura, ya que se dobla.",
      note: "De {n:2} a {cm:3} en general; {cm:1} basta para el dobladillo de una camiseta.",
    },
    de: {
      title: "Saum",
      match: "Säume?|Saum",
      text: "Der Abschluss des unteren Randes des Kleidungsstücks und der Ärmel: Die Kante wird nach innen umgeschlagen und dann gesteppt. Seine Zugabe ist breiter als die einer Naht, da sie gefaltet wird.",
      note: "Meist {n:2} bis {cm:3}; {cm:1} genügt für einen T-Shirt-Saum.",
    },
  },
  pli: {
    en: {
      title: "On the fold",
      match: "on the fold",
      text: "A symmetric piece is cut in one go in the fabric folded in half: only half of it is drawn, its centre laid exactly on the fold. Unfolded, it is whole, with no seam in the middle.",
      note: "On the pattern, the edge to lay on the fold is a dash-dot line: it is not cut, and has no allowance.",
    },
    es: {
      title: "Al doblez",
      match: "(?:al )?doblez",
      text: "Una pieza simétrica se corta de una vez en la tela doblada por la mitad: solo se traza la mitad, con su centro colocado justo sobre el doblez. Desdoblada, queda entera, sin costura en el centro.",
      note: "En el patrón, el borde que va sobre el doblez es una línea de trazo y punto: no se corta y no lleva margen.",
    },
    de: {
      title: "Im Bruch",
      match: "im (?:Stoff)?[Bb]ruch",
      text: "Ein symmetrisches Teil wird in einem Stück aus dem halb gefalteten Stoff geschnitten: Nur seine Hälfte wird gezeichnet, seine Mitte genau auf den Bruch gelegt. Aufgeklappt ist es ganz, ohne Naht in der Mitte.",
      note: "Auf dem Schnittmuster ist die auf den Bruch zu legende Kante strichpunktiert: Sie wird nicht geschnitten und hat keine Zugabe.",
    },
  },
  cran: {
    en: {
      title: "Notch",
      match: "notch(?:es)?",
      text: "A small mark on the edge of a piece: a little cut in the seam allowance. The notches of two pieces face each other; they are matched before sewing, and the edges come together in the right place.",
      note: "By convention, a double notch marks the back.",
    },
    es: {
      title: "Piquete",
      match: "piquetes?",
      text: "Una pequeña marca en el borde de una pieza: un pequeño corte en el margen de costura. Los piquetes de dos piezas se enfrentan; se hacen coincidir antes de coser, y los bordes se unen en el sitio correcto.",
      note: "Por convención, un piquete doble indica la espalda.",
    },
    de: {
      title: "Knipsmarke",
      match: "Knipsmarken?|Passzeichen",
      text: "Ein kleines Zeichen am Rand eines Teils: ein kleiner Einschnitt in die Nahtzugabe. Die Knipsmarken zweier Teile liegen sich gegenüber; man legt sie vor dem Nähen aufeinander, und die Kanten treffen sich an der richtigen Stelle.",
      note: "Üblicherweise kennzeichnet eine doppelte Knipsmarke den Rücken.",
    },
  },
  "droit-fil": {
    en: { title: "Straight grain", match: "straight grain|grain lines?", text: "The direction of the warp threads, parallel to the selvedges: the one where the fabric deforms the least. Each piece carries a grain arrow, to lay parallel to the selvedge; cut askew, it twists and hangs badly." },
    es: { title: "Hilo recto", match: "hilo recto|al hilo", text: "El sentido de los hilos de urdimbre, paralelo a los orillos: aquel en que la tela se deforma menos. Cada pieza lleva una flecha de hilo recto, que se coloca paralela al orillo; cortada torcida, se retuerce y cae mal." },
    de: { title: "Fadenlauf", match: "Fadenl(?:auf|äufe)(?:pfeile?)?", text: "Die Richtung der Kettfäden, parallel zu den Webkanten: die, in der sich der Stoff am wenigsten verzieht. Jedes Teil trägt einen Fadenlaufpfeil, parallel zur Webkante zu legen; schief geschnitten verdreht es sich und fällt schlecht." },
  },
  laize: {
    en: {
      title: "Fabric width",
      match: "fabric widths?",
      text: "The width of the fabric, from one selvedge to the other. It is set by the loom that made it: fabric is bought by length, its width is given.",
      note: "{n:140:0} to {cm:150:0} most often; {cm:110:0} for some cottons.",
    },
    es: {
      title: "Ancho de la tela",
      match: "anchos? de (?:la )?tela",
      text: "El ancho de la tela, de un orillo al otro. Lo fija el telar que la fabricó: la tela se compra por largo, su ancho viene dado.",
      note: "De {n:140:0} a {cm:150:0} lo más habitual; {cm:110:0} para algunos algodones.",
    },
    de: {
      title: "Stoffbreite",
      match: "Stoffbreiten?",
      text: "Die Breite des Stoffs, von einer Webkante zur anderen. Sie wird vom Webstuhl bestimmt: Stoff wird nach Länge gekauft, seine Breite ist vorgegeben.",
      note: "Meist {n:140:0} bis {cm:150:0}; {cm:110:0} für manche Baumwollstoffe.",
    },
  },
  lisiere: {
    en: { title: "Selvedge", match: "selvedges?|selvages?", text: "The two long edges of the fabric, woven tighter: they do not fray. They give the direction of the straight grain, and no piece is cut in them." },
    es: { title: "Orillo", match: "orillos?", text: "Los dos bordes largos de la tela, tejidos más apretados: no se deshilachan. Dan la dirección del hilo recto, y no se corta ninguna pieza en ellos." },
    de: { title: "Webkante", match: "Webkanten?", text: "Die beiden Längskanten des Stoffs, dichter gewebt: Sie fransen nicht aus. Sie geben die Richtung des Fadenlaufs an, und kein Teil wird darin geschnitten." },
  },
  metrage: {
    en: { title: "Yardage", match: "yardages?", text: "The length of fabric to buy, measured along the selvedge. It depends on the fabric width: the wider the fabric, the more pieces fit side by side, and the less is needed." },
    es: { title: "Metraje", match: "metrajes?", text: "El largo de tela que hay que comprar, medido a lo largo del orillo. Depende del ancho: cuanto más ancha es la tela, más piezas caben una al lado de otra, y menos hace falta." },
    de: { title: "Stoffverbrauch", match: "Stoffverbrauch", text: "Die zu kaufende Stofflänge, entlang der Webkante gemessen. Sie hängt von der Stoffbreite ab: Je breiter der Stoff, desto mehr Teile passen nebeneinander und desto weniger braucht man." },
  },
  "plan-de-coupe": {
    en: { title: "Cutting layout", match: "cutting layouts?", text: "The arrangement of the pattern pieces on the fabric before cutting: all on the straight grain, and close together to waste as little as possible. Its length gives the yardage." },
    es: { title: "Plano de corte", match: "planos? de corte", text: "La disposición de las piezas del patrón sobre la tela antes de cortar: todas al hilo recto y juntas para desperdiciar lo menos posible. Su longitud da el metraje." },
    de: { title: "Zuschnittplan", match: "Zuschnittpläne?", text: "Die Anordnung der Schnittteile auf dem Stoff vor dem Zuschneiden: alle im Fadenlauf und dicht beieinander, um möglichst wenig zu verschwenden. Seine Länge ergibt den Stoffverbrauch." },
  },
  travers: {
    en: { title: "Crosswise", match: "crosswise", text: "A piece turned a quarter turn, across the width of the fabric (the direction of the weft). The fabric neither hangs nor stretches the same that way: it is only done for a piece wider than the fabric." },
    es: { title: "Al través", match: "al través", text: "Una pieza girada un cuarto de vuelta, en el ancho de la tela (el sentido de la trama). La tela no cae ni estira igual en ese sentido: solo se hace con una pieza más ancha que la tela." },
    de: { title: "Quer", match: "quer", text: "Ein um eine Vierteldrehung gedrehtes Teil, quer zur Stoffbreite (in Schussrichtung). Der Stoff fällt und dehnt sich so nicht gleich: Man macht es nur bei einem Teil, das breiter als der Stoff ist." },
  },
  retrait: {
    en: { title: "Shrinkage", match: "shrinkages?", text: "The shrinking of the fabric at its first wash: a few percent for a cotton, often more for a knit. So the fabric is washed before it is cut, and a little more of it is bought." },
    es: { title: "Encogimiento", match: "encogimientos?", text: "El encogimiento de la tela en el primer lavado: un pequeño porcentaje para un algodón, a menudo más para un punto. Por eso se lava la tela antes de cortarla, y se compra un poco más." },
    de: { title: "Einlaufen", match: "Einlaufen|eingelaufen", text: "Das Schrumpfen des Stoffs bei der ersten Wäsche: einige Prozent bei Baumwolle, bei Strick oft mehr. Darum wird der Stoff vor dem Zuschneiden gewaschen, und man kauft etwas mehr." },
  },
  chute: {
    en: { title: "Scrap", match: "scraps?", text: "A leftover piece of fabric, from an earlier cut: enough to try a stitch, a machine setting or a small assembly." },
    es: { title: "Retal", match: "retales?", text: "Un resto de tela, sobrante de un corte anterior: suficiente para probar una puntada, un ajuste de la máquina o un pequeño montaje." },
    de: { title: "Rest", match: "Reste?n?|Stoffreste?n?", text: "Ein übrig gebliebenes Stück Stoff von einem früheren Zuschnitt: genug, um einen Stich, eine Maschineneinstellung oder eine kleine Verarbeitung zu testen." },
  },
  montage: {
    en: { title: "Assembly", match: "assembly|sewing order", text: "The joining of the cut pieces: the order of the seams that makes them into a garment." },
    es: { title: "Montaje", match: "montajes?", text: "El ensamblaje de las piezas cortadas: el orden de las costuras que las convierte en una prenda." },
    de: { title: "Verarbeitung", match: "Verarbeitung|Nähreihenfolge", text: "Das Zusammenfügen der zugeschnittenen Teile: die Reihenfolge der Nähte, die sie zu einem Kleidungsstück machen." },
  },
  tuile: {
    en: { title: "Tiled pattern", match: "tiled", text: "A pattern larger than a sheet is spread over several pages, like tiles: they are printed at full scale, put together edge to edge by their marks, then the pieces are cut out." },
    es: { title: "Patrón en mosaico", match: "en mosaico", text: "Un patrón más grande que una hoja se reparte en varias páginas, como baldosas: se imprimen a escala 1, se unen borde con borde según sus marcas y luego se recortan las piezas." },
    de: { title: "Kachel-Schnittmuster", match: "zusammenzufügende Seiten", text: "Ein Schnittmuster, das größer als ein Blatt ist, wird wie Kacheln auf mehrere Seiten verteilt: Sie werden in Originalgröße gedruckt, an ihren Markierungen Kante an Kante zusammengefügt, dann werden die Teile ausgeschnitten." },
  },
  "chaine-et-trame": {
    en: { title: "Woven", match: "woven", text: "A woven fabric: two sets of threads cross at right angles. The warp threads run the whole length; the weft thread crosses them in the width, over, under. Stable and hardly stretchy — except on the bias." },
    es: { title: "Tejido plano", match: "tejidos? planos?", text: "Un tejido de calada: dos series de hilos se cruzan en ángulo recto. Los hilos de urdimbre recorren todo el largo; el hilo de trama los atraviesa en el ancho, por encima y por debajo. Estable y poco elástico — salvo al bies." },
    de: { title: "Webware", match: "Webware|gewebte?[mnrs]?", text: "Ein gewebter Stoff: Zwei Fadensysteme kreuzen sich im rechten Winkel. Die Kettfäden laufen die ganze Länge; der Schussfaden kreuzt sie in der Breite, drüber, drunter. Stabil und kaum dehnbar — außer im schrägen Fadenlauf." },
  },
  chaine: {
    en: { title: "Warp", match: "warps?", text: "The threads stretched along the length of the fabric, parallel to the selvedges. It is its most stable direction: that of the straight grain." },
    es: { title: "Urdimbre", match: "urdimbres?", text: "Los hilos tensados a lo largo de la tela, paralelos a los orillos. Es su sentido más estable: el del hilo recto." },
    de: { title: "Kette", match: "Kett(?:e|fäden?|faden)", text: "Die Fäden, die der Länge nach im Stoff gespannt sind, parallel zu den Webkanten. Es ist seine stabilste Richtung: die des Fadenlaufs." },
  },
  trame: {
    en: { title: "Weft", match: "wefts?", text: "The thread that crosses the fabric in its width, from one selvedge to the other, going over and under the warp threads. This direction gives a little more than the warp." },
    es: { title: "Trama", match: "tramas?", text: "El hilo que atraviesa la tela en su ancho, de un orillo al otro, pasando por encima y por debajo de los hilos de urdimbre. Este sentido cede un poco más que la urdimbre." },
    de: { title: "Schuss", match: "Schuss(?:faden|fäden)?", text: "Der Faden, der den Stoff in der Breite durchquert, von einer Webkante zur anderen, über und unter den Kettfäden. Diese Richtung gibt etwas mehr nach als die Kette." },
  },
  maille: {
    en: {
      title: "Knit",
      match: "knits?",
      text: "A knitted fabric: a single thread forms loops hooked into one another, instead of threads that cross. That is where its stretch comes from, even without elastic yarn — T-shirts, jumpers, joggers.",
      note: "A knit has a direction (its Vs point down): all the pieces are cut the same way.",
    },
    es: {
      title: "Punto",
      match: "puntos?|tejidos? de punto",
      text: "Un tejido de punto: un solo hilo forma bucles enganchados unos a otros, en lugar de hilos que se cruzan. De ahí su elasticidad, incluso sin hilo elástico — camisetas, jerséis, chándales.",
      note: "Un punto tiene un sentido (sus V apuntan hacia abajo): todas las piezas se cortan en el mismo.",
    },
    de: {
      title: "Strick",
      match: "Strick(?:ware|stoffe?)?|Maschenware",
      text: "Ein gestrickter Stoff: Ein einziger Faden bildet ineinander gehängte Maschen, statt sich kreuzender Fäden. Daher kommt seine Dehnbarkeit, auch ohne elastisches Garn — T-Shirts, Pullover, Jogginghosen.",
      note: "Strick hat eine Richtung (seine Vs zeigen nach unten): Alle Teile werden in dieselbe Richtung geschnitten.",
    },
  },
  colonne: {
    en: { title: "Wale", match: "wales?", text: "In a knit, a line of loops along the length of the fabric: the equivalent of the warp of a woven." },
    es: { title: "Columna de puntos", match: "columnas?", text: "En un punto, una fila de bucles a lo largo del tejido: el equivalente de la urdimbre de un tejido plano." },
    de: { title: "Maschenstäbchen", match: "Maschenstäbchen", text: "Bei Strick eine Reihe von Maschen in der Länge des Stoffs: das Gegenstück zur Kette einer Webware." },
  },
  rangee: {
    en: { title: "Course", match: "courses?", text: "In a knit, a row of loops across the width of the fabric: the equivalent of the weft. It is the direction in which a knit stretches the most." },
    es: { title: "Pasada", match: "pasadas?", text: "En un punto, una línea de bucles a lo ancho del tejido: el equivalente de la trama. Es el sentido en que un punto se estira más." },
    de: { title: "Maschenreihe", match: "Maschenreihen?", text: "Bei Strick eine Reihe von Maschen quer zur Stoffbreite: das Gegenstück zum Schuss. In dieser Richtung dehnt sich Strick am meisten." },
  },
  velours: {
    en: { title: "Velvet", match: "velvets?", text: "A fabric covered with raised pile. The pile lies one way: against it, the colour looks darker. So all the pieces are cut the same way." },
    es: { title: "Terciopelo", match: "terciopelos?", text: "Una tela cubierta de pelo levantado. Ese pelo está tumbado en un sentido: a contrapelo, el color parece más oscuro. Por eso todas las piezas se cortan en el mismo sentido." },
    de: { title: "Samt", match: "Samte?", text: "Ein mit erhabenem Flor bedeckter Stoff. Der Flor liegt in eine Richtung: dagegen wirkt die Farbe dunkler. Darum werden alle Teile in dieselbe Richtung geschnitten." },
  },
  armure: {
    en: { title: "Weave", match: "weaves?", text: "The way the threads interlace: plain, twill or satin for a woven; jersey, rib or piqué for a knit. With the same thread, it makes the look, the suppleness and the strength of the fabric." },
    es: { title: "Ligamento", match: "ligamentos?", text: "La forma en que se entrecruzan los hilos: tafetán, sarga o raso para un tejido plano; punto liso, canalé o piqué para un punto. Con el mismo hilo, es lo que da el aspecto, la flexibilidad y la resistencia de la tela." },
    de: { title: "Bindung", match: "Bindung(?:en)?", text: "Die Art, wie die Fäden sich verkreuzen: Leinwand, Köper oder Satin bei Webware; Jersey, Rippe oder Piqué bei Strick. Mit demselben Faden bestimmt sie Aussehen, Geschmeidigkeit und Festigkeit des Stoffs." },
  },
  toile: {
    en: { title: "Plain weave", match: "plain weaves?", text: "The simplest weave: the weft passes over one warp thread, under the next, and the other way round on the next row. A flat, strong fabric, the same on both sides — poplin, batiste, cotton sheeting." },
    es: { title: "Tafetán", match: "tafetanes?|tafetán", text: "El ligamento más sencillo: el hilo de trama pasa por encima de un hilo de urdimbre, por debajo del siguiente, y al revés en la pasada siguiente. Una tela plana, resistente, igual por los dos lados — popelín, batista, sábana de algodón." },
    de: { title: "Leinwandbindung", match: "Leinwandbindung(?:en)?", text: "Die einfachste Bindung: Der Schuss geht über einen Kettfaden, unter den nächsten, und in der nächsten Reihe umgekehrt. Ein flacher, fester Stoff, auf beiden Seiten gleich — Popeline, Batist, Baumwollnessel." },
  },
  serge: {
    en: {
      title: "Twill",
      match: "twills?",
      text: "A weave whose crossings shift by one thread at each row: they draw diagonal ribs. Denser and more supple than a plain weave — jeans, gabardine, chinos.",
      note: "3/1: the warp thread passes over three wefts, then under one.",
    },
    es: {
      title: "Sarga",
      match: "sargas?",
      text: "Un ligamento cuyos cruces se desplazan un hilo en cada pasada: dibujan canales en diagonal. Más denso y más flexible que un tafetán — vaqueros, gabardina, chinos.",
      note: "3/1: el hilo de urdimbre pasa por encima de tres tramas y luego por debajo de una.",
    },
    de: {
      title: "Köper",
      match: "Köper(?:bindung)?",
      text: "Eine Bindung, deren Kreuzungen sich in jeder Reihe um einen Faden verschieben: Sie zeichnen diagonale Grate. Dichter und geschmeidiger als Leinwand — Jeans, Gabardine, Chinos.",
      note: "3/1: Der Kettfaden geht über drei Schussfäden, dann unter einen.",
    },
  },
  satin: {
    en: {
      title: "Satin",
      match: "satins?",
      text: "A weave with few, scattered crossings: the threads float a long way on the surface, which becomes smooth and shiny. Fluid, but fragile, and slippery under the needle.",
      note: "5-harness: the pattern repeats every five threads.",
    },
    es: {
      title: "Raso",
      match: "rasos?|satén",
      text: "Un ligamento de cruces escasos y dispersos: los hilos flotan largo rato en la superficie, que queda lisa y brillante. Fluido, pero frágil, y resbaladizo bajo la aguja.",
      note: "5 lizos: el motivo se repite cada cinco hilos.",
    },
    de: {
      title: "Satin",
      match: "Satins?",
      text: "Eine Bindung mit wenigen, verstreuten Kreuzungen: Die Fäden flottieren weit an der Oberfläche, die glatt und glänzend wird. Fließend, aber empfindlich und rutschig unter der Nadel.",
      note: "5-bindig: Das Muster wiederholt sich alle fünf Fäden.",
    },
  },
  jersey: {
    en: { title: "Jersey", match: "jerseys?", text: "The most common knit, the T-shirt's: Vs on the right side, waves on the wrong side. Thin, stretchy mostly in the width; its edges curl up once cut." },
    es: { title: "Punto liso", match: "puntos? lisos?|punto jersey", text: "El punto más corriente, el de la camiseta: V por el derecho, ondas por el revés. Fino, elástico sobre todo a lo ancho; sus bordes se enrollan una vez cortados." },
    de: { title: "Jersey", match: "Jerseys?", text: "Der häufigste Strick, der des T-Shirts: Vs auf der rechten Seite, Wellen auf der linken. Dünn, vor allem in der Breite dehnbar; seine Kanten rollen sich nach dem Schneiden ein." },
  },
  "bord-cote": {
    en: {
      title: "Rib knit",
      match: "rib(?: knit)?s?",
      text: "A very stretchy knit where wales on the right side and on the wrong side alternate: they form raised ribs. It draws in by itself — collars, cuffs, jumper hems.",
      note: "2×2: two wales on the right side, two on the wrong side.",
    },
    es: {
      title: "Canalé",
      match: "canalés?",
      text: "Un punto muy elástico donde se alternan columnas del derecho y del revés: forman canales en relieve. Se recoge por sí solo — cuellos, puños, bajos de jersey.",
      note: "2×2: dos columnas del derecho, dos del revés.",
    },
    de: {
      title: "Rippstrick",
      match: "Rippstrick|Bündchen(?:ware)?",
      text: "Ein sehr dehnbarer Strick, bei dem sich rechte und linke Maschenstäbchen abwechseln: Sie bilden erhabene Rippen. Er zieht sich von selbst zusammen — Kragen, Bündchen, Pulloversäume.",
      note: "2×2: zwei Maschenstäbchen rechts, zwei links.",
    },
  },
  pique: {
    en: { title: "Piqué", match: "piqués?", text: "A textured knit with small cells (the “honeycomb”): the polo shirt's. Thicker and more stable than a jersey, it stretches less." },
    es: { title: "Piqué", match: "piqués?", text: "Un punto en relieve, de pequeñas celdas (el «nido de abeja»): el del polo. Más grueso y más estable que el punto liso, estira menos." },
    de: { title: "Piqué", match: "Piqués?", text: "Ein strukturierter Strick mit kleinen Waben: der des Poloshirts. Dicker und stabiler als Jersey, dehnt er sich weniger." },
  },
  jauge: {
    en: {
      title: "Gauge",
      match: "gauges?",
      text: { cm: "The fineness of a knit: the number of needles per inch (2.54 cm) of the machine that made it. The higher it is, the finer the knit.", in: "The fineness of a knit: the number of needles per inch of the machine that made it. The higher it is, the finer the knit." },
      note: "Gauge 5: chunky jumper knit. Gauge 28: fine T-shirt jersey.",
    },
    es: {
      title: "Galga",
      match: "galgas?",
      text: { cm: "La finura de un punto: el número de agujas por pulgada (2,54 cm) de la máquina que lo hizo. Cuanto más alta, más fino es el punto.", in: "La finura de un punto: el número de agujas por pulgada de la máquina que lo hizo. Cuanto más alta, más fino es el punto." },
      note: "Galga 5: punto grueso de jersey. Galga 28: punto liso fino de camiseta.",
    },
    de: {
      title: "Feinheit",
      match: "Feinheit(?:en)?",
      text: { cm: "Die Feinheit eines Stricks: die Anzahl der Nadeln pro Zoll (2,54 cm) der Maschine, die ihn hergestellt hat. Je höher, desto feiner der Strick.", in: "Die Feinheit eines Stricks: die Anzahl der Nadeln pro Zoll der Maschine, die ihn hergestellt hat. Je höher, desto feiner der Strick." },
      note: "Feinheit 5: grober Pulloverstrick. Feinheit 28: feiner T-Shirt-Jersey.",
    },
  },
  grammage: {
    en: {
      title: "Fabric weight",
      match: "fabric weights?",
      text: "The weight of the fabric, in grams per square metre. It tells what you have in hand, whatever the material.",
      note: "Light under 120 g/m² (voile, fine poplin); medium from 150 to 200 (T-shirt, shirt); heavy over 300 (denim, fleece).",
    },
    es: {
      title: "Gramaje",
      match: "gramajes?",
      text: "El peso de la tela, en gramos por metro cuadrado. Dice lo que se tiene entre manos, sea cual sea el material.",
      note: "Ligera por debajo de 120 g/m² (gasa, popelín fino); media de 150 a 200 (camiseta, camisa); pesada por encima de 300 (vaquero, felpa).",
    },
    de: {
      title: "Flächengewicht",
      match: "Flächengewichte?",
      text: "Das Gewicht des Stoffs in Gramm pro Quadratmeter. Es sagt, was man in der Hand hat, egal welches Material.",
      note: "Leicht unter 120 g/m² (Voile, feine Popeline); mittel von 150 bis 200 (T-Shirt, Hemd); schwer über 300 (Denim, Fleece).",
    },
  },
  rigidite: {
    en: {
      title: "Bending rigidity",
      match: "(?:bending )?rigidity|stiffness",
      text: "The fabric's resistance to bending, measured in a laboratory. Low, it collapses into many fine folds (satin, viscose); high, it holds its shape and makes large round folds (denim, heavy canvas).",
      note: "It is what, with the weight, makes the drape of the simulated garment.",
    },
    es: {
      title: "Rigidez a la flexión",
      match: "rigidez(?: a la flexión)?",
      text: "La resistencia de la tela a doblarse, medida en laboratorio. Baja, se desploma en pliegues finos y numerosos (raso, viscosa); alta, mantiene su forma y hace grandes pliegues redondos (vaquero, lona gruesa).",
      note: "Es ella, con el gramaje, la que da la caída de la prenda simulada.",
    },
    de: {
      title: "Biegesteifigkeit",
      match: "Biegesteifigkeit|Steifigkeit",
      text: "Der Widerstand des Stoffs gegen Biegen, im Labor gemessen. Niedrig fällt er in viele feine Falten (Satin, Viskose); hoch hält er seine Form und bildet große runde Falten (Denim, schweres Canvas).",
      note: "Sie bestimmt mit dem Gewicht den Fall des simulierten Kleidungsstücks.",
    },
  },
  tombe: {
    en: { title: "Drape", match: "drape", text: "The way the fabric hangs and folds under its own weight: fluid, supple, structured or stiff. It comes from its weight and its bending rigidity." },
    es: { title: "Caída", match: "caídas?|drapead[oa]s?", text: "La forma en que la tela cuelga y hace pliegues bajo su propio peso: fluida, flexible, estructurada o rígida. Viene de su gramaje y de su rigidez a la flexión." },
    de: { title: "Fall", match: "Fall", text: "Die Art, wie der Stoff unter seinem eigenen Gewicht fällt und Falten wirft: fließend, geschmeidig, strukturiert oder steif. Er ergibt sich aus Gewicht und Biegesteifigkeit." },
  },
  elasticite: {
    en: { title: "Stretch", match: "stretch", text: "How much the fabric lengthens when pulled, as a percentage of its length. It changes with the direction: a knit gives mostly in its width; a woven, hardly at all — unless it contains elastane." },
    es: { title: "Elasticidad", match: "elasticidad(?:es)?", text: "Cuánto se alarga la tela cuando se tira de ella, en porcentaje de su longitud. Cambia según el sentido: un punto cede sobre todo a lo ancho; un tejido plano, casi nada — salvo si contiene elastano." },
    de: { title: "Dehnung", match: "Dehnung|dehnbar", text: "Wie sehr sich der Stoff unter Zug verlängert, in Prozent seiner Länge. Sie hängt von der Richtung ab: Strick gibt vor allem in der Breite nach; Webware kaum — außer sie enthält Elasthan." },
  },
  stature: {
    en: { title: "Height", match: "height", text: "The height of the body standing, barefoot, from the floor to the top of the head. A pattern is drawn for a height: it places the waist, the hips and the lengths." },
    es: { title: "Estatura", match: "estaturas?", text: "La altura del cuerpo de pie, descalzo, del suelo a la coronilla. Un patrón se traza para una estatura: es la que sitúa la cintura, las caderas y los largos." },
    de: { title: "Körpergröße", match: "Höhe", text: "Die Höhe des stehenden Körpers, barfuß, vom Boden bis zum Scheitel. Ein Schnittmuster wird für eine Körpergröße gezeichnet: Sie legt Taille, Hüfte und Längen fest." },
  },
  carrure: {
    en: { title: "Shoulder width", match: "shoulder widths?", text: "The width of the shoulders, from one shoulder point to the other. It sets the length of the shoulder seams and the position of the armholes." },
    es: { title: "Ancho de hombros", match: "anchos? de hombros", text: "La anchura de los hombros, de un punto del hombro al otro. Fija la longitud de las costuras del hombro y la posición de las sisas." },
    de: { title: "Schulterbreite", match: "Schulterbreiten?", text: "Die Breite der Schultern, von einem Schulterpunkt zum anderen. Sie bestimmt die Länge der Schulternähte und die Lage der Armlöcher." },
  },
  "nuque-taille": {
    en: { title: "Nape to waist", match: "nape[- ]to[- ]waist", text: "The height of the back, from the prominent bone at the base of the neck down to the waist. It places the waistline of the garment." },
    es: { title: "Largo nuca-cintura", match: "(?:largo )?nuca[- ]cintura", text: "La altura de la espalda, desde el hueso saliente de la base de la nuca hasta la cintura. Sitúa la línea de cintura de la prenda." },
    de: { title: "Rückenlänge", match: "Rückenlängen?", text: "Die Höhe des Rückens, vom vorstehenden Knochen am Halsansatz bis zur Taille. Sie legt die Taillenlinie des Kleidungsstücks fest." },
  },
  "tour-de-poitrine": {
    en: { title: "Bust", match: "bust girths?", text: "The girth of the chest at the fullest of the bust, the tape well horizontal, passed under the arms." },
    es: { title: "Contorno de pecho", match: "contornos? de pecho", text: "El contorno del torso en la parte más prominente del pecho, la cinta bien horizontal, pasada por debajo de los brazos." },
    de: { title: "Brust", match: "Brustumf(?:ang|änge)|Oberweite", text: "Der Umfang des Brustkorbs an der stärksten Stelle der Brust, das Maßband schön waagerecht, unter den Armen durchgeführt." },
  },
  "tour-de-taille": {
    en: { title: "Waist", match: "waist girths?", text: "The girth of the torso at its narrowest, between the ribs and the hips." },
    es: { title: "Contorno de cintura", match: "contornos? de cintura", text: "El contorno del torso en su parte más estrecha, entre las costillas y las caderas." },
    de: { title: "Taille", match: "Taillenumf(?:ang|änge)", text: "Der Umfang des Rumpfes an seiner schmalsten Stelle, zwischen Rippen und Hüften." },
  },
  "tour-de-hanches": {
    en: { title: "Hips", match: "hip girths?", text: "The girth of the pelvis at its fullest, buttocks included — about {cm:20:0} below the waist." },
    es: { title: "Contorno de cadera", match: "contornos? de caderas?", text: "El contorno de la pelvis en su parte más ancha, glúteos incluidos — unos {cm:20:0} por debajo de la cintura." },
    de: { title: "Hüfte", match: "Hüftumf(?:ang|änge)", text: "Der Umfang des Beckens an seiner stärksten Stelle, Gesäß inbegriffen — etwa {cm:20:0} unter der Taille." },
  },
  "cadre-broderie": {
    en: { title: "Hoop", match: "hoops?", text: "The two rings (or frames) that hold the fabric taut under the embroidery machine's needle. The design must fit inside it: its size is that of the machine's largest hoop.", note: "The fabric is taut, not stretched: fabric pulled out of shape in the hoop draws back once out of it, and the design puckers." },
    es: { title: "Bastidor", match: "bastidor(?:es)?", text: "Los dos aros (o marcos) que sujetan la tela bien tensa bajo la aguja de la bordadora. El motivo debe caber dentro: su tamaño es el del bastidor más grande de la máquina.", note: "La tela queda tensa, no estirada: una tela deformada en el bastidor se encoge al sacarla, y el motivo se arruga." },
    de: { title: "Stickrahmen", match: "Stickrahmens?|Rahmens?", text: "Die zwei Ringe (oder Rahmen), die den Stoff straff unter der Nadel der Stickmaschine halten. Das Motiv muss hineinpassen: seine Größe ist die des größten Rahmens der Maschine.", note: "Der Stoff ist straff, nicht gedehnt: Im Rahmen verzogener Stoff zieht sich danach zusammen, und das Motiv wirft Falten." },
  },
  "densite-broderie": {
    en: { title: "Density", match: "density", text: "The spacing between two rows of stitches in an embroidered area. Close together, they cover the fabric well but stiffen it; further apart, the embroidery is softer and lets the fabric show.", note: "About 0.4 mm to cover; wider on a thin fabric, so that it does not pucker." },
    es: { title: "Densidad", match: "densidad(?:es)?", text: "La separación entre dos pasadas de puntadas de una superficie bordada. Juntas, cubren bien la tela pero la endurecen; separadas, el bordado es más flexible y deja ver la tela.", note: "Unos 0,4 mm para cubrir; más en una tela fina, para que no se frunza." },
    de: { title: "Dichte", match: "Dichte", text: "Der Abstand zwischen zwei Stichreihen einer gestickten Fläche. Eng gesetzt decken sie den Stoff gut, machen ihn aber steif; weiter auseinander ist die Stickerei weicher und lässt den Stoff durchscheinen.", note: "Etwa 0,4 mm zum Decken; bei dünnem Stoff weiter, damit er sich nicht kräuselt." },
  },
  "longueur-point": {
    en: { title: "Stitch length", match: "stitch lengths?", text: "The length of each stitch the machine makes, from one needle hole to the next. Short, they follow curves well; long, they shine more but snag.", note: "0.3 to 7 mm: shorter, the needle pierces the same spot too often; longer, the thread floats and catches." },
    es: { title: "Largo de puntada", match: "largos? de puntadas?", text: "La longitud de cada puntada que da la máquina, de un pinchazo de la aguja al siguiente. Cortas, siguen bien las curvas; largas, brillan más pero se enganchan.", note: "De 0,3 a 7 mm: más corta, la aguja pincha demasiado en el mismo sitio; más larga, el hilo queda suelto y se engancha." },
    de: { title: "Stichlänge", match: "Stichlängen?", text: "Die Länge jedes Stichs der Maschine, von einem Nadeleinstich zum nächsten. Kurze folgen Kurven gut; lange glänzen mehr, bleiben aber hängen.", note: "0,3 bis 7 mm: kürzer sticht die Nadel zu oft an dieselbe Stelle; länger liegt der Faden lose und bleibt hängen." },
  },
  "direction-rangs": {
    en: { title: "Row direction", match: "(?:row direction|rows?)", text: "The angle of the rows of stitches that fill an area. They reflect the light according to their direction: two areas of the same colour, embroidered in two directions, stand apart." },
    es: { title: "Dirección de las pasadas", match: "(?:dirección de las )?pasadas?", text: "El ángulo de las pasadas de puntadas que rellenan una superficie. Reflejan la luz según su sentido: dos superficies del mismo color, bordadas en dos direcciones, se distinguen." },
    de: { title: "Stichrichtung", match: "Stichrichtung|Reihen", text: "Der Winkel der Stichreihen, die eine Fläche füllen. Sie spiegeln das Licht je nach Richtung: Zwei gleichfarbige Flächen, in zwei Richtungen gestickt, heben sich voneinander ab." },
  },
  "sous-couche": {
    en: { title: "Underlay", match: "underlays?", text: "Light stitches embroidered first, under the fill, often across it. They hold the fabric flat, stop pile or loops from poking through and give the top stitches some relief.", note: "Useful on knits, velvet, terry; useless on a small fine design." },
    es: { title: "Capa base", match: "capas? base", text: "Puntadas ligeras bordadas primero, bajo el relleno, a menudo al través. Aplanan la tela, impiden que el pelo o las mallas asomen y dan relieve a las puntadas de encima.", note: "Útil en punto, terciopelo, rizo; inútil en un motivo pequeño y fino." },
    de: { title: "Unterlage", match: "Unterlagen?", text: "Leichte Stiche, die zuerst unter die Füllung gestickt werden, oft quer zu ihr. Sie drücken den Stoff flach, verhindern, dass Flor oder Maschen durchkommen, und geben den oberen Stichen Relief.", note: "Nützlich bei Strick, Samt, Frottee; unnötig bei einem kleinen feinen Motiv." },
  },
  "changement-fil": {
    en: { title: "Thread change", match: "thread changes?", text: "The moment the machine stops so that the next colour can be threaded. Each colour of the design needs one.", note: "Single-needle machines stop at each one: fewer colours make a faster embroidery." },
    es: { title: "Cambio de hilo", match: "cambios? de hilo", text: "El momento en que la máquina se detiene para enhebrar el color siguiente. Cada color del motivo necesita uno.", note: "Las máquinas de una aguja se detienen en cada uno: menos colores, un bordado más rápido." },
    de: { title: "Garnwechsel", match: "Garnwechsel", text: "Der Moment, in dem die Maschine anhält, damit die nächste Farbe eingefädelt wird. Jede Farbe des Motivs braucht einen.", note: "Einnadelmaschinen halten bei jedem an: weniger Farben ergeben eine schnellere Stickerei." },
  },
  saut: {
    en: { title: "Jump", match: "jumps?", text: "A move of the needle without embroidering, from one area of the design to another: it leaves a thread stretched on the surface, to trim after embroidering.", note: "Some machines trim them by themselves; otherwise, embroidery scissors." },
    es: { title: "Salto", match: "saltos?", text: "Un desplazamiento de la aguja sin bordar, de una zona del motivo a otra: deja un hilo tenso en la superficie, que hay que cortar tras bordar.", note: "Algunas máquinas los cortan solas; si no, unas tijeras de bordar." },
    de: { title: "Sprung", match: "Sprünge|Sprung", text: "Eine Bewegung der Nadel ohne Sticken, von einem Bereich des Motivs zum anderen: Sie hinterlässt einen gespannten Faden auf der Oberfläche, der nach dem Sticken abgeschnitten wird.", note: "Manche Maschinen schneiden ihn selbst ab; sonst eine Stickschere." },
  },
  numerisation: {
    en: { title: "Digitizing", match: "digitiz(?:ing|ers?|ation)", text: "Turning an image into embroidery stitches: choosing the areas, the order, the direction and the density of the rows. It is a craft: the digitizer adapts each design to its fabric.", note: "Here it is automatic: good results on a logo in bold colours, less so on a photo or very fine details." },
    es: { title: "Digitalización", match: "digitaliza(?:ción|ciones|dor(?:es)?)", text: "Convertir una imagen en puntadas de bordado: elegir las zonas, el orden, la dirección y la densidad de las pasadas. Es un oficio: el digitalizador adapta cada motivo a su tela.", note: "Aquí es automática: buenos resultados con un logotipo de colores francos, menos con una foto o detalles muy finos." },
    de: { title: "Punchen", match: "Punchen|Puncher[sn]?", text: "Ein Bild in Stickstiche umwandeln: Bereiche, Reihenfolge, Richtung und Dichte der Reihen wählen. Es ist ein Handwerk: Der Puncher passt jedes Motiv seinem Stoff an.", note: "Hier geschieht es automatisch: gute Ergebnisse bei einem Logo in kräftigen Farben, weniger bei einem Foto oder sehr feinen Details." },
  },
  "entoilage-broderie": {
    en: { title: "Embroidery stabiliser", match: "stabili[sz]ers?", text: "A non-woven backing placed under the fabric, in the hoop: it supports it while the needle pierces it thousands of times, and keeps it from puckering or stretching.", note: "Tear-away for a woven, cut-away for a knit, wash-away for a thin fabric." },
    es: { title: "Entretela de bordado", match: "entretelas?(?: de bordado)?", text: "Una tela no tejida colocada bajo la tela, en el bastidor: la sostiene mientras la aguja pincha miles de veces, y evita que se frunza o se deforme.", note: "Desgarrable para un tejido plano, recortable para un punto, hidrosoluble para una tela fina." },
    de: { title: "Stickvlies", match: "Stickvliese?", text: "Ein Vlies unter dem Stoff, im Rahmen: Es stützt ihn, während die Nadel tausendfach einsticht, und verhindert, dass er sich kräuselt oder verzieht.", note: "Reißvlies für Webware, Schneidevlies für Strick, wasserlöslich für dünne Stoffe." },
  },
  "palette-fils": {
    en: { title: "Thread palette", match: "palettes?", text: "The colour chart of a brand of embroidery threads (Brother, Madeira, Isacord…): each colour has a number in it, which the machine shows to say which thread to put on." },
    es: { title: "Paleta de hilos", match: "paletas?(?: de hilos)?", text: "La carta de colores de una marca de hilos de bordar (Brother, Madeira, Isacord…): cada color tiene un número, que la máquina muestra para indicar qué hilo enhebrar." },
    de: { title: "Garnpalette", match: "Paletten?|Garnpaletten?", text: "Die Farbkarte einer Stickgarnmarke (Brother, Madeira, Isacord…): Jede Farbe hat eine Nummer, die die Maschine anzeigt, um zu sagen, welches Garn einzufädeln ist." },
  },
  "compensation-traction": {
    en: { title: "Pull compensation", match: "pull compensation", text: "As it tightens, the thread pulls the fabric towards the inside of the design: an embroidered shape comes out a little narrower than drawn, leaving gaps against its neighbours. So each row is run a touch past the edge.", note: "0.15 to 0.3 mm most often; more on a knit or a soft fabric, which draws in more." },
    es: { title: "Compensación de tirón", match: "compensaci(?:ón|ones) de tirón", text: "El hilo, al apretarse, tira de la tela hacia el interior del motivo: una forma bordada sale algo más estrecha que dibujada, y deja huecos con sus vecinas. Por eso cada pasada sobrepasa un poco el borde.", note: "De 0,15 a 0,3 mm casi siempre; más en un punto o una tela blanda, que se encoge más." },
    de: { title: "Zugausgleich", match: "Zugausgleich", text: "Der Faden zieht den Stoff beim Anziehen zur Mitte des Motivs: Eine gestickte Form wird etwas schmaler als gezeichnet und lässt Lücken zu ihren Nachbarn. Darum läuft jede Reihe ein wenig über den Rand hinaus.", note: "Meist 0,15 bis 0,3 mm; mehr bei Strick oder weichem Stoff, der sich stärker zusammenzieht." },
  },
  "colonne-satin": {
    en: { title: "Satin column", match: "satin(?: columns?| stitch(?:es)?)?", text: "A narrow stroke — the stem of a letter, an outline — embroidered with stitches crossing it from edge to edge, side by side, never piercing the middle: the surface is smooth, shiny and full. It is what makes letters crisp.", note: "Up to 7 mm wide; beyond that, the long threads snag and the shape is embroidered as a fill." },
    es: { title: "Columna de satén", match: "columnas? de satén|(?:puntadas? de )?satén", text: "Un trazo estrecho — el palo de una letra, un contorno — bordado con puntadas que lo cruzan de un borde a otro, una junto a otra, sin pinchar en el centro: la superficie queda lisa, brillante y llena. Es lo que da letras nítidas.", note: "Hasta 7 mm de ancho; más allá, los hilos largos se enganchan y la forma se borda como relleno." },
    de: { title: "Satinsäule", match: "Satinsäulen?|Satin(?:stich(?:e)?)?", text: "Ein schmaler Strich — der Schaft eines Buchstabens, eine Kontur —, mit Stichen gestickt, die ihn von Rand zu Rand queren, Seite an Seite, ohne in der Mitte einzustechen: Die Fläche wird glatt, glänzend und voll. So werden Buchstaben sauber.", note: "Bis 7 mm breit; darüber bleiben die langen Fäden hängen, und die Form wird als Füllung gestickt." },
  },
};
