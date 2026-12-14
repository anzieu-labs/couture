import type { GlossaryText } from "./glossary";

/**
 * The glossary (lib/glossary.ts) in English and Spanish, by the id of each word: its title, the
 * forms it is found under in a text (a regular expression, as `match`), what it is and what to
 * know. Lengths are written as in the French: `{cm:1.5}`, `{n:0.6}`.
 */
type Entry = { title: string; match: string; text: GlossaryText; note?: GlossaryText };

export const GLOSSARY_TEXT: Record<string, { en: Entry; es: Entry }> = {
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
  },
  encolure: {
    en: { title: "Neckline", match: "necklines?", text: "The opening the head goes through, and the edge of the garment that goes round the neck. The lower it is, the deeper the neckline." },
    es: { title: "Escote", match: "escotes?", text: "La abertura por donde pasa la cabeza, y el borde de la prenda que rodea el cuello. Cuanto más se baja, más profundo es el escote." },
  },
  emmanchure: {
    en: { title: "Armhole", match: "armholes?", text: "The opening of the bodice where the sleeve is sewn in — or where the arm comes out, on a tank top. It is the curve from the shoulder point to the underarm." },
    es: { title: "Sisa", match: "sisas?", text: "La abertura del cuerpo donde se cose la manga — o por donde sale el brazo, en una camiseta de tirantes. Es la curva que va del punto del hombro al bajo del brazo." },
  },
  "tete-de-manche": {
    en: { title: "Sleeve cap", match: "sleeve caps?", text: "The rounded top of the sleeve, sewn into the armhole. High, the sleeve hangs along the body; low, it goes out more horizontally and leaves the arm freer." },
    es: { title: "Copa de la manga", match: "copas? de (?:la )?manga", text: "La parte alta redondeada de la manga, que se cose en la sisa. Alta, la manga cae a lo largo del cuerpo; baja, sale más en horizontal y deja el brazo más libre." },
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
  },
  evasement: {
    en: { title: "Flare", match: "flares?|flared", text: "The widening of the garment towards the hem: from the hip down, the side seam moves away from the vertical.", note: "Given per side, measured at the hem of the garment." },
    es: { title: "Vuelo", match: "vuelos?|con vuelo", text: "El ensanchamiento de la prenda hacia abajo: a partir de la cadera, la costura del costado se aparta de la vertical.", note: "Se da por lado, medido en el bajo de la prenda." },
  },
  pince: {
    en: { title: "Dart", match: "darts?", text: "A fold sewn to a point, which takes fabric away where the body curves in (the waist) and leaves volume where it curves out (bust, hips). It is what shapes a flat fabric." },
    es: { title: "Pinza", match: "pinzas?", text: "Un pliegue cosido en punta, que quita tela donde el cuerpo se ahueca (la cintura) y deja volumen donde se abomba (pecho, caderas). Es lo que da forma a una tela plana." },
  },
  fronce: {
    en: { title: "Gathers", match: "gathers?|gathered", text: "Fabric drawn up onto a length shorter than its own: it forms small tight folds, and fullness below." },
    es: { title: "Frunces", match: "frunces?|fruncid[oa]s?", text: "Tela recogida sobre una longitud más corta que la suya: forma pequeños pliegues apretados y volumen por debajo." },
  },
  "taille-naturelle": {
    en: { title: "Natural waist", match: "natural waist", text: "The waist of the body, at the narrowest of the torso, between the ribs and the hips — as opposed to a low waist, worn on the hips." },
    es: { title: "Cintura natural", match: "cintura natural", text: "La cintura del cuerpo, en lo más estrecho del torso, entre las costillas y las caderas — por oposición a un talle bajo, llevado sobre las caderas." },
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
  },
  "ligne-de-couture": {
    en: { title: "Stitching line", match: "stitching lines?", text: "The line the stitch follows: the outline of the piece once the garment is sewn. It is the one that is drawn; the cutting line follows from it." },
    es: { title: "Línea de costura", match: "líneas? de costura", text: "El trazado por donde pasa la puntada: el contorno de la pieza una vez cosida la prenda. Es la que se dibuja; el corte se deduce de ella." },
  },
  "ligne-de-coupe": {
    en: { title: "Cutting line", match: "cutting lines?", text: "The line the scissors follow: the stitching line, plus the seam or hem allowance." },
    es: { title: "Línea de corte", match: "líneas? de corte", text: "El trazado que siguen las tijeras: la línea de costura, más el margen de costura o de dobladillo." },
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
  },
  "droit-fil": {
    en: { title: "Straight grain", match: "straight grain|grain lines?", text: "The direction of the warp threads, parallel to the selvedges: the one where the fabric deforms the least. Each piece carries a grain arrow, to lay parallel to the selvedge; cut askew, it twists and hangs badly." },
    es: { title: "Hilo recto", match: "hilo recto|al hilo", text: "El sentido de los hilos de urdimbre, paralelo a los orillos: aquel en que la tela se deforma menos. Cada pieza lleva una flecha de hilo recto, que se coloca paralela al orillo; cortada torcida, se retuerce y cae mal." },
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
  },
  lisiere: {
    en: { title: "Selvedge", match: "selvedges?|selvages?", text: "The two long edges of the fabric, woven tighter: they do not fray. They give the direction of the straight grain, and no piece is cut in them." },
    es: { title: "Orillo", match: "orillos?", text: "Los dos bordes largos de la tela, tejidos más apretados: no se deshilachan. Dan la dirección del hilo recto, y no se corta ninguna pieza en ellos." },
  },
  metrage: {
    en: { title: "Yardage", match: "yardages?", text: "The length of fabric to buy, measured along the selvedge. It depends on the fabric width: the wider the fabric, the more pieces fit side by side, and the less is needed." },
    es: { title: "Metraje", match: "metrajes?", text: "El largo de tela que hay que comprar, medido a lo largo del orillo. Depende del ancho: cuanto más ancha es la tela, más piezas caben una al lado de otra, y menos hace falta." },
  },
  "plan-de-coupe": {
    en: { title: "Cutting layout", match: "cutting layouts?", text: "The arrangement of the pattern pieces on the fabric before cutting: all on the straight grain, and close together to waste as little as possible. Its length gives the yardage." },
    es: { title: "Plano de corte", match: "planos? de corte", text: "La disposición de las piezas del patrón sobre la tela antes de cortar: todas al hilo recto y juntas para desperdiciar lo menos posible. Su longitud da el metraje." },
  },
  travers: {
    en: { title: "Crosswise", match: "crosswise", text: "A piece turned a quarter turn, across the width of the fabric (the direction of the weft). The fabric neither hangs nor stretches the same that way: it is only done for a piece wider than the fabric." },
    es: { title: "Al través", match: "al través", text: "Una pieza girada un cuarto de vuelta, en el ancho de la tela (el sentido de la trama). La tela no cae ni estira igual en ese sentido: solo se hace con una pieza más ancha que la tela." },
  },
  retrait: {
    en: { title: "Shrinkage", match: "shrinkages?", text: "The shrinking of the fabric at its first wash: a few percent for a cotton, often more for a knit. So the fabric is washed before it is cut, and a little more of it is bought." },
    es: { title: "Encogimiento", match: "encogimientos?", text: "El encogimiento de la tela en el primer lavado: un pequeño porcentaje para un algodón, a menudo más para un punto. Por eso se lava la tela antes de cortarla, y se compra un poco más." },
  },
  chute: {
    en: { title: "Scrap", match: "scraps?", text: "A leftover piece of fabric, from an earlier cut: enough to try a stitch, a machine setting or a small assembly." },
    es: { title: "Retal", match: "retales?", text: "Un resto de tela, sobrante de un corte anterior: suficiente para probar una puntada, un ajuste de la máquina o un pequeño montaje." },
  },
  montage: {
    en: { title: "Assembly", match: "assembly|sewing order", text: "The joining of the cut pieces: the order of the seams that makes them into a garment." },
    es: { title: "Montaje", match: "montajes?", text: "El ensamblaje de las piezas cortadas: el orden de las costuras que las convierte en una prenda." },
  },
  tuile: {
    en: { title: "Tiled pattern", match: "tiled", text: "A pattern larger than a sheet is spread over several pages, like tiles: they are printed at full scale, put together edge to edge by their marks, then the pieces are cut out." },
    es: { title: "Patrón en mosaico", match: "en mosaico", text: "Un patrón más grande que una hoja se reparte en varias páginas, como baldosas: se imprimen a escala 1, se unen borde con borde según sus marcas y luego se recortan las piezas." },
  },
  "chaine-et-trame": {
    en: { title: "Woven", match: "woven", text: "A woven fabric: two sets of threads cross at right angles. The warp threads run the whole length; the weft thread crosses them in the width, over, under. Stable and hardly stretchy — except on the bias." },
    es: { title: "Tejido plano", match: "tejidos? planos?", text: "Un tejido de calada: dos series de hilos se cruzan en ángulo recto. Los hilos de urdimbre recorren todo el largo; el hilo de trama los atraviesa en el ancho, por encima y por debajo. Estable y poco elástico — salvo al bies." },
  },
  chaine: {
    en: { title: "Warp", match: "warps?", text: "The threads stretched along the length of the fabric, parallel to the selvedges. It is its most stable direction: that of the straight grain." },
    es: { title: "Urdimbre", match: "urdimbres?", text: "Los hilos tensados a lo largo de la tela, paralelos a los orillos. Es su sentido más estable: el del hilo recto." },
  },
  trame: {
    en: { title: "Weft", match: "wefts?", text: "The thread that crosses the fabric in its width, from one selvedge to the other, going over and under the warp threads. This direction gives a little more than the warp." },
    es: { title: "Trama", match: "tramas?", text: "El hilo que atraviesa la tela en su ancho, de un orillo al otro, pasando por encima y por debajo de los hilos de urdimbre. Este sentido cede un poco más que la urdimbre." },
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
  },
  colonne: {
    en: { title: "Wale", match: "wales?", text: "In a knit, a line of loops along the length of the fabric: the equivalent of the warp of a woven." },
    es: { title: "Columna de puntos", match: "columnas?", text: "En un punto, una fila de bucles a lo largo del tejido: el equivalente de la urdimbre de un tejido plano." },
  },
  rangee: {
    en: { title: "Course", match: "courses?", text: "In a knit, a row of loops across the width of the fabric: the equivalent of the weft. It is the direction in which a knit stretches the most." },
    es: { title: "Pasada", match: "pasadas?", text: "En un punto, una línea de bucles a lo ancho del tejido: el equivalente de la trama. Es el sentido en que un punto se estira más." },
  },
  velours: {
    en: { title: "Velvet", match: "velvets?", text: "A fabric covered with raised pile. The pile lies one way: against it, the colour looks darker. So all the pieces are cut the same way." },
    es: { title: "Terciopelo", match: "terciopelos?", text: "Una tela cubierta de pelo levantado. Ese pelo está tumbado en un sentido: a contrapelo, el color parece más oscuro. Por eso todas las piezas se cortan en el mismo sentido." },
  },
  armure: {
    en: { title: "Weave", match: "weaves?", text: "The way the threads interlace: plain, twill or satin for a woven; jersey, rib or piqué for a knit. With the same thread, it makes the look, the suppleness and the strength of the fabric." },
    es: { title: "Ligamento", match: "ligamentos?", text: "La forma en que se entrecruzan los hilos: tafetán, sarga o raso para un tejido plano; punto liso, canalé o piqué para un punto. Con el mismo hilo, es lo que da el aspecto, la flexibilidad y la resistencia de la tela." },
  },
  toile: {
    en: { title: "Plain weave", match: "plain weaves?", text: "The simplest weave: the weft passes over one warp thread, under the next, and the other way round on the next row. A flat, strong fabric, the same on both sides — poplin, batiste, cotton sheeting." },
    es: { title: "Tafetán", match: "tafetanes?|tafetán", text: "El ligamento más sencillo: el hilo de trama pasa por encima de un hilo de urdimbre, por debajo del siguiente, y al revés en la pasada siguiente. Una tela plana, resistente, igual por los dos lados — popelín, batista, sábana de algodón." },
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
  },
  jersey: {
    en: { title: "Jersey", match: "jerseys?", text: "The most common knit, the T-shirt's: Vs on the right side, waves on the wrong side. Thin, stretchy mostly in the width; its edges curl up once cut." },
    es: { title: "Punto liso", match: "puntos? lisos?|punto jersey", text: "El punto más corriente, el de la camiseta: V por el derecho, ondas por el revés. Fino, elástico sobre todo a lo ancho; sus bordes se enrollan una vez cortados." },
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
  },
  pique: {
    en: { title: "Piqué", match: "piqués?", text: "A textured knit with small cells (the “honeycomb”): the polo shirt's. Thicker and more stable than a jersey, it stretches less." },
    es: { title: "Piqué", match: "piqués?", text: "Un punto en relieve, de pequeñas celdas (el «nido de abeja»): el del polo. Más grueso y más estable que el punto liso, estira menos." },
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
  },
  tombe: {
    en: { title: "Drape", match: "drape", text: "The way the fabric hangs and folds under its own weight: fluid, supple, structured or stiff. It comes from its weight and its bending rigidity." },
    es: { title: "Caída", match: "caídas?|drapead[oa]s?", text: "La forma en que la tela cuelga y hace pliegues bajo su propio peso: fluida, flexible, estructurada o rígida. Viene de su gramaje y de su rigidez a la flexión." },
  },
  elasticite: {
    en: { title: "Stretch", match: "stretch", text: "How much the fabric lengthens when pulled, as a percentage of its length. It changes with the direction: a knit gives mostly in its width; a woven, hardly at all — unless it contains elastane." },
    es: { title: "Elasticidad", match: "elasticidad(?:es)?", text: "Cuánto se alarga la tela cuando se tira de ella, en porcentaje de su longitud. Cambia según el sentido: un punto cede sobre todo a lo ancho; un tejido plano, casi nada — salvo si contiene elastano." },
  },
  stature: {
    en: { title: "Height", match: "height", text: "The height of the body standing, barefoot, from the floor to the top of the head. A pattern is drawn for a height: it places the waist, the hips and the lengths." },
    es: { title: "Estatura", match: "estaturas?", text: "La altura del cuerpo de pie, descalzo, del suelo a la coronilla. Un patrón se traza para una estatura: es la que sitúa la cintura, las caderas y los largos." },
  },
  carrure: {
    en: { title: "Shoulder width", match: "shoulder widths?", text: "The width of the shoulders, from one shoulder point to the other. It sets the length of the shoulder seams and the position of the armholes." },
    es: { title: "Ancho de hombros", match: "anchos? de hombros", text: "La anchura de los hombros, de un punto del hombro al otro. Fija la longitud de las costuras del hombro y la posición de las sisas." },
  },
  "nuque-taille": {
    en: { title: "Nape to waist", match: "nape[- ]to[- ]waist", text: "The height of the back, from the prominent bone at the base of the neck down to the waist. It places the waistline of the garment." },
    es: { title: "Largo nuca-cintura", match: "(?:largo )?nuca[- ]cintura", text: "La altura de la espalda, desde el hueso saliente de la base de la nuca hasta la cintura. Sitúa la línea de cintura de la prenda." },
  },
  "tour-de-poitrine": {
    en: { title: "Bust", match: "bust girths?", text: "The girth of the chest at the fullest of the bust, the tape well horizontal, passed under the arms." },
    es: { title: "Contorno de pecho", match: "contornos? de pecho", text: "El contorno del torso en la parte más prominente del pecho, la cinta bien horizontal, pasada por debajo de los brazos." },
  },
  "tour-de-taille": {
    en: { title: "Waist", match: "waist girths?", text: "The girth of the torso at its narrowest, between the ribs and the hips." },
    es: { title: "Contorno de cintura", match: "contornos? de cintura", text: "El contorno del torso en su parte más estrecha, entre las costillas y las caderas." },
  },
  "tour-de-hanches": {
    en: { title: "Hips", match: "hip girths?", text: "The girth of the pelvis at its fullest, buttocks included — about {cm:20:0} below the waist." },
    es: { title: "Contorno de cadera", match: "contornos? de caderas?", text: "El contorno de la pelvis en su parte más ancha, glúteos incluidos — unos {cm:20:0} por debajo de la cintura." },
  },
};
