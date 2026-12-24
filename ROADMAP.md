# Feuille de route — Couture (atelier 3D)

Référence pour les prochaines étapes. Mettre à jour les cases et les notes à chaque étape livrée.

## État actuel

- **Mannequin** : Anny (NAVER LABS Europe, Apache 2.0, MakeHuman CC0) exporté en GLB + JSON
  (`tools/mannequin/`), morphologie homme ↔ femme, mensurations lisibles et modifiables (stature,
  poitrine, taille, hanches), 18 ajustements de couture affichés en centimètres.
- **Patrons** : 12 vêtements en coupe homme et en coupe femme (t‑shirt col rond, t‑shirt col V,
  t‑shirt oversize, t‑shirt manches longues, débardeur, robe t‑shirt, cape à capuche, pèlerine,
  jupe trapèze, jupe longue, pantalon droit, short), tracés depuis les mesures du corps sur quatre
  blocs — t‑shirt, cape, jupe, pantalon (`lib/pattern/`) — et 7 objets qui ne se portent pas
  (coussins, cœur, lingette, pochette, banane, tote bag). Accessoires posés sur le patron : fermoir,
  ceinture, poche. Finition de chaque bord libre (ourlet, bord-côte, biais, parementure). T-shirt (`tshirt.ts`) : 4 pièces,
  coutures appariées, maillage Delaunay contraint (Delaunator + Constrainautor). Pièces à couper avec
  marges, crans et repères ; export PDF A4 tuilé, SVG 1:1, DXF AAMA.
- **Simulation** : XPBD (étirement anisotrope, flexion isométrique de Bergou,
  couture progressive, contact SDF avec le corps, auto-collision sommet ↔ triangle). GPU (WebGPU compute, sur le device du rendu,
  coque épaisse calculée sur le GPU, sans relecture) ou CPU en repli (worker).
- **Tissus** : 10 textiles procéduraux avec propriétés physiques (grammage, rigidité en flexion,
  élasticité chaîne/trame, épaisseur, frottement), choisis dans une fenêtre de cartes comme les
  vêtements (`components/TextilePicker.tsx`), plus un **tissu sur mesure** (2026-11,
  `customTextile`) dont l'utilisateur remplit la fiche : nom, aspect (celui d'un tissu de la
  bibliothèque), famille, armure, composition, grammage, épaisseur, rigidité en flexion (0,5 à
  300 µN·m, réglée par son exposant ; le tombé en découle), élasticités, frottement — le
  vêtement est recousu dedans à chaque changement de sa mécanique. Un seul, non enregistré.
  Retirés de l'interface (2026-11) : le réglage d'échelle du motif, le bouton « Recoudre » (la
  couture repart d'elle-même à chaque changement) et les pastilles « Rendu WebGPU » /
  « Simulation GPU ».
- **Pose et mouvement** : squelette d'Anny réduit à 27 articulations (skinning LBS), bras le long du
  corps, marche et course sur place (cadence réglable), postures assise et accroupie ; le tissu suit
  (collision ramenée dans la pose debout, celle du mannequin affiché). Pose et mouvement
  n'existent que dans l'onglet Pose : en le quittant, le mannequin revient debout, immobile.
- **Mise en page** : panneau de l'atelier à gauche, vue 3D au centre, patron 2D à droite quand il
  est ouvert (sous la 3D sur mobile).
- **Manipulation** : le tissu se saisit à la souris et se tire, dans tous les onglets ; éditeur 2D
  ouvert, les points du patron se déplacent aussi sur le vêtement en 3D.

## 1. Rendre l'outil utile à quelqu'un qui coud

- [x] **Carte de tension** (fit map) : boutons « Tissu / Tension / Étirement » dans la vue 3D.
  Tension (N/m) = allongement chaîne / trame × module du tissu ; étirement (%) = allongement
  principal max. Calcul sur GPU (avec le noyau des normales) ou CPU, lissé une fois.
  *Limite* : pour les tissés raides (denim, lin), un résidu numérique d'étirement (~0,5–1 %)
  multiplié par leur module élevé surestime la tension ; fiable pour les mailles.
- [x] **Ajustements de couture en centimètres** (2026-11, `lib/avatar/localMeasures.ts`,
  `useLocalSpans`) : chaque réglage affiche la mesure dont il porte le nom, en entier
  (« Tour de cou 42,9 cm »), au lieu d'un pourcentage de sa course, et dit au survol où elle est
  prise. Elle est prise sur le corps tel qu'il est, autres ajustements compris, 200 ms après la
  dernière action (elle s'accorde avec les mensurations : poitrine, taille, hanches) ; pendant
  qu'un curseur bouge, elle le suit par ce que le réglage lui ajoute. Tours pris comme les mensurations (ruban tendu sur la coupe : poitrine, taille, hanches,
  sous-poitrine, ventre, cou, bras, cuisse sous l'entrejambe), longueurs entre les articulations
  (épaule à épaule, épaule-coude, coude-poignet, hanche-genou, genou-cheville, cou-taille,
  taille-hanches), largeur devant entre les deux points que le réglage déplace le plus ;
  « Buste en V » : écart poitrine − taille ; « Fessiers » : tour de hanches. Ce que chaque
  réglage ajoute est mesuré à −1, −½, ½ et 1 sur la silhouette courante, à stature égale (allonger la cuisse raccourcit le reste),
  interpolé par une parabole de chaque côté : à 0,3 cm près de la mesure directe sur dix
  morphologies. 18 réglages = 72 corps, 0,4 s : un réglage par tâche, à l'ouverture de la section
  et après chaque pause des curseurs de silhouette.
  Au passage : les mensurations étaient prises 150 ms après la demande d'image, donc sur l'ancien
  corps quand l'image tardait (page en arrière-plan, tombé en cours) — et le patron tracé pour
  lui ; elles sont prises après la mise à jour du corps.
  **Saisie en cm** (2026-12-16, `localValueFor`) : chaque mesure se tape (« Tour de cou 45 ») ;
  le réglage prend la valeur qui ajoute l'écart, lue à rebours sur les paraboles de son étendue
  (la plus proche qu'il atteigne au-delà de −1…1). Vérifié dans l'app : tour de cou 42,9 → 45
  tapé, réglage à 0,5, 45,0 cm remesuré. L'étiquette ne nomme plus que le curseur
  (`RangeField` : `<label htmlFor>`), le champ a la sienne.
  *Limites* : « Fessiers » et « Tour de hanches » affichent la même mesure ; la valeur atteinte
  est à quelques millimètres près (interpolation de l'étendue).
- [x] **Marges de couture et repères** (`lib/pattern/markings.ts`, onglet Patron « Marges et export ») :
  marges réglables (coutures et encolure 1 cm, ourlets 2,5 cm par défaut) ajoutées hors du patron net
  (= le patron simulé, inchangé). Coins en onglet ; coins d'ourlet **en miroir** (la marge de côté est
  symétrisée autour de la ligne de pli de l'ourlet : une fois l'ourlet remonté, il épouse la pièce,
  évasé sous une manche qui se resserre). Boucles du décalage retirées là où le rayon de courbure est
  plus petit que la marge (encolure dos près de l'épaule). Crans posés à la même fraction de longueur
  des deux côtés d'une couture (même appariement que le maillage) : simple au devant d'emmanchure, double
  au dos, haut de tête de manche, milieux devant / dos. Droit-fil, nom, quantité à couper, marges
  incluses. Option « au pli » : devant et dos en demi-pièces (ni coupe ni couture tracées le long du pli).
- [x] **Export du patron** (`lib/pattern/export/`, sans dépendance) :
  - PDF tuilé A4 (vectoriel, Helvetica standard) : page de garde avec plan d'assemblage, consignes et
    carré test de 10 cm ; tuiles avec cadre, losanges d'alignement, nom de page et voisines ; pages
    vides omises. Mise en page cherchée pour le minimum de pages (largeur en tuiles × pièces tournées
    d'un quart de tour, rangement par étagères) : 14 pages + garde au pli, 20 + garde en pièces entières
    (mesures moyennes).
  - **Grand format et traceur** (2026-12-16, `PAPERS` de `pdf.ts`) : le papier du PDF se choisit en
    trois groupes — imprimante (A4, A3, Lettre, Legal, Tabloïd : pages à assembler), grand format
    (A2, A1, A0, Arch D 24 × 36 po, Arch E 36 × 48 po : moins de pages) et traceur (rouleaux de
    61, 91,4, 106,7 et 152,4 cm, soit 24, 36, 42 et 60 po). Sur un rouleau, le patron est posé
    sur une seule colonne, la plus courte possible (longueur avant pièces tournées), et la page
    est coupée à sa longueur : une seule page, rien à scotcher ni à couper. Une pièce plus large
    que le rouleau (la cape sur 61 ou 91 cm) se met en bandes côte à côte, comme des pages ; une
    page ne dépasse pas 5 m (les lecteurs PDF refusent au-delà de 508 cm). La garde et l'ordre
    de montage d'un grand format ou d'un rouleau sont en A3 (consigne : « envoyer au traceur à
    100 % »). Plus de nom de case (« A1 ») sur une page seule, il se lisait comme le papier.
    Mesuré (mesures par défaut, sans le pli) : t-shirt A4 22 pages + garde → A0 2, rouleau 91 cm
    une page de 1,50 m, rouleau 152 cm une de 0,86 m ; jupe femme rouleau 91 cm 1,70 m ; pantalon
    rouleau 152 cm 0,91 m ; cape A4 70 pages → rouleau 152 cm une de 4,66 m. Pages vérifiées au
    rendu (PDFKit).
  - SVG d'une seule planche à l'échelle 1 (unités en cm), carré test inclus.
  - DXF AAMA (R12 ASCII, mm) : un BLOCK par pièce entière, calques 1 contour de coupe + textes
    (`Piece Name`, `Quantity`…), 2 points d'angle, 3 points de courbe, 4 crans (segments), 7 droit-fil,
    14 ligne de couture. Validé par ezdxf (lecture stricte, audit sans erreur) ; pas encore essayé dans
    CLO / Gerber.
  - **DXF ASTM D6673** (2026-12-16, bouton « DXF ASTM », `dxf.ts` `DxfStandard`) : crans en
    POINT sur la ligne de coupe, leur direction vers l'intérieur en code 50 ; demi-pièces au pli
    avec leur ligne miroir (calque 6) quand l'option « au pli » est cochée ; courbes de
    validation (calques 84, 85, 87 : copies des polylignes 1, 8, 14). Communs aux deux : lignes
    intérieures (calque 8 : ceinture, ouverture), trous (calque 13 : fermoirs) et leurs textes
    (calque 15), notes de coupe en annotation. Écrit en R12 (AC1009) : la norme nomme R13, dont
    ce sont les entités. Validé par ezdxf 1.4.5 (audit sans erreur) sur jupe, t-shirt (entier
    et au pli), cape, coussins, cœur, lingette ; pas essayé dans CLO / Gerber (norme retirée en
    2019, détails des crans lus dans une documentation secondaire).

## 2. Cœur de l'outil de conception

- [x] **Dessiner / Couper** (2026-12-21, `components/PatternEditor.tsx`, `PieceStrip.tsx`,
  `EdgeBubble.tsx`, `CutTable.tsx`, `lib/pattern/resize.ts`) : l'éditeur 2D montre une pièce à la
  fois, choisie dans une colonne de vignettes (« Toutes » : l'ensemble), et n'a plus de barre
  d'outils. On touche un bord : une bulle donne sa longueur, − / + (½ cm : le point au bout du bord
  glisse dans son axe, le bord cousu suit) et ce qui s'y applique (finition, pince, pli, fronces,
  ceinture, fermoir, fermeture, coudre pour un dessin) ; on touche la pièce : poche, fermoir,
  fermeture. Coudre, fermoir et fermeture montrent toutes les pièces le temps de les poser.
  « Couper » pose les pièces sur le tissu porté, avec sa laize, son sens et le trait de coupe au
  métrage à acheter. À droite, les fournitures repliées dans un coin de la vue 3D.
- [x] **Éditeur de patron 2D interactif** (`components/PatternEditor.tsx` ; s'ouvre avec l'onglet
  Patron et se ferme quand on le quitte — il n'existe que dans cet onglet, où le bouton « Éditer le
  patron en 2D » permet de le fermer et de le rouvrir ; à gauche de la 3D sur grand écran,
  par-dessus sur mobile) :
  - le tracé reste paramétrique : une modification est le **déplacement d'un point nommé** par
    rapport à sa position tracée (`PatternEdits`, `lib/pattern/tshirt.ts`), elle survit donc à un
    changement de morphologie ou de coupe. Points d'ancrage (encolure-épaule, milieu d'encolure, point
    d'épaule, dessous de bras, côté-bas, milieu bas ; haut de tête, dessous de bras et bas de manche)
    et poignées de Bézier (encolure, emmanchure, tête de manche) qui suivent leur ancrage. Pièces
    symétriques : on édite la moitié droite, l'autre est son miroir ; les points du milieu ne bougent
    que verticalement, les poignées voisines qu'horizontalement (courbe lisse au milieu) ;
  - la tête de manche se recale sur l'emmanchure modifiée (hauteur résolue sur la longueur), les
    modifications propres à la manche s'appliquent ensuite ;
  - glisser (Maj : un seul axe, pas de 1 mm), flèches 1 mm / Maj 1 cm, double-clic ou Suppr : rétablir
    le point, annuler / rétablir (⌘Z / ⇧⌘Z, 100 pas), molette : zoom, glisser le fond : déplacer ;
  - longueurs des coutures comparées en direct (épaule et côté devant / dos, embu de tête de manche),
    survol d'une ligne = coutures surlignées ; marges de coupe affichées ;
  - recouture 3D au relâcher ; un contour qui se recoupe, se retourne ou a un bord écrasé est signalé
    (`lib/pattern/validate.ts`), la 3D garde la dernière version valide et les exports sont suspendus.
  Corrigé au passage : course entre l'analyse de démêlage d'un vêtement et la recouture suivante
  (réponse écrite dans les buffers GPU du nouveau maillage, erreur WebGPU) ; échec de la triangulation
  contrainte sur certaines formes (arête contrainte sur l'enveloppe convexe : cadre de 4 points ajouté,
  maillage inchangé pour le tracé d'origine). Essai : 300 jeux de modifications aléatoires, 0 échec de
  maillage ou de marges sur les contours valides.
  *À faire* : édition libre de la manche (devant ≠ dos), ajout / suppression de points.
- [x] **Patron dessiné sur le vêtement, points déplaçables en 3D** (2026-11, `lib/viewer/PatternOverlay.ts`),
  seulement quand l'éditeur 2D est ouvert :
  - chaque bord de pièce est tracé sur le vêtement simulé, dans la couleur de sa couture (celles
    de l'éditeur, `components/seamColors.ts`) ; les bords non cousus (ourlets, ouvertures) à l'encre.
    Le maillage garde pour cela ses sommets le long de chaque bord du patron (`GarmentMesh.edges`).
    Lignes épaisses (`LineSegments2`), décollées de 1 mm de chaque face du tissu : visibles de
    l'extérieur comme de l'intérieur, cachées par le corps et les autres épaisseurs ;
  - les points de l'éditeur (ancrages et poignées de courbe) sont posés là où ils se trouvent sur le
    tissu : la position sur le patron est lue dans le triangle du maillage qui la contient, par sa
    transformation plat → drapé (les poignées, hors de la pièce, sont prolongées dans le plan du
    tissu à leur ancrage) ;
  - **tirer un point en 3D modifie le même point du patron** : le déplacement du pointeur, pris
    dans le plan du tissu à cet endroit, est relu en coordonnées du patron (base tangente du
    triangle) — le point reste sous le curseur, 2 cm le long du tissu font 2 cm sur le patron,
    avec les mêmes contraintes d'axe et le même pas de 1 mm qu'en 2D (`lib/pattern/edit.ts`). Vu
    presque par la tranche (moins de 20°), le point est tiré dans le plan face à la caméra ;
  - les deux vues partagent la modification en cours : tirer un point en 2D déplace le point en 3D,
    et inversement ; le point survolé d'un côté est surligné de l'autre. Au relâcher : même
    historique (annuler / rétablir) et recouture ;
  - un point l'emporte sur le tissu qu'il recouvre ; ailleurs le tissu se saisit comme d'habitude.
  Vérifié dans le navigateur (GPU) : milieu bas du t-shirt tiré de 20 px → point déplacé de 20 px
  à l'écran, Δ −7,8 cm, longueur 72,9 → 80,7 cm après recouture ; point d'épaule tiré en 2D de
  +8,8 / +4,4 cm → 10 cm en 3D ; cape (25 points) et jupe (22 points).
  Rien n'est tracé pendant qu'un vêtement se coud et tombe (`PatternOverlay.hold`) : les lignes
  et les points reviennent une fois le tombé posé.
  *Limites* : les lignes restent celles du vêtement cousu jusqu'à la recouture ; en mode GPU les
  positions sont relues à chaque image (une à deux images de retard pendant la couture) ; les
  poignées de courbe éloignées (ourlet de la cape : 70 cm) flottent loin du vêtement.
- [x] **Fermoir** (2026-11, `lib/pattern/clasp.ts`, outil « Fermoir » de l'éditeur 2D) : deux points
  du vêtement tenus ensemble une fois porté — une cape fermée au cou.
  - deux clics : le point de départ, puis le point où il se raccroche. Près d'un bord le clic s'y
    pose, près d'un coin il prend le coin. Sur une pièce coupée en double dont une seule est
    dessinée (« Devant ×2 »), un second clic sur la pièce du premier désigne **l'autre exemplaire**
    (Alt : le même) ; il est dessiné en anneau à la même place, le départ en pastille ;
  - un point est repéré depuis le contour (`PiecePoint` : bord, fraction de sa longueur, décalage
    dans le repère du bord) : il suit le tracé quand on déplace un point ou change la morphologie ;
  - même historique que les points du tracé (annuler / rétablir), liste des fermoirs avec
    suppression, Échap pour abandonner, Suppr sur un fermoir sélectionné ;
  - simulé comme un point de couture de plus entre les sommets du maillage les plus proches des
    deux extrémités (`GarmentMesh.clasps`), **agrafé une fois le vêtement enfilé** (`CLASP`,
    `lib/sim/model.ts`) : cousu puis laissé tomber 1,5 s, après quoi les deux points ne peuvent
    plus être écartés de plus d'une distance qui descend de 60 cm à 0 en 1,2 s — rejoints sans
    à-coup où qu'ils soient, puis tenus. Dans les deux solveurs : une couture dont la longueur
    de départ est négative, et un uniforme de plus par sous-pas sur le GPU (`claspGoal`). Le
    repos n'est cherché qu'après (`ClothModel.fastenedAt`).
  Mesuré (cape en jersey, 4 s de marche puis arrêt) : dessus des épaules couvert à 79 % sans
  fermoir, 100 % avec un fermoir aux deux coins d'encolure des devants ; vérifié sur le GPU réel.
  Scénario « cape jersey walk, clasp at the neck » au banc.
  **La cape en a un d'office** (`CAPE_CLASPS`, `GarmentDef.clasps` : le point de départ de
  l'historique de chaque vêtement), au cou, retirable comme les autres.
  **Cape accrochée au menton** (2026-11) : capuche tirée sur le visage, encolure sur la mâchoire.
  La cape était posée à plat au-dessus de tout ce qu'elle aurait pu traverser à moins de 5 cm
  au-dessus du point d'épaule — donc à hauteur du menton, les côtés du cou comptant pour des
  épaules : l'encolure (49 cm) fait juste le tour menton-nuque, elle y restait, fermoir ou non
  (avec le maillage fin du GPU ; le maillage grossier du repli CPU passait une fois sur deux).
  Elle est maintenant descendue autour du cou, sous le menton, avant la couture
  (`seatGarment`, `lib/garment/place.ts`) : à la hauteur, à partir de 0,5 cm au-dessus du point
  d'épaule, où le moins de ses points démarrent dans le corps (0,5 à 3 cm selon la morphologie ;
  au plus 4 points à 8 mm, contre 8 à 10 mm), la capuche avec elle (aucun point dans le corps).
  Mesuré sur le GPU réel (12 581 sommets, longueur 120 cm) : coin d'encolure à 5 cm au-dessus du
  point d'épaule et 11 cm en avant du cou (sur le menton) → 7,6 cm en dessous et 5 cm en avant
  (base du cou), fermoir fermé. Au banc (`apres-courbure` → `apres-cou`) : la cape descend
  moins des épaules (jersey au repos 3,3 → 1,3 cm, laine à la marche 7,2 → 5,6, à la course
  20,4 → 9,2) et la peau ne se voit plus à la marche (laine : 10 points à la fin, 41 au pire →
  0) ni à la course (14 / 41 → 0 / 2) ; t-shirt et jupe : résultats identiques.
  *Reste* : à la course en laine, 5 sommets passent sous la peau (7 mm) et l'allongement p99 en
  fin d'essai monte (27 → 52 %, le pire de l'essai 48 → 53 %) ; les croisements du jersey à
  l'ourlet des côtés restent là (1 176 au repos ; 950 à 1 760 selon les versions, 359 une fois) :
  la cape tombe d'un mètre à plat avant que l'auto-collision ne s'active.
  **Repère sur les exports** (2026-12-16) : un cercle barré et « FERMOIR » à chaque bout, sur
  la pièce (PDF, SVG, aperçu de la découpe ; trou au calque 13 du DXF).
  *À faire* : repère du fermoir sur le vêtement en 3D ;
  fermoir avec du jeu (cordon, chaînette) ; vignette de la cape à refaire (`tools/thumbnails`).
- [x] **Fermetures : boutons, pressions, fermeture à glissière** (2026-12-16, `lib/pattern/fastener.ts`,
  `components/FastenerTool.tsx`, `lib/viewer/FastenerDecal.ts`) : outil « Fermeture » de l'éditeur 2D,
  un menu de trois sortes. Une fermeture est un fermoir avec une rangée (`Clasp.row` : sorte, derniers
  points, nombre, diamètre, boutonnières verticales, part ouverte d'un zip) : elle est donc gardée,
  annulée, enregistrée et copiée comme les fermoirs.
  - pose : deux clics sur le côté qui croise (premier et dernier bouton / haut et bas du zip) ; l'autre
    côté se déduit seul — à travers la couture pour un zip posé dans une couture, aux mêmes places sur
    l'autre exemplaire d'une pièce coupée en double —, sinon (ou avec Alt) deux clics de plus. Un clic
    sur un bord met un bouton à son retrait (son diamètre, 1,2 cm au moins), un zip sur le bord ;
    nombre de boutons d'office selon l'écart (8 cm, pressions 6 cm), réglable (−/+), comme le diamètre ;
  - patron et exports (PDF, SVG, DXF) : boutonnière tracée de 0,3 cm au-delà du centre du bouton vers le
    bord, puis son diamètre vers l'intérieur (ou verticale) ; bouton et pression en cercle croisé ;
    ruban du zip à 0,6 cm du trait de couture, arrêt en barre et cran d'arrêt sur la couture. Sur une pièce
    coupée en double, les marques des deux exemplaires sont portées sur la seule pièce tracée ; au pli,
    ce qui est sur la moitié gauche est reporté sur la droite. Notes de la pièce (« 5 boutonnières de
    1,8 cm (côté dessus) ») ; DXF : boutonnières et zip en calque 8 (lignes internes), boutons en 13
    (trous de perçage) ; mini-patron réduit avec le reste ;
  - ordre de montage : zip dans une couture juste avant l'étape qui la ferme, zip entre bords libres avant
    les finitions, boutonnières / boutons / pressions après ;
  - 3D : chaque bouton, chaque pression est agrafé comme un fermoir ; un zip entre bords libres, tous les
    1,5 cm de sa partie fermée (ouvert de 0 à 100 % par pas de 25 %, recousu à chaque pas). Boutons
    (disque, rebord, quatre trous, ombre ; foncés sur tissu clair, clairs sur tissu foncé), dents et
    ruban du zip, curseur dessinés sur le tissu comme les poches. Vérifié sur le GPU réel : cape fermée par
    8 boutons, puis par un zip de 83 cm fermé et ouvert à 50 %.
  *Limites* : un zip posé dans une couture n'est pas simulé (la couture le tient fermé), ni ouvert ; les
  pressions ne se voient pas en 3D ; l'assistant ne pose pas de fermetures (il garde celles qui sont là
  quand il retouche le patron) ; pas encore de braguette dessinée d'office.
- [x] **Ceinture** (2026-11, `lib/pattern/belt.ts`, outil « Ceinture ») : un élastique le long d'un
  bord libre existant du patron — on clique le bord (taille, bas, encolure, bas de manche,
  emmanchure d'un débardeur ; pas une couture), il devient ceinture **sur tout son tour** : les
  autres moitiés du bord et, à travers chaque couture, le bord de même nom de la pièce cousue
  (`beltRing` : taille de jupe = 4 bords, bas de t-shirt = 4, bas d'une manche = 1). Dessinée
  par-dessus ses bords, son élasticité écrite sur le patron et dans la liste « Accessoires », où
  on la règle par pas de 5 % (− / +) et où on la retire : rigide (0), élastique (+5 à +40 % :
  elle peut s'allonger d'autant), ou **froncée** (−5 à −40 % : plus courte que son bord, le tissu
  fronce dessus). Une par tour ; même historique que les points et les fermoirs.
  La jupe arrive avec la sienne (`SKIRT_BELTS`, rigide, à la taille), comme la cape avec son
  fermoir : le réglage « Élasticité de la ceinture » de la coupe est supprimé (sans ceinture =
  la retirer).
  Simulation : une bande (`Pattern.bands`, déjà là pour la ceinture de jupe). Froncée, elle ne
  peut pas être tenue comme une bande — la longueur de tissu le long du bord ne raccourcit pas,
  il fronce : tenue ainsi, le bord était écrasé contre les contraintes d'étirement (150 %
  d'allongement, et pas plus court pour autant). Elle tient alors le **tour extérieur** de ses
  sommets (`BELT`, `solveBelt`, noyau `bandsWGSL`) : le plus éloigné du centre dans chacune de 32
  directions, vu de dessus ; trop long, les sommets sont ramenés vers le centre, à niveau. Elle
  tient à la longueur de son bord dès la couture puis se resserre (0,25 m/s, 1,5 s après la
  couture) — sans rien tenir d'ici là, une jupe était aux genoux quand elle se serrait.
  Mesuré sur le GPU réel (jupe) : rigide, tour 84,4 cm pour 85,2 ; +10 %, 94,9 pour 93,7 ; froncée
  de 10 % (76,7 cm, moins que le tour de taille du corps : 85,8), la jupe reste à la taille, tour
  87,3 (le corps l'emporte), au repos en 6,6 s.
  *Limites* : le tour est mesuré à plat (vu de dessus) — juste pour une taille ou un bas debout,
  approché pour un bas de manche, faux assis ; pas de ceinture à une hauteur libre du vêtement
  (il faut un bord : une découpe à la taille) ; pas de repère sur les exports ni en 3D.
  **Accessoires** : la bulle d'un bord ou d'une pièce propose ceux qui s'y posent. Pour en
  ajouter : une entrée de `ACCESSORIES` (`components/PatternEditor.tsx`), ce qui le pose, et ce
  que la simulation en fait.
- [x] **Pinces, plis et fronces** (2026-12, `lib/pattern/shaping.ts`, « Pince », « Pli » et
  « Fronces » dans la bulle d'un bord de l'éditeur 2D, liste « Pinces et plis »).
  - **Pince** : un V pris sur le bord (ouverture 2 cm, longueur 10 cm ou ce que la pièce permet),
    réglé en glissant le milieu le long du bord, les côtés de l'ouverture, la pointe (longueur et
    décalage hors de la perpendiculaire), ou dans la liste (− / +) ; sens de repassage inversable.
  - **Pli** couché ou creux : le tissu pris (6 cm), bâti au bord ou piqué sur une longueur
    (poignée sur la ligne de piqûre ; remontée au bord : bâti), sens du pli inversable.
  - **Fronces** : sur un bord **cousu** plus long que celui d'en face, la partie froncée (tout le
    bord, ses deux bouts déplaçables) prend tout le surplus, le reste de la couture est cousu à
    plat ; la liste dit « 60 → 30 cm » ou « rien à froncer ». Sur un bord libre : la ceinture
    froncée existe déjà.
  - Posés sur un bord (fraction de sa longueur) : ils suivent les modifications du patron. Sur une
    pièce symétrique, reportés en miroir sur l'autre moitié ; sur une pièce coupée deux fois (les
    manches), sur l'autre exemplaire. Un qui ne tient plus (bord disparu, pointe hors de la pièce)
    est grisé dans la liste. Enregistrés avec le patron (projets, Ma bibliothèque), annulables.
  - Patron dessiné comme un patron imprimé : le contour continue par-dessus ; pince = ses deux
    jambes, un cran à chaque, trou de perçage 1 cm avant la pointe, flèche du sens de repassage ;
    pli = ligne de pli pleine, ligne de placement en tirets, flèche, trait de fin de piqûre ;
    fronces = ligne ondulée entre deux crans. Pareil dans l'aperçu, le PDF et le SVG ; DXF :
    calque 8 (lignes internes) et 13 (trous de perçage). Au pli, seulement la moitié coupée.
    Longueurs des coutures comparées sans ce que prennent pinces et plis ; une couture froncée
    n'est pas signalée.
  - Ordre de montage : pinces, puis plis, puis fronces (« froncer Jupe (1) de 60 à 30 cm »), avant
    toute couture.
  - **3D** (`openPattern`) : le V de chaque pince est découpé et ses jambes cousues ensemble,
    comme les pinces des jupes du catalogue ; un pli, de même (côtés parallèles jusqu'où il est
    piqué, puis fermé en V court) : sous un pli bâti, le tissu est entier et s'ouvre. Les bords
    coupés sont recoupés, et le bord cousu en face aux mêmes endroits le long de la couture (chaque
    tronçon cousu au sien) ; une partie froncée compte pour la longueur du bord d'en face moins ce
    qui est cousu à plat. Les tronçons gardent la couleur de leur couture, les jambes ont celle
    des pinces (vert) ou des plis (rose). Bancs : rien ne change sans pince (même patron) ;
    t-shirt femme au repos + pinces de poitrine : étirement p99 10,8 → 11,0 %, croisements
    136 → 153 ; jupe en toile qui marche + pli creux à l'ourlet et pli piqué à la taille : p99
    16,2 → 18,6 %, croisements 0 → 1 en moyenne (9 au plus).
  *Limites* : le sens de repassage et le pli sous la piqûre ne sont pas simulés (le tissu replié
  est retiré) ; pas de pince fermée à l'intérieur d'une pièce (pince de taille d'une robe d'une
  pièce) ni de pivot de pince ; pas de « dart cap » sur le contour coupé ; fronces froncées des
  deux côtés d'une couture : cousues sans fronces ; l'assistant ne pose pas encore de pinces ;
  ajouter un point sur un bord d'un patron libre fait tomber ce qui y était posé.
- [x] **Patron libre** (2026-11, `lib/pattern/free.ts`) : dessiner son propre patron. Dans le
  choix du vêtement, « Dessiner son propre patron » : partir de formes simples (une tunique sans
  manches : devant et dos avec encolure et emmanchures, cousus aux épaules et sur les côtés) ou
  **copier le vêtement porté** (mêmes pièces, bords — leurs noms gardés : ses fermoirs et
  ceintures tiennent encore — et coutures ; chaque pièce devient un dessin à part). Un seul
  dessin, repris par « Reprendre mon patron ».
  - Dessin (`FreePattern`) : des pièces faites de points, un bord entre deux points, droit ou
    courbé — il passe par le point qu'on tire en son milieu (parabole), ou garde la courbe
    copiée d'un tracé tant qu'on n'y touche pas. Converti en `Pattern` (`draftFree`) : maillage,
    simulation, exports, fermoirs et ceintures n'y voient aucune différence.
  - Éditeur 2D : glisser un point ou le milieu d'un bord (aussi sur le vêtement en 3D) ;
    double-clic sur un bord : un point de plus ; Suppr ou double-clic sur un point : l'enlever
    (sur un milieu : bord redevenu droit) ; « Couture » : un bord, puis celui auquel il se coud
    (sens deviné d'après la direction des deux bords sur la feuille, inversable par ⇄ dans la
    liste, ×  pour découdre) ; « Pièce + » : un rectangle sur la zone choisie ; liste des pièces
    avec leur zone et leur suppression. Les déplacements sont pris dans le dessin à chaque geste
    (`bakeFree`) : pas d'« écarts » à réinitialiser ; même annuler / rétablir.
  - **Zone du corps** de chaque pièce (`Zone`, `Piece.zone`) : devant ou dos (enroulée autour du
    tronc), bras gauche ou droit (autour du bras) — c'est ce qui dit où la poser avant couture
    (`placeTShirt`, par zone et non plus par nom de pièce). Une pièce est dessinée là où elle se
    porte : x depuis le milieu du corps (ou le dessus du bras), y depuis la ligne d'épaule.
  Vérifié sur le GPU réel : tunique de départ cousue et portée (8 240 sommets, au repos en
  5,3 s) ; point ajouté sur l'ourlet du dos et tiré de 3,5 cm (recousu en pointe) ; pièce « Bras
  gauche » ajoutée puis cousue bord à bord en tube sur le bras ; ceinture sur l'ourlet. Au
  solveur de référence, 8 s de marche : départ simple (homme et femme), copies du t-shirt, de la
  jupe et de la robe — allongement p99 10 à 21 %, tout fini.
  *Limites* : zones du haut du corps seulement — une jupe copiée est posée comme un cylindre
  (elle tient par sa ceinture), pas de zone jambe (pantalon), une cape ne se copie pas (son
  cercle se pose à plat) ; pas de pièce miroir (les deux manches se dessinent séparément), ni de
  couture d'un bord sur le milieu d'une pièce (poche), ni de renommage des pièces ; un dessin
  n'est pas enregistré (perdu au rechargement) ; les bords n'ont que la courbure d'un point.
- [x] **Import DXF AAMA / ASTM** (2026-11, `lib/pattern/import/dxf.ts`) : « Importer un DXF… »
  dans « Dessiner son propre patron » lit les pièces d'un fichier DXF texte vers un patron libre.
  Lu : un BLOCK par pièce ou des pièces en vrac dans ENTITIES ; POLYLINE / VERTEX (arcs « bulge »
  compris), LWPOLYLINE, LINE séparées raboutées, SPLINE (points de passage) ; la ligne de couture
  (calque 14) si elle existe, sinon la ligne de coupe (calque 1), sinon le plus grand contour
  fermé ; les coins = points d'angle (calque 2) qui tombent sur le contour, sinon là où il tourne
  de plus de 30° ; le nom (« Piece Name: »), la quantité (« Quantity: 2 » : la pièce arrive deux
  fois) ; les unités (« Units: METRIC / ENGLISH », `$INSUNITS`, `$MEASUREMENT`, sinon devinées
  d'après les tailles, ou imposées : mm, cm, pouces). Les courbes gardent leur forme exacte
  (bords « shape »). Chaque pièce est centrée, son haut à la ligne d'épaule (à la taille si son
  nom dit jupe, pantalon…), sur la zone que son nom suggère (dos / back, manche / sleeve : bras
  gauche puis droit, sinon devant) ; un compte rendu sous le vêtement dit ce qui a été lu.
  Un DXF ne dit ni les coutures ni où se portent les pièces : elles arrivent **non cousues**
  (elles tombent au sol tant qu'on n'a rien cousu) ; dans l'éditeur, zone et hauteur de chaque
  pièce (↑ ↓ : 5 cm, `movePiece`) puis outil « Couture ».
  Vérifié : aller-retour de nos exports (t-shirt avec et sans marges, jupe, cape, robe : contours
  identiques au dixième de millimètre, 263,0 / 250,6 / 101,6 cm pour le t-shirt) ; fichier en
  pouces sans blocs, LWPOLYLINE avec arc et LINE séparées ; fichier façon ASTM (points d'angle,
  noms en capitales, quantité) ; fichier illisible refusé avec un message ; dans l'app, 4 pièces
  lues et affichées dans l'éditeur.
  *Limites* : DXF binaire non lu ; crans (calque 4), droit-fil (7), lignes internes (8) et ligne
  miroir des demi-pièces (6) ignorés — une demi-pièce au pli arrive en demi-pièce ; ARC et
  ELLIPSE isolés non lus ; fichiers de gradation (.rul) non lus : une seule taille ; aucun fichier
  d'un logiciel du commerce n'a été essayé, seulement nos exports et des fichiers écrits à la main.
  *À faire* : proposer des coutures d'après les longueurs de bords et les crans ; export du
  patron libre vers ces mêmes formats (il passe déjà par l'export existant).
- [x] **Bibliothèque commune, sur Neon** (2026-11-22, `lib/library/store.ts`, `app/api/library`,
  `neon.ts`, `db/schema.sql`) : les modèles que l'assistant dessine sont disponibles pour tous
  les visiteurs, et plus seulement dans le navigateur de celui qui les a demandés. Projet Neon
  `couture` (lié par `neon init`, fichier `.neon` ignoré par git) : une table `patterns`
  (Lakebase Postgres : nom, note, vignette, clé du dessin) et un bucket privé `patterns`
  (Object Storage : le dessin, un document JSON par patron), sur la même branche. Le serveur est
  le seul à écrire : la route de dessin `/api/pattern` y range un patron quand c'est un nouveau
  modèle (dessiné à neuf, d'après un autre modèle, ou d'après un vêtement du catalogue) et qu'il
  se coud sans défaut ; `GET /api/library` les liste, `GET /api/library/<id>` rend un dessin.
  Rien ne se modifie ni ne se supprime depuis l'app (choix du 2026-11-22 : « personne »).
  Pilotes, selon les consignes Neon : `pg` (node-postgres) sur l'URL avec pooler, le pool gardé
  entre les requêtes par `attachDatabasePool` (Fluid compute de Vercel) ; Files SDK
  (`files-sdk/neon`) pour le bucket. `npm run db:migrate` applique le schéma (connexion directe).
  Dans l'app : section « Bibliothèque commune » du sélecteur de vêtement, cherchable ; porter
  un patron commun en donne une copie, la retoucher fait une variante dans « Mes patrons » (le
  navigateur) ; l'assistant connaît les 40 derniers patrons communs et repart d'eux. Sans les
  variables Neon (déploiement non configuré), tout retombe sur la bibliothèque du navigateur.
  Vérifié sur une branche Neon de test (`dev-library`, expire le 2026-11-29) : « un débardeur
  court et ample » dessiné en 27 s → fiche dans Postgres, objet de 10 Ko dans le bucket, listé
  avec sa vignette, relu identique, 404 pour un id inconnu ; dans l'app, il apparaît dans la
  bibliothèque commune, la recherche « debardeur » le trouve, un clic le porte. La branche
  `production` répond, vide.
  Les variables Neon de la branche `production` sont dans le projet Vercel (environnement
  Production : `DATABASE_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
  `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, ajoutées le 2026-11-22) : le site en ligne partagera la
  bibliothèque à son prochain déploiement ; les déploiements de prévisualisation, non.
  *À faire* : modération (n'importe qui peut y ajouter en faisant dessiner) ;
  pagination et recherche côté serveur quand elle grandira (200 listés aujourd'hui).
- [x] **Bibliothèque de patrons** (2026-11-22, `components/hooks/useLibrary.ts`) : ce que
  l'assistant dessine est gardé — nom, note, dessin, fermoirs, ceintures — dans le
  `localStorage` du navigateur (`couture.library.v1`, 60 patrons), sans compte, et se retrouve
  dans le sélecteur de vêtement, section « Mes patrons » (vignette du patron à plat, suppression
  par patron), au-dessus du catalogue. Le sélecteur a une **recherche** (nom et description,
  sans tenir compte des accents ni de la casse ; catalogue de la coupe affichée et patrons
  gardés). Porter un patron gardé en donne une copie ; la retoucher enregistre une variante,
  le patron gardé reste ce qu'il était. Un patron qu'on vient de faire dessiner, lui, suit ses
  retouches (c'est le travail en cours), et il est repris tel quel au rechargement de la page
  — ce qui garde enfin un patron dessiné d'une session à l'autre. Un vêtement du catalogue
  retouché par l'assistant (pièce retirée, retouche libre) entre aussi dans la bibliothèque.
  **Ne pas redessiner ce qui existe** : la page dit à l'assistant les patrons gardés ; son
  outil de dessin exige de dire de quel modèle partir (`startFrom` : un patron gardé ou un
  vêtement du catalogue du même genre, ou rien) et, s'il y en a un, la page ne fait pas
  dessiner à neuf : elle envoie ce modèle au modèle de dessin avec la demande comme retouche.
  Une simple consigne dans le prompt n'a pas suffi (Gemini 2.5 Flash redessinait un « poncho à
  capuche » alors qu'un poncho existait) ; le champ obligatoire de l'outil, si.
  Vérifié dans l'app : « dessine-moi un poncho court à col bateau » → dessiné en 26 s, rangé
  dans « Mes patrons », porté de nouveau après rechargement ; recherche « poncho » → 1 patron,
  « capé » → cape et pèlerine, « zzz » → message vide ; « dessine-moi un poncho long,
  jusqu'aux genoux » → fait d'après un poncho gardé, 22 s, enregistré à part, les deux
  premiers inchangés.
  *Limites* : un patron gardé est dessiné en centimètres pour le corps d'alors — porté sur une
  autre morphologie, il garde ses tailles ; la bibliothèque est propre à ce navigateur (pas de
  partage, pas d'export) ; le choix du modèle de départ est celui de l'assistant (il a pris le
  poncho à capuche plutôt que le poncho simple) ; pas de renommage d'un patron gardé.
- [x] **Assistant** (2026-11-22, `lib/assistant/tools.ts`, `app/api/assistant/route.ts`,
  `components/AssistantPanel.tsx`, `components/hooks/useAssistant.ts`) : une conversation gardée
  ouverte à droite de la vue 3D (repliable ; sur téléphone, un bouton l'ouvre par-dessus), avec
  un modèle qui règle l'atelier à la place de l'utilisateur. Ses outils n'ont pas de côté
  serveur : le modèle (Vercel AI Gateway, AI SDK 7 `streamText` + `useChat`) dit quel outil
  appeler, la page l'exécute sur ses propres états et répond ce qui a été fait — mesures relues
  sur le mannequin comprises — puis le modèle confirme. Neuf outils : morphologie (stature, âge,
  corpulence, musculature, poitrine, fermeté, homme / femme), tours fixés en cm (poitrine,
  taille, hanches), ajustements locaux du corps, pose et marche / course, tissu et couleurs,
  tissu sur mesure, vêtement du catalogue et ses réglages, dessin d'un vêtement par description
  (la route `/api/pattern`), vue 3D et cartes de tension. À chaque message la page envoie l'état
  de l'atelier ; le modèle reçoit les 30 derniers messages.
  **Mémoire, sans compte** : les conversations (voir l'historique plus bas) et les
  réglages de l'atelier — mannequin, tours fixés, tissu, couleurs, tissu sur mesure, vêtement et
  réglages de chaque vêtement (`couture.workshop.v1`) — sont gardés dans le `localStorage` du
  navigateur et retrouvés à l'ouverture. Non gardés : la
  pose, un patron dessiné (le dernier vêtement du catalogue porté l'est).
  Modèle : `google/gemini-2.5-flash` (`ASSISTANT_MODEL` pour un autre), sur le même budget de
  5 $ par mois que le dessin de patrons ; budget épuisé ou trop de demandes sont dits en clair.
  Vérifié dans l'app : « rends-le plus grand et plus mince, et passe le t-shirt en lin couleur
  sauge » → stature 183 cm, corpulence 30 %, lin lavé sauge ; « robe en coupe femme de 85 cm,
  tour de taille à 78 cm, fais-le courir » → trois réglages faits ; après rechargement, la
  conversation et les réglages (190 cm, velours bordeaux) sont là.
  *Défaut rencontré* : sans consigne ferme, le modèle répondait « c'est fait » sans appeler
  d'outil ; le prompt dit maintenant que rien ne change sans appel d'outil.
  **Retoucher le vêtement porté** (2026-11-22) : « enlève la capuche » était refusé — l'assistant
  ne savait que choisir un vêtement, bouger ses curseurs ou en faire dessiner un neuf. Cinq
  outils de plus, qui partent du vêtement tel qu'il est (un vêtement du catalogue est d'abord
  copié en dessin ; un dessin est modifié en un pas, annulable dans l'éditeur 2D) :
  retirer des pièces avec leurs coutures (immédiat, rien d'autre ne bouge) ; retouche libre
  (« raccourcis-la aux hanches », « manches plus longues ») — le patron en cours part en
  croquis à `/api/pattern` (`base`), le modèle de dessin le rend modifié, et les pièces revenues
  identiques sont gardées telles qu'elles étaient dessinées ici, courbes et sens de couture
  compris (60 à 90 s) ; poser un fermoir (deux points le long de bords, remis aux bouts voisins
  quand le modèle confond début et fin d'un bord, `clasp.ts` `nearestEnds`) ; poser une ceinture
  sur un bord libre (rigide, froncée ou élastique) ; retirer fermoirs ou ceintures. La page dit
  au modèle les pièces du vêtement, leurs bords (cousus ou libres, d'où à où) et ses accessoires.
  Les outils d'une même réponse s'exécutent l'un après l'autre, la page se mettant à jour entre
  deux : « mets la cape puis enlève la capuche » échouait, le second lisant encore le t-shirt.
  **Historique des conversations** (`couture.assistant.v2`, l'ancien format n'est pas repris) :
  30 conversations gardées, titrées par la première demande ; le bouton « Historique » les
  liste (date, nombre de messages), en reprend une ou l'oublie ; « Nouvelle » en commence une
  sans perdre la précédente.
  Vérifié dans l'app : « mets-lui la cape à capuche puis enlève la capuche » → cape copiée en
  dessin, 3 pièces ; « retire le fermoir » puis « rajoute un fermoir au niveau du cou » →
  fermoir entre les deux devants, aux coins du milieu devant, la cape tient aux épaules ;
  « raccourcis la cape pour qu'elle s'arrête aux hanches » → 73 cm, coutures et fermoir gardés,
  drapée aux hanches (jersey) en 70 s ; deux conversations listées, la première reprise.
  **Cape qui tombait avant son fermoir** (2026-11-22, `lib/sim/model.ts` `CLASP`) : le fermoir
  attend que le vêtement soit en place pour se fermer (1,5 s après la couture, puis 1,2 s) ;
  d'ici là ses deux points étaient libres, et une cape sans capuche dans un tissu qui glisse
  (satin, frottement 0,15) quittait les épaules et finissait au sol. Premier correctif, écarté :
  tenir les deux points à leur distance de pose (1,4 cm) — le devant redevenait un anneau fermé
  pendant que les coutures de la capuche le remontent au menton, et le fermoir finissait dans la
  bouche (signalé le jour même). Retenu : jusqu'à la fermeture, les deux points peuvent
  s'écarter de 10 cm (`CLASP.slack`), pas plus — une largeur de main laisse passer le menton,
  pas le cou. Vérifié sur le GPU : cape à capuche en grosse maille sur le mannequin par défaut,
  mince, et grand et fort (190 cm) : fermée à la gorge (le devant s'ouvre de 10 cm pendant la
  pose, puis se ferme) ; pèlerine en satin : tenue aux épaules, fermoir fermé au cou. L'idée de
  poser la cape en deux parties, devant et dos, déjà enroulées, ne s'applique pas à une cape en
  cercle : c'est un disque plat, qui ne prend sa forme qu'en tombant.
  Banc CPU (`fermoir2` contre `final`) : cape en jersey au repos, croisements du tissu sur
  lui-même 711 contre 1 176, corps mince 1 816 contre 1 462 (même ordre de grandeur : ce sont
  ceux de l'ourlet, déjà connus) ; allongement, chute et pèlerine inchangés.
  **Interface** (2026-11-22) : le formulaire « décrire le vêtement » du sélecteur de vêtement
  est retiré — le dessin par description se demande à l'assistant, qui appelle la même route ;
  la mention « Couture · Atelier 3D » sur la vue est retirée ;
  Tissu / Tension / Étirement sont en haut à droite de la vue, le bouton « Assistant » (quand il
  est replié) en bas à droite. Dans l'éditeur 2D, les pièces se rangent en autant de rangées
  qu'il faut pour être les plus grandes possible dans la place disponible : l'une au-dessus de
  l'autre dans un panneau haut, côte à côte dans un panneau large (avant : une seule rangée,
  une bande au milieu d'un panneau vide).
  Une couture survolée dans la liste « Coutures » de l'éditeur 2D est aussi mise en évidence
  sur le vêtement en 3D (`PatternOverlay.setHighlight`) : ses bords redessinés deux fois plus
  épais dans la couleur de la couture, les autres lignes du patron atténuées. Et dans l'autre
  sens : le bord du patron sous la souris sur le vêtement (`PatternOverlay.pickEdge` : le plus
  proche du pointeur à l'écran, à 9 pixels au plus, sauf si du tissu ou la peau le cache) allume
  sa couture sur le patron 2D et sa ligne dans la liste ; un bord libre (ourlet, encolure) est
  montré seul.
  La pose n'est plus un onglet : un sélecteur sur la vue 3D, sous Tissu / Tension / Étirement
  (Debout, Marche, Assise, Accroupie), avec la cadence quand le mannequin marche (au-delà de
  155 pas/min l'option s'appelle « Course »). La pose ne se remet plus à zéro en changeant
  d'onglet.
  Sous la vue 3D, les boutons Face / Profil / Dos / Buste sont remplacés par un seul
  « Recoudre », qui repose le vêtement porté sur le mannequin, le recoud et le redrape (la vue
  se tourne à la main ; l'assistant sait toujours cadrer une vue). Le bouton de rotation
  automatique est retiré aussi (l'assistant peut encore la lancer ou l'arrêter).
  Le sélecteur de vêtement n'est plus une fenêtre : « Changer » le met à la place du panneau
  latéral (Échap ou la flèche pour revenir), sur deux colonnes.
  Le titre « Atelier » et son sous-titre sont retirés : les onglets sont en haut du panneau.
  Le sélecteur de tissu aussi (plus de fenêtre : il prend la place du panneau), avec une
  recherche (nom, famille, armure, composition, tombé ; sans accents ni casse) ; sans
  résultat, elle propose le « Tissu sur mesure ».
  Pas de transition entre ces contenus (décidé le 2026-11-23, après essai d'un glissé-fondu) :
  le changement est immédiat, le panneau prend sa largeur d'un coup. La vue 3D, elle, ne se
  redessine plus à chaque étape d'un changement de taille (`GarmentViewer.resize` : l'image
  reste centrée dans son cadre et n'est réajustée qu'une fois le cadre au repos, 140 ms).
  L'éditeur 2D fait de même : « Éditer le patron en 2D » le met à la place du panneau,
  qui s'élargit de moitié (360 → 540 px) ; le fermer ramène le panneau. Il ne s'ouvre plus tout
  seul en entrant dans l'onglet Patron, et n'occupe plus la moitié de la vue 3D.
  Le panneau de gauche (« Atelier ») se replie comme l'assistant (flèche dans son en-tête, bouton
  « Atelier » sur la vue 3D pour le rouvrir ; ordinateur seulement, sur téléphone il est la page
  sous la vue) : la vue 3D prend la place, les réglages et l'onglet ouvert sont gardés.
  Le palier gratuit du gateway limite aussi le débit : après une vingtaine de demandes
  rapprochées, « trop de demandes » pendant une minute (dit en clair dans la conversation).
  *Limites* : il ne déplace pas un point ni une couture à la main (éditeur 2D) ; pas de limite
  de débit par visiteur ; pas de test automatisé ; un modèle peut encore annoncer un réglage
  qu'il n'a pas fait — les lignes cochées de la conversation font foi.
- [x] **Patron décrit en texte** (2026-11-22, `lib/pattern/describe.ts`, `app/api/pattern/route.ts`) :
  on décrit le vêtement à l'assistant (« une robe trapèze sans manches, col en V, jusqu'aux
  genoux » ; d'abord un formulaire dans « Dessiner son propre patron », retiré depuis) et une
  IA le dessine et le coud : il arrive en patron libre, porté, retouchable comme un autre. La page envoie la description
  (600 caractères au plus) et les mesures du mannequin à la route `/api/pattern`, qui interroge
  un modèle par le Vercel AI Gateway (AI SDK 7, sortie structurée validée par un schéma zod).
  Le modèle ne rend pas un `FreePattern` mais un croquis plus sûr : pièces (zone, points en cm),
  bords courbés par les points où ils passent, coutures comme paires de bords, ceintures. Le
  sens de chaque couture est calculé (bouts à la même hauteur, ou du même côté pour un bord à
  plat) ; contours remis dans le bon sens ; ids dédoublonnés. Le prompt donne les repères du
  corps, ses mesures et deux patrons du catalogue tracés sur ce corps même (t-shirt, jupe à
  ceinture). Si le croquis ne se coud pas (contour qui se recoupe, bords cousus de longueurs
  différentes à plus de 10 %, ceinture sur un bord cousu), le serveur le dit au modèle et
  redemande une fois ; ce qui reste est affiché sous le vêtement.
  Modèle : `google/gemini-2.5-flash` — le crédit gratuit du gateway refuse les Gemini 3 et 4
  (« Free tier users do not have access to this model ») ; `PATTERN_MODEL=google/gemini-4-hydrogen`
  dès que l'équipe a des crédits payants. Authentification par le jeton OIDC du projet Vercel
  (en local : `vercel env pull .env.local`, à refaire quand le jeton expire, ~12 h).
  Vérifié : aller-retour croquis → patron sur 5 vêtements du catalogue (longueurs à 0,35 cm près,
  sens des coutures identiques) ; robe trapèze, t-shirt ample à manches longues (4 pièces, 10
  coutures, drapé au repos en 7,5 s, allongement p99 7 %), jupe crayon à taille élastiquée
  (ceinture −20 %), « pantalon large » rendu en jupe longue avec l'explication. 23 à 55 s et
  9 000 à 15 000 jetons par patron (2 à 3 centimes).
  **Capes et capuches** (2026-11-22) : l'IA dessine toujours, cape comprise. Premier essai
  d'une cape : sa capuche, dessinée comme une pièce du « devant », était enroulée sur la
  poitrine et cousue au haut de la cape — un anneau autour du cou, la tête dans le trou. Les
  patrons dessinés ont donc quatre zones de plus (`types.ts` Zone, `place.ts`) : « Capuche
  gauche / droite » — une moitié de capuche debout de chaque côté de la tête, x depuis
  l'ouverture du visage vers l'arrière, y depuis la ligne d'épaule — et « Cape · devant / dos »
  — une pièce posée à plat sur les épaules autour du cou, en secteur d'anneau, puis descendue
  autour du cou comme la cape du catalogue (`seatGarment`, désormais par zones). Dans
  l'éditeur, « Pièce + » propose une demi-capuche et des pièces de cape toutes faites ; la cape
  du catalogue se copie en dessin (« Copier le vêtement porté » : même drapé, allongement p99
  7,7 % contre 7,5 %). Un patron dessiné règle la finesse de son maillage sur sa surface (une
  cape longue fait six t-shirts : maillage 2,2 fois plus lâche, ~14 000 sommets).
  Pour l'IA : le croquis porte aussi des fermoirs (points le long d'un bord) ; le prompt montre
  la cape du catalogue dessinée sur ce corps (5 pièces, fermoir au cou) et une capuche à coudre
  à l'encolure du t-shirt ; le sens des coutures capuche ↔ encolure est calculé (le bout côté
  visage va au milieu devant, le bout côté nuque au milieu dos). Vérifications ajoutées, dites
  au modèle : capuche assez haute et assez profonde à mi-hauteur de tête, un seul bord libre par
  moitié de capuche (sinon le dessus reste ouvert), encolure de cape qui fait le tour du cou ;
  un fermoir dont les deux points sont loin l'un de l'autre est remis aux bouts voisins des
  deux bords (le modèle confond début et fin d'un bord). 2 réponses au plus par patron.
  Vérifié dans l'app : « cape ample ouverte devant, capuche en pointe, mi-cuisse » → 5 pièces,
  7 coutures, fermoir, cape sur les épaules et capuche sur la tête, allongement p99 8 % ;
  « sweat à capuche ample » → 6 pièces, 15 coutures, p99 6,4 %, 39 s.
  *Limites* : une cape demande souvent la deuxième réponse (90 s, 5 à 6 centimes) et Gemini 2.5
  Flash simplifie volontiers la capuche ; pas de jambes séparées ; pas de pinces ni de poches ;
  pas de test automatisé.
  *Dépense* : budget AI Gateway de 5 $ par mois sur le projet Vercel `couture`
  (`vercel ai-gateway budgets set project couture --amount 5 --refresh-period monthly`, posé le
  2026-11-22 ; il compte les appels faits avec le jeton OIDC du projet, donc ceux de la route).
  Une fois dépensé, le gateway répond 402 jusqu'au mois suivant et la page le dit (« budget
  mensuel épuisé ») ; c'est un plafond souple, la demande qui le franchit aboutit. La route n'a
  ni authentification ni limite de débit : n'importe qui peut épuiser ce budget, pas plus.
  **Fait (2026-12-14)** : la route demande un compte et tient un quota de jetons par jour et par
  personne, et un plafond pour toute l'application (`lib/ai/guard.ts`).
  Repartir du patron en cours : fait par la retouche libre (`reshapeGarment`, ci-dessous).
  **Réponse en flux** (2026-12-16) : la route répond ligne par ligne (`PatternStreamEvent`,
  `streamText` + `partialOutputStream`) : les pièces au fur et à mesure (toutes les 300 ms, une
  pièce dès trois points), puis le patron ou l'erreur ; l'assistant les dessine pendant qu'il
  attend (« Le patron arrive : 3 pièces », `lib/pattern/drawingProgress.ts`). Les refus d'avant
  le dessin (compte, quota, hors sujet) restent des réponses JSON. *Pas essayé avec un vrai
  dessin* (il coûte des jetons) : vérifié au typage seulement.
- [x] **Variantes du t‑shirt** (2026-12-15, `lib/pattern/tshirt.ts`, `garments.ts`) : deux
  styles de plus sur le bloc t‑shirt, en coupe homme et femme.
  - **Col V** (`vNeck`, réglage « Profondeur du V », 8 cm homme, 11 cm femme) : le milieu
    d'encolure du devant descend d'autant sous l'encolure ronde, la courbe part droite du
    milieu (poignée sur la ligne vers l'épaule, plus contrainte à l'horizontale) et reste
    d'équerre à l'épaule ; les deux moitiés se rencontrent en pointe. L'encolure s'élargit de 1 cm.
  - **Oversize** (`dropShoulder`, réglage « Épaule tombante », 7 cm homme, 6 cm femme ; aisance
    poitrine 30 / 26 cm, aisance manche 14 / 12, longueur auto + 6 cm) : la couture d'épaule
    passe le point d'épaule d'autant et descend sur le bras (pente + 0,45 cm par cm),
    l'emmanchure descend de la moitié ; la tête de manche, recalée sur l'emmanchure, s'aplatit.
    Placement avant couture (`lib/garment/place.ts`) : la manche démarre d'autant plus bas sur le
    bras (épaule du patron au-delà de l'articulation + 5 cm, la règle des manches montées) ;
    sans cela, 470 croisements au repos, 126 avec.
  - **Mesuré** (`npm run bench`, 3 scénarios ajoutés) : col V femme sur une femme, en marche :
    p99 12,8 %, 61 croisements en moyenne (t‑shirt femme : 13,6 %, 29) ; oversize homme en
    marche : p99 9,7 %, 230 croisements ; oversize femme en denim : p99 11,0 %, 167. Les
    croisements viennent de l'ampleur (aisance 30 cm sans épaule tombante : 125 au repos), pas
    de l'épaule.
  *Limites* : pas d'image dans le sélecteur tant que `tools/thumbnails/capture.mjs` n'a pas été
  relancé (il lit les styles dans `garments.ts`) ; le bord-côte d'un col V n'a pas d'onglet à la
  pointe.
- [x] **Finitions des bords libres** (2026-12-15, `lib/pattern/finish.ts`, onglet Patron,
  étape Découpe « Finitions des bords ») : chaque bord libre — encolure, bas, bas de manche,
  emmanchure d'un débardeur, taille sans ceinture — est fini sur tout son tour (le même anneau
  qu'une ceinture, `beltRing` ; les deux bas de manche, ou de jambe, se choisissent ensemble) :
  - *ourlet replié* : la marge d'ourlet (par défaut là où le patron en a une) ;
  - *bord-côte* : marge de couture, et une bande à couper — 85 % du tour, 2 × 1,5 cm de haut
    (3 cm pour un bas) + marges, pliée en deux, côtes dans la hauteur ; par défaut à l'encolure
    d'un t‑shirt ; laissée hors du placement sur le tissu (elle se coupe dans la maille côtes) ;
  - *biais* : sans marge, une bande de 4 cm (1 cm fini, pliée en quatre) sur le tour + 2 cm,
    droit-fil à 45°, laissée hors du placement (en bandes raccordées dans les chutes, ou biais
    du commerce) ;
  - *parementure* : marge de couture, et une pièce par pièce du patron, à la forme du bord,
    5 cm de large (6 cm le long d'un bas), marges aux bouts, bord intérieur surfilé
    (« Parementure · Encolure · Devant ») ; par défaut sur les autres bords à marge de couture
    (encolure d'une pèlerine, taille sans ceinture) : la ligne de coupe par défaut reste celle
    d'avant, mais les parementures comptent maintenant dans le métrage ;
  - *bord franc* : sans marge.
  Le choix change la ligne de coupe (et donc l'éditeur 2D, l'aperçu, le placement, la métrage),
  ajoute ses pièces aux exports PDF, SVG et DXF (« Biais · Bas de manche ×2 ») et écrit l'étape
  de l'ordre de montage (`assembly.ts`). Gardé avec les réglages de coupe (`Allowances.finishes`).
  *Limites* : pas dans la simulation (la 3D reste le patron net ; un premier essai d'ourlet
  automatique sur tous les bords — masse ×2, flexion ×4, épaisseur ×3 — avait été retiré, voir
  l'historique git) ; pas enregistré avec le projet, comme les marges .
  La parementure d'une taille à pinces est d'un seul morceau, pinces fermées, un cran à chacune. Dans un mini patron, bandes, biais et parementures
  rétrécissent avec lui.

## 3. Réalisme de la simulation

- [x] **Auto-collision** du tissu (`lib/sim/selfCollision.ts`, `lib/sim/untangle.ts`, noyaux
  `self*WGSL`), distance minimale entre couches = épaisseur + 2 mm :
  - **sommet ↔ triangle** (× ½, l'autre couche fait l'autre moitié) et **arête ↔ arête** (points
    les plus proches, correction répartie PBD sur les 4 extrémités) — l'arête ↔ arête attrape les
    couches qui se croisent en biais et les coutures repliées à plat, où aucun sommet ne tombe dans
    un triangle. Corrections moyennées par sommet (Jacobi) ;
  - côté mémorisé à la passe précédente (un élément qui a traversé est renvoyé de son côté) ;
  - hachage spatial par tri par comptage (compte, préfixe sur un groupe de travail, remplissage),
    sans limite de capacité par case ; triangles et arêtes dans deux grilles. L'arête ↔ arête,
    coûteuse (~300 candidates par arête), ne porte que sur les arêtes proches d'une autre couche
    (marquées par le passage sommet ↔ triangle) et seules celles-ci sont hachées : sans ce tri, la
    marche tombait à ~27 i/s ; avec, 120 i/s ;
  - **listes de candidats par image** (2026-12-16, GPU) : le hachage n'est plus refait à chaque
    passe mais une fois par image, et il sert à écrire, pour chaque sommet, la liste des
    triangles qu'il peut rencontrer pendant l'image, et pour chaque arête proche d'une autre
    couche, celle des arêtes ; les dix passes de l'image ne lisent que ces listes (voir
    « Performance », point 5) ;
  - **démêlage** (2026-12-23, d'après Volino et Magnenat-Thalmann 2006) toutes les 0,2 s simulées :
    là où une arête traverse un triangle, leurs sommets sont « libérés » (aucun côté imposé) et
    avancent, à chaque passe, dans le sens qui raccourcit la ligne où les deux couches se
    traversent. Remplace le découpage en îles (Baraff et al. 2003), qui ne savait rien faire d'une
    ligne ouverte. Sur GPU, positions relues de façon asynchrone et analyse dans le worker ;
  - une passe tous les 2 sous-pas (GPU), 5 (CPU) ; démarre 0,4 s après la couture, ou dès le départ avec des manches (`SELF_DELAY`,
    filet de sécurité : le démêlage défait aussi un croisement figé dès la fin de la couture).
  Mesures (croisements arête ↔ triangle en moyenne, maillage et réglages GPU) : marche bras à 20°
  106 sans auto-collision → 4,8 sommet ↔ triangle seul → 0 avec arête ↔ arête et démêlage ; bras à
  15° 206 → 66 → 0 ; tour bras à 15° 97 → 76 → 0. Nappes emmêlées sur un disque de 3 cm : figées
  sans démêlage (76 croisements), démêlées en 20 passes avec.
  *Limites* : bras sous 20° (épaule écrasée par le skinning : c'est la peau qui pince la manche) ; pour
  plusieurs vêtements, il faudra ordonner les couches (côté imposé entre vêtements).
- [x] **Habillage sans croisement des vêtements à manches et à col** (2026-12-23, `place.ts`,
  `prepare.ts`, `model.ts`, `layers.ts`) : les croisements de la chemise et de la veste venaient de
  la façon de les poser et de les coudre, pas de l'auto-collision.
  - Les manches étaient posées **à travers** le tronc (219 à 339 croisements avant même de coudre) :
    le tronc est posé entre elles, et l'auto-collision agit dès le départ, le tissu ne dépassant pas
    0,6 m/s pendant la couture (`SEW_SPEED`) ;
  - le **col est cousu en dernier** (`LATE`), une fois l'encolure passée dessous ; poids, vitesse et
    amortissement viennent ensuite peu à peu (`RELEASE`), et le corps ne bouge qu'une fois les boutons
    fermés ;
  - une bande entoilée ne plie jamais plus facilement que son entoilage (`DOUBLED.interfacing`, ordre
    de grandeur, non mesuré) ;
  - **ordre des couches** : le tronc sous les manches ; « ce devant passe sur l'autre » ne vaut plus
    que près du premier bouton. Imposé jusqu'en bas, il tirait à travers lui-même un pan replié par
    une jambe ou par la main, et le nouait.
  Mesuré sur la carte graphique du Mac (tirages propres, avant → après) : chemise satin 9/12 → 6/6 au
  repos, 4/6 → 6/6 en se mettant à marcher ; chemise jersey 11/12 → 12/12 et 5/6 → 6/6 ; veste jersey
  10/12 → 9/12 et 4/6 → 4/6. Ourlet de chemise satin relevé puis lâché (banc) : 590 à 1760 croisements
  → 121 à 158.
  *Limites* : une pointe de col de la veste en jersey rentre parfois sous le devant (comme avant) ;
  en repli CPU, plus de croisements à l'aisselle du t-shirt femme (47 au lieu d'une vingtaine), et une
  arête de 1 cm de la couture d'épaule du t-shirt jersey tendue de 45 % au lieu de 32 %. Le démêlage
  reste nécessaire : sans lui, les bancs sont moins bons.
- [x] **Vêtement tiré à la main** (2026-12-23, `layers.ts`, `untangle.ts`, `selfCollision.ts`) : un
  col tiré restait debout d'un côté et roulé de l'autre, un t-shirt oversize se nouait à l'emmanchure.
  - Le sens où le col regarde est recalculé à chaque passe : connu avec 0,1 s de retard, il le
    poussait du mauvais côté. Relevé, un col n'a plus d'ordre jusqu'à ce qu'il redescende ;
  - une fois le vêtement porté, le tronc n'est plus tenu sous les manches (`isWorn`), sauf sur le
    maillage grossier (`trunkOrder`) ; le démêlage défait ce qui se croise.
  Mesuré sur la carte graphique du Mac : col retombé 10 fois sur 10 (2 mauvais sur 3 avant), oversize
  tiré sans nœud 12 fois sur 12 (6 nœuds sur 8 avant), oversize en marche 123 à 517 croisements
  (534 à 1468 avant), veste en denim en marche 0 (16 à 59 avant).
  *Limites* : petits plis dans la manche de l'oversize en marche ; le bout du pied de col peut bouger
  quelques secondes après avoir été lâché.
- [x] **Animation du mannequin** (onglet « Pose » + boutons Marche / Tour) : par défaut, une fois le
  vêtement cousu, bras le long du corps (20°, `ARM_SPREAD`) et coudes relâchés (jusqu'à 35°
  d'extension quand les bras descendent : la pose de repos a les coudes pliés de 44°, avant-bras vers
  l'avant) ; bouton « Repos » pour la pose de couture (bras en A) — *remplacé depuis : bras à 20° dès
  la couture, sans réglage ni bouton « Repos », voir « bras le long du corps dès le départ » plus bas*. Le réglage « Proportions » d'Anny
  n'est plus proposé (fixé à 0,5). **Mains placées à la souris** (onglet Pose : repère de translation
  à trois axes sur chaque poignet, `lib/viewer/HandHandles.ts` — flèche = déplacement contraint à
  l'axe, centre = libre face à la caméra ; axe vu de face masqué et non saisissable ; taille constante
  à l'écran) : cinématique inverse à deux segments
  (`lib/avatar/armIK.ts`, coude du côté où il est au repos, cibles hors d'atteinte ramenées à bras
  tendu), bras indépendants, cible lissée (0,2 s) pour que la simulation suive ; remplace l'écartement
  et le balancier de la marche pour ce bras ; « Libérer les mains », le curseur ou « Repos » rendent
  les bras au réglage commun. Le vêtement est toujours cousu au repos, la pose s'applique ensuite.
  *Limites* : main au-dessus de la tête ou derrière le dos = zone fragile de la collision en espace
  repos (épaule).
  Écartement des bras
  (20–70°), marche sur place en boucle (60–150 pas/min, foulée proportionnelle), un tour complet sur
  le socle. Le vêtement est toujours cousu dans la pose de repos (bras en A) ; la pose choisie
  s'applique après la couture (`MOTION_DELAY`). Collision « en espace repos » : chaque sommet du
  tissu est ramené dans la pose de repos par l'inverse de la transformation mélangée (poids de la
  grille d'influences dérivée du SDF), testé contre le SDF de repos puis reposé ; frottement relatif
  à la peau. Deux itérations de point fixe + test de cohérence (|M₁·q₀ − p| < 5 mm) : là où le
  bras libère l'espace qu'il occupait au repos (bras levés), l'antécédent est ambigu (dans le torse
  avec les poids du bras, dans le bras de repos avec ceux du torse) ; sans ce test le tissu y était
  expulsé le long du bras et tout le t-shirt remontait. Écart corps de collision / peau rendue :
  p99 0,3 mm. Aucune pénétration mesurée
  (jersey, denim) contre un SDF indépendant du corps posé.
  Marche pilotée par les pieds (comme sur un tapis roulant) : en appui le pied est au sol et recule
  à vitesse constante (talon, pied à plat, pointe), en oscillation il revient sur un arc ; IK à deux
  segments hanche-genou, inclinaison du pied à la cheville, bassin abaissé au double appui juste
  assez pour que la jambe avant touche le sol (oscillation verticale ~3 cm). Les deux pieds touchent
  donc le sol ensemble quelle que soit la morphologie (±3 mm) ; des courbes d'angles imposées
  faisaient flotter un pied et enfoncer l'autre, et le corps sautillait de l'un à l'autre.
  *Limites* : marche sur place (le pied d'appui glisse comme sur un tapis), écartement des bras
  limité à 20° (en dessous, le skinning écrase le dessus de l'épaule et pince la manche), solveur
  CPU ~3× plus lent quand le corps bouge (la marche passe au ralenti si le processeur ne suit pas).
- [x] **Marche, course et postures** (2026-11, `lib/avatar/motion.ts`) :
  - marche resserrée : les chevilles viennent à 5,5 cm du plan médian (12–13 cm entre elles au lieu
    de 28 ; la pose de repos a les pieds écartés de 41 cm), l'adduction étant calculée sur la
    longueur de jambe de la morphologie ; pied en oscillation continu en vitesse (il part et arrive
    à la vitesse qu'il a au sol : cubique d'Hermite) ; jambe qui ralentit en arrivant en extension
    (`SOFT_REACH`). Saut de vitesse le plus fort d'un point de peau : 0,5 m/s (1,45 avant) ;
  - **course** au-delà d'un seuil de cadence (`RUN_CADENCE` : marche jusqu'à 135 pas/min, course à
    partir de 155, fondu entre les deux ; curseur jusqu'à 180) : appui raccourci (38 % du cycle, donc
    phase de vol), foulée plus longue sur genoux fléchis, pied levé haut derrière, bassin au plus bas
    en milieu d'appui et remontant en vol (3 cm), buste penché, coudes fléchis. En vol aucun pied ne
    porte le corps : l'ancrage au sol du squelette s'estompe avec le poids total des pieds
    (`Skeleton.pose`), et les pieds sont posés sur les mêmes points de semelle que cet ancrage —
    sinon tout le corps sautait de 1,5 mm à chaque pose de pied ;
  - **postures** « Assise » et « Accroupie » (onglet Pose) : chevilles placées depuis les hanches
    par la même cinématique inverse, pieds à plat au sol, transition de 1,4 s ; s'asseoir arrête la
    marche, marcher relève le mannequin. Le siège n'est pas représenté ;
  - bouton « Tour complet » retiré de l'interface (`GarmentViewer.turn` existe toujours) ;
  - **bras le long du corps dès le départ** (`ARM_SPREAD` = 20°, plus de réglage d'écartement) : le
    vêtement est cousu dans cette pose, on ne voit plus les bras partir de la pose en A puis
    descendre. Les pièces placées le long des bras (manches) le sont deux fois, autour du bras de
    repos (espace de collision, `PreparedGarment.initial`) et autour du bras posé (départ de la
    simulation, `start`) ; les autres ne bougent pas. Mesuré aux réglages GPU sur le solveur de
    référence : t-shirt jersey 0 croisement, étirement moyen 0,79 %. *Limite* : l'aisselle plus
    serrée laisse des croisements sur le t-shirt en jersey — ~30 en repli CPU (maillage 1,5 cm ;
    0 en pose en A), 16 mesurés sur le GPU réel ;
  - onglet Pose réduit à un bloc « Posture » : Debout, Marche (ou Course), Assise, Accroupie ; la
    cadence n'apparaît qu'en marche. Sections « Bras » et « Mains » retirées (la cinématique
    inverse des bras et les repères de poignet restent dans le code, sans interface).
  *Limites mesurées (repli CPU)* : en course le t-shirt tient (étirement 0,7 %) mais se croise
  (≈ 95 croisements, pénétration jusqu'à 15 mm) ; accroupi ou assis, les cuisses rejoignent le buste et
  la collision en espace repos ne sait plus de quel côté pousser : 500–900 croisements, pénétrations
  de 3–5 cm. Les postures sont donc justes pour le corps, approximatives pour le vêtement.
- [x] **Peau visible à travers la cape, sur les épaules** (2026-11, `lib/avatar/motion.ts`,
  `lib/sim/posedBody.ts`, `lib/sim/bodySdf.ts`, `lib/garment/prepare.ts`, mesure `skin through` du
  banc) : au repos, deux trous symétriques sur les épaules. Les coutures étaient fermées (écart max
  0,2 mm) : c'était la peau, au travers du tissu. Quatre causes, quatre mesures :
  - *pose de référence* : la collision se résolvait dans la pose A du mannequin (bras à 40°) alors
    qu'il se tient bras à 20°. Même immobile, chaque sommet passait donc par le skinning inverse,
    dont l'erreur (poids de la grille, interpolés) croît avec l'écart à la référence : jusqu'à 7 mm
    sur le dessus de l'épaule, et en maillage grossier le test de cohérence privait de tout contact
    3 sommets de la jonction épaule / encolure. La référence est maintenant la pose debout
    (`standingBody`) : l'animateur donne les os depuis cette pose (identité à l'arrêt) ; le corps
    affiché, la mise en place du vêtement et le champ de distance en partent. Une seule mise en
    place au lieu de deux (`initial` et `start`). Écart de pose au repos : 0 ;
  - *sphères des membres* : bras le long du corps, la sphère englobante de l'avant-bras (21 cm)
    recouvrait la hanche, dont le tissu recevait la marge des impacts (28 mm) : jupe en marche
    étirée de 15 à 33 % (p99). Capsules ajustées à chaque membre (axe principal de ses sommets) ;
  - *marge peau réglée sur la maille* (`skinGapFor`) : une part pour l'erreur du champ de distance,
    plus la flèche d'un triangle posé sur une partie convexe, L² / (6R) : 3 mm jusqu'à 1,5 cm de
    maille, 3,9 mm à 2,2 cm, 5,9 mm à 3,3 cm. À 9 mm la peau est cachée aussi, mais le tissu n'a
    plus de place entre le bras et le corps et se croise (460 croisements en marche) ;
  - *champ de distance exact près de la peau* (`bodySdf.ts` `exactBand`, les triangles du corps
    voyagent avec la requête) : à moins de 3 cm d'un sommet, distance exacte aux triangles au
    lieu du plan du sommet le plus proche, signe par la normale interpolée au point le plus
    proche. Écart entre le champ et la vraie distance, là où le tissu repose sur épaules et cou :
    1,0 → 0,24 mm (quadratique), pire cas +1,6 → +0,8 mm (ce qui reste est l'interpolation sur
    les cellules de 1 cm) ; préparation + 0,15 s. Le liseré de peau qui subsistait dans le pli
    capuche / épaule après une marche a disparu sur le GPU réel ;
  - *parties anguleuses gonflées selon la maille* (`bodySdf.ts` `inflateSharp`) : avec une
    corpulence mince, la peau ressortait encore de 0,6 à 2,4 mm sur le dessus des épaules, sous
    les plus grands triangles de la cape (jusqu'à 3,9 cm le long de la couture d'épaule, 1,75 ×
    la maille), tous leurs sommets pourtant à la marge. Un triangle posé en travers d'une arête
    s'enfonce de côté² × courbure / 8 (/ 6 une fois étiré) : là où la courbure du champ — son
    laplacien — dépasse celle d'un membre (rayon 5 cm), la distance est réduite d'autant, 9 mm
    au plus. La marge suit donc le corps au lieu d'être la même partout : rien de plus sur les
    parties rondes (bras, torse), où une marge uniforme plus grande faisait se croiser le tissu.
    GPU réel, corpulence mince, jersey et fermoir : 3 points de peau au repos → 0, et 0 pendant
    8 s de marche et après l'arrêt.
  Mesuré en repli CPU, avant → après : cape jersey au repos, 99 → 1 point de peau visible (10 →
  0,5 mm) et 82 → 0 sommets sous la peau ; cape laine en marche 91 → 0 ; t-shirt jersey au repos
  2 → 0, croisements 32 → 15 ; jupes inchangées ; contact 7 × moins cher au repos (plus de skinning
  inverse), 15 % plus cher en mouvement (capsules). Sur le GPU réel (cape, maille 2,2 cm) : 0 point
  visible au repos.
  *Reste* : accroupi et assis inchangés ; la cape en jersey, sans fermoir, glisse des épaules en
  marchant (après 4 s de marche, 65 % du dessus des épaules encore couvert ; 67 % avant ces
  changements — un fermoir au cou la retient, voir « Fermoir ») ; le bord de l'oreille peut percer la capuche (plus fin qu'un triangle, comme les
  doigts). Non retenu : corps rendu 2 mm en retrait de la surface de collision (le liseré
  disparaissait, mais les lèvres s'ouvraient).
- [x] **Bras et mains qui traversaient la cape en courant** (2026-11, `lib/sim/posedBody.ts`,
  mesure `limbs through` du banc) : en marche rien ne traversait ; en course (170 pas/min) les
  avant-bras étaient à travers le tissu 85–91 % du temps. Trois causes, trois mesures :
  - *membre invisible* : la collision en espace repos suit chaque sommet depuis sa position
    précédente ; le tissu qui pend devant le buste ne « voit » pas l'avant-bras qui arrive. Un sommet
    sans contact est donc aussi testé contre les extrémités qui s'éloignent beaucoup de leur place de
    repos (avant-bras, mains, jambes, pieds : `SdfGrid.limbs`, transformation rigide de leur os), et
    suivi sur ce membre ensuite ;
  - *effet de coin* : les contacts ne portent que sur les sommets, repoussés à l'écart de l'axe du
    membre ; un avant-bras rapide écartait les sommets plus vite que l'étirement ne les retenait, et le
    triangle finissait enfilé sur le bras (arêtes à 2–3 × leur longueur, sommets pourtant bien à 5 mm
    de la peau). Au-delà de 1,5 m/s de vitesse relative sur une extrémité, le sommet reste donc où il
    a été touché (point d'entrée de sa trajectoire, cherché par dichotomie) au lieu de glisser autour ;
  - *doigts plus fins que le maillage* : la marge de contact grandit avec la vitesse relative (distance
    parcourue en 5 ms, 2,5 cm au plus) : le tissu part avant que la main n'arrive, sans écart au repos.
  Résultat : plus aucun membre à travers sur le solveur de référence (repli CPU et réglages GPU) ;
  sur le GPU, avant-bras 0 % (100 % avant), mains 21 % par une mesure approchée. Marche inchangée.
  *Contrepartie* : un membre qui emporte le tissu le secoue ; la cape, sans attache, quitte les
  épaules du coureur, et se replie sur elle-même plus vite que l'auto-collision ne la démêle
  (croisements × 5 en course, repli CPU).
  Essai retiré : tester aussi le milieu des arêtes — sur un corps convexe il est toujours un peu
  sous la marge des sommets, la passe repoussait donc sans frottement tout le tissu posé (cape qui
  glisse au sol même en marche) ; limitée au voisinage de la peau, elle n'empêchait plus rien.
  *À faire* : une attache de cape (comme la ceinture de la jupe).
- [x] **Cape qui marche à 1–8 i/s** (diagnostic 2026-11) : deux causes. (1) Rythme « temps réel » sans
  garde-fou : une image simulée un peu au-dessus du budget (~14 ms GPU pour la cape + le rendu)
  faisait rattraper jusqu'à 6 images d'un coup, puis saturer la file GPU (gel ~0,7 s). Désormais au
  plus 2 images simulées en vol et 2 de rattrapage : le mouvement ralentit au lieu de geler. (2) Lancer
  la marche pendant la chute de la cape la coinçait entre le bras et la hanche : tissu écrasé, jusqu'à
  5 500 triangles dans une case de 2,7 cm, auto-collision ×40 (380 ms / image) jusqu'à la perte du
  GPU. Désormais `settleTime` (temps de tomber avant que le corps bouge, cape 3 s) et plafond de
  256 candidats par sommet / arête dans l'auto-collision (GPU et CPU), pour que le coût reste borné
  si du tissu se fait écraser quand même (filet non mis à l'épreuve : l'écrasement n'a pas pu être
  reproduit à la demande une fois le délai en place).
  Coût mesuré (GPU, marche) : t-shirt 9–11 ms / image simulée, jupe 12, cape 12–14 ; l'auto-collision
  en fait ~55 %. Reconstruire la table de hachage coûte cher (préfixe sur un seul groupe de travail,
  10 fois par image) : une table 8× plus grande est plus lente.
- [ ] **Performance : mesures et plan** (état au 2026-11-22).
  Coût d'une image simulée sur le GPU (ms ; le temps réel en laisse 16,7, rendu compris ; mesuré
  dans l'app en mettant 10 images en file d'un coup, 20 sous-pas) :

  | Vêtement (sommets) | repos | marche | course | course sans auto-collision |
  | --- | --- | --- | --- | --- |
  | t-shirt (9 700) | 10,4 | 10,5 | 11,1 | 5,1 |
  | robe (13 050) | 11,3 | 12,7 | 13,9 | 6,0 |
  | cape (12 580) | 14,2 | 13,2 | **19,1** | 5,6 |

  La course ne coûte pas plus que le repos, sauf pour la cape (tissu écrasé : plus de candidats
  d'auto-collision), seule à sortir du budget : elle court au ralenti. L'auto-collision fait 50 à
  70 % du coût partout. Le repli CPU (maillage 2 fois plus lâche, 10 sous-pas) est à 25–120 ms par
  image : jamais en temps réel dès que le corps bouge. Ce qui cède en course est la tenue, pas la
  vitesse : cape en laine, 5 000 à 9 400 croisements et jusqu'à 51 points de peau ; t-shirt, 30
  sommets sous la peau, 20 % d'allongement au pire.
  *À faire, dans l'ordre* :
  1. ~~Sonde GPU rejouable~~ : fait (2026-12-07), `npm run bench:gpu` — la mesure ci-dessus en
     une commande (vêtements × repos / marche / course, avec et sans auto-collision),
     enregistrée avec les résultats du banc (`--label`, `--compare`) ; Chrome sans fenêtre piloté
     par son protocole DevTools, sans dépendance (`tools/sim-bench/gpu.mjs`, `gpu-probe.js`).
     Relevé du jour, mode mouvement compris (ms par image ; M3 Pro) :

     | Vêtement (sommets) | repos | marche | course (mode mouvement) | course, simulation entière |
     | --- | --- | --- | --- | --- |
     | t-shirt (9 704) | 9,3 | 9,7 | 5,2 | 10,5 |
     | robe (13 052) | 11,2 | 11,6 | 5,3 | 12,3 |
     | cape (12 581) | 13,4 | 12,0 | 5,6 | 13,6 |

     L'auto-collision fait 54 à 64 % du coût au repos et en marche. La cape au repos va de 13,4
     à 16,8 ms d'un lancement à l'autre : au-dessus du budget dans le pire cas. *Reste* : pas de
     seuil sur ces temps (un relevé à comparer, pas un contrôle).
  2. ~~Budgets et seuils au banc~~ : fait (2026-12-07), `npm run bench:check` — échec si le
     coût par image, l'allongement, les croisements, les sommets sous la peau, la peau visible
     ou le glissement d'un scénario sortent de leur budget (`tools/sim-bench/budget.ts`,
     référence versionnée `reference.json`). Ce que la mise au point a montré : le solveur est
     déterministe, mais les mesures de contact sont chaotiques dans 24 scénarios sur 33 (tissu
     0,01 % plus lourd : cape en laine en marche, 320 → 847 croisements au pire). La référence
     est donc une plage prise sur 6 lancements décalés, le budget laisse sortir de la plage de
     sa largeur plus une marge, et un scénario hors budget est relancé une fois avant d'échouer.
     Conséquence pour toute comparaison avant / après (`--compare`) : sur ces scénarios, un
     écart qui tient dans la plage de `reference.json` n'est pas un résultat. Détail et
     vérifications : README du banc. *Reste* : le contrôle prend 17 min et la référence 35 ;
     pas encore d'intégration continue ; le budget de temps (solveur CPU) est lâche, 30 à 70 %
     selon le scénario — celui du GPU attend la sonde (1).
  3. ~~Mode mouvement~~ : fait, voir ci-dessous.
  4. ~~Pour la marche de la cape (13 ms, près du budget)~~ : fait par le point 5. (L'essai
     « auto-collision tous les 3 sous-pas » est écarté : 7 × plus de croisements, sommets sous
     la peau.)
  5. ~~Listes de candidats par image~~ : fait (2026-12-16, `lib/sim/selfCollision.ts` `detect`,
     noyaux `selfListTriWGSL` / `selfListEdgeWGSL`). Mesure d'abord (`npm run bench:gpu --
     --kernels`, cape au repos, 8,9 ms d'auto-collision sur 13,3) : arête ↔ arête 3,9 ms,
     sommet ↔ triangle 1,9, hachage des triangles 1,6 et des arêtes 1,0, application 0,5 — la
     phase étroite pèse le double du hachage. Désormais, une fois par image : hachage, puis
     pour chaque sommet la liste (32 au plus) des triangles à moins de `reach` + 1 cm de leur
     plan et dans lesquels il se projette, ou presque (marge barycentrique 0,9 : sous 1, les
     triangles voisins de sa propre couche restent en général dehors) ; pour chaque arête d'un
     sommet près d'une autre couche, la liste (48 au plus) des arêtes à moins de `reach` +
     8 mm. Les dix passes de l'image ne font que la phase étroite sur ces listes, mêmes
     formules qu'avant. Coût par image sur le GPU (ms ; M3 Pro, avant → après) : cape au repos
     13,3 → 7,8, en marche 12,8 → 8,5, course en simulation entière 13,8 → 8,0 ; t-shirt au
     repos 8,7 → 5,9, en marche 9,8 → 6,5, course en simulation entière 9,6 → 6,7.
     L'auto-collision de la cape au repos passe de 8,9 à ~3 ms.
     Tenue, comparée au banc avec les réglages du GPU sur le solveur CPU (listes à chaque passe
     sans marge = l'algorithme d'avant, `--cloth '{"selfLists":false}'`) : t-shirt denim au
     repos et jersey en marche identiques (0 et 37 croisements en moyenne) ; cape en jersey au
     repos 5 croisements en moyenne contre 6 ; cape en laine en marche 6 contre 5 (17 au pire
     contre 12) ; jupe en marche 15 contre 8 (dans la plage de sa référence, 10 à 18).
     *La marge des arêtes compte* : à 4 mm, la cape au repos gardait 63 croisements en fin
     d'essai (103 en moyenne) — pendant sa chute les plis se rejoignent plus vite ; à 8 mm, 5.
     Élargir la marge des triangles (2,5 cm) ne changeait rien ; refaire les listes deux fois
     par image corrigeait aussi, pour plus cher.
     Le repli CPU ne fait que deux passes par image : la liste par image y coûtait plus qu'elle
     ne rapportait (cape : 3 × plus lent). Il refait donc ses listes à chaque passe, sans
     marge (`SELF_LISTS`, `ClothParams.selfLists`) — l'algorithme d'avant, écrit autrement :
     sur 7 scénarios du banc (t-shirt en marche et accroupi, capes au repos, en marche et en
     course, jupe assise et sans ceinture), mesures identiques au dernier chiffre à celles de
     l'ancien code sur le même mannequin, et même temps (cape au repos 60 ms contre 61).
     Les sommets que le démêlage a « libérés » n'entrent dans aucune liste (sans cela, le repli
     CPU était 2 à 4 × plus lent là où le tissu est écrasé : course, accroupi).
     *Limites* : deux couches qui se rapprochent de plus de 1 cm (triangles) ou 8 mm (arêtes)
     pendant une image ne sont vues qu'à l'image suivante ; listes pleines dans un tissu écrasé
     en boule (candidats au-delà de 32 / 48 ignorés, comme le plafond de 256 d'avant) ; deux
     scénarios de cape aux réglages du GPU ajoutés au banc (`--full`) pour surveiller ce point.
- [x] **Mode mouvement, à la manière d'un jeu vidéo** (2026-11-22, `lib/sim/tether.ts`) : quand le
  corps court (`Animator.running` : allure de course établie), le vêtement est tenu par des
  attaches au squelette et l'auto-collision n'est plus résolue ; à l'arrêt ou à la marche, retour
  à la simulation complète. Les attaches sont posées à chaque repos, corps debout : chaque sommet
  est relié à son appui — l'endroit où le vêtement repose sur le corps le plus proche le long du
  tissu, les plus hauts d'abord (la cape pend des épaules, pas de l'avant-bras qu'elle frôle ; la
  jupe, de la taille) — et ne peut s'en éloigner de plus que sa distance le long du tissu drapé
  (+ 5 % et 2 cm). C'est la contrainte « long range attachment » (Kim, Chentanez, Müller 2012) des
  moteurs de jeu : rien ne s'étire sans fin ni ne se décroche, et dans cette longueur le tissu
  reste simulé (il vole, le corps le repousse). Calcul des attaches dans le worker (Dijkstra sur
  les arêtes et les coutures, depuis les positions relues du GPU), contrainte en un noyau WGSL
  avant les contacts ; même code sur le repli CPU.
  Première version écartée : chaque sommet tenu dans une sphère autour de sa place au repos
  portée par l'os de son appui (« motion constraint ») — parfait pour le t-shirt, mais cape et
  jupe s'y déchiraient (allongement p99 110 % et 350 % au banc : des voisins portés par des os
  différents s'écartent plus que leur rayon).
  Mesures, course à 170 pas/min. GPU réel (ms par image simulée, avant → après) : t-shirt 11,1 →
  5,2 ; robe 13,9 → 5,8 ; cape 19,1 → 6,3 ; jupe longue 16,2 → 6,5 — tout court en temps réel.
  Tenue sur le GPU : cape, allongement p99 17 % en course, 8,5 % après l'arrêt (7,5 % avant) ;
  jupe longue, 55 % en course au lieu de 180 % et 14 % après l'arrêt au lieu de 70 % (en
  simulation complète elle est piétinée et ne s'en remet pas). Banc CPU (`--only " run"`,
  résultats `mouvement2`), mode mouvement contre simulation complète : cape en laine, 0 point de
  peau visible au lieu de 51, croisements 3 700 contre 4 300 en moyenne, 62 ms contre 87 ; jupe,
  allongement p99 au pire 48 % contre 65 %, chute 8 cm contre 15,5, 40 ms contre 57 ; t-shirt,
  tenue égale, 46 ms contre 61. *Limites* : sans auto-collision le tissu peut se traverser
  lui-même pendant la course (les couches se remettent en ordre à l'arrêt, par le démêlage) ; un
  vêtement mis en course avant son premier repos n'a pas d'attaches et court en simulation
  complète ; la marche reste en simulation complète (cape : 13 ms).
  **Cape emmêlée en passant de la course à la marche** (2026-12-23) : sans auto-collision, la
  course roulait la cape en boule, et le démêlage ne la défaisait pas ensuite. Un vêtement ample
  (cape, pèlerine) est maintenant rappelé pendant la course vers son tombé au repos, puis y
  revient en douceur en 1,3 s à la fin ; les attaches sont posées avant le premier mouvement. Le
  test des avant-bras et des tibias ne repousse plus le tissu posé près du coude ou du genou
  (`SAME_PLACE`). Les mains ne retiennent plus le tissu une fois la course finie (l'adhérence
  des impacts ne sert que pendant la course), le rappel est plafonné (`haul`) pour qu'une main
  levée ne perce pas la cape, et les pieds laissent passer le tissu pendant le retour, ce qui
  libère les orteils pris dans un coin. Sur le GPU réel, 16 courses suivies d'une marche : rien
  à travers la cape en marchant. *Reste* : un tibia traverse parfois brièvement pendant la
  course ; aucun banc ne joue la course puis la marche.
  **Plis trois fois trop raides** (2026-12-24) : l'énergie de flexion était comptée une fois par
  direction d'arête, donc trois fois ; un carré enroulé sur un cylindre la mesure maintenant à
  7 % près au plus (`bench:physics`, « enroulement »). Cols, poignets et boutonnières gardent
  leur raideur, et les capes aussi (`sim.crisp`) : plus souples, elles sortaient d'une course
  chiffonnées, nouées en jersey. *Reste* : la cape en jersey se démêle mal après une course, même
  ainsi ; bosses aux genoux du pantalon qui marche ; « skirt jersey, no waistband (falls) » (jupe
  qui tombe exprès) sort de son budget au banc.
- [ ] **Pistes d'optimisation (littérature)** :
  - ~~reconstruire le hachage une fois par image au lieu de chaque passe, avec une marge~~ : fait
    (« Performance », point 5). *Reste* : ne refaire la détection que quand assez de sommets
    sortent de leur borne de déplacement (Offset Geometric Contact, Chen et al. SIGGRAPH 2025 :
    borne ≈ 0,45 × distance au plus proche, nouvelle détection quand > 1 % des sommets la
    dépassent) ; préfixe parallèle multi-groupes (le préfixe ne coûte plus que ~0,3 ms par image) ;
  - taille de case sur la moyenne des boîtes des triangles plutôt que la plus grande arête (PSCC,
    Tang et al. I3D 2018) ; culling par cônes de normales pour les zones sans auto-contact possible ;
  - une passe d'auto-collision par sous-pas, que les listes rendent abordable (~0,15 ms la passe
    pour la cape) : à mesurer en croisements ;
  - tissu pincé entre deux parties du corps : « collision flypapering » (Baraff, Witkin, Kass 2003).
- [x] **Sol** (2026-11) : un vêtement qui tombait traversait le socle (aucune collision : la
  simulation s'arrêtait simplement au bout de sa durée). Le socle est maintenant un cylindre posé
  sur le sol (`PLINTH`, `ClothParams.floorY`), traité avec les contacts dans les deux solveurs, en
  espace monde, avec le même frottement de Coulomb : un sommet entré dans le socle ressort par la
  face la plus proche (dessus ou côté — poussé vers le haut quelle que soit la profondeur, le tissu
  pendant au bord était renvoyé sur le socle et ne se posait jamais). Mesuré : carré de tissu lâché
  à cheval sur le bord (`npm run bench:physics`) et jupe sans ceinture sur le GPU : le point le
  plus bas reste à une demi-épaisseur du sol, puis repos.
  *Limite* : le champ de distance du corps ne descend que 25 cm sous le vêtement (2 m pour la
  cape) : un vêtement qui tombe plus bas ne rencontre plus les jambes ni les pieds, seulement le sol.
- [x] **Tissu tenu à la main** (2026-11, `lib/sim/grab.ts`, `lib/viewer/ClothGrab.ts`) : cliquer sur le
  vêtement et tirer, dans tous les onglets ; ailleurs le même geste fait tourner la caméra.
  - *La prise* : un ressort (300 N/m) entre la main et le centre de masse d'un disque de tissu de
    4 cm de rayon autour du point saisi (distance mesurée le long du tissu, à travers les coutures
    mais pas à travers l'air : l'autre épaisseur d'une manche n'est pas prise). Sa force est
    répartie sur le disque en accélération uniforme, estompée vers le bord : le disque ne garde ni
    forme ni orientation, il pend et se plie comme le tissu autour. Appliquée aux positions prédites,
    avant les balayages — ce qu'est une force extérieure pour XPBD —, ressort implicite (stable quel
    que soit le sous-pas), mêmes formules dans les deux solveurs (`solveGrab`, `grabWGSL` : une
    invocation) ; la main est interpolée sur les sous-pas ;
  - *Force plafonnée* : la main n'accélère jamais le point tenu de plus de 1 800 m/s² (0,3 à 0,6 N
    sur du jersey, soit le poids de 0,2 à 0,4 m² ; davantage sur un tissu lourd, 2,5 N au plus). Un
    vêtement qui ne peut pas suivre n'est pas étiré sans limite : la prise glisse ;
  - *Auto-collision* : pendant la prise et 1,5 s après, une passe à chaque sous-pas sur le GPU au
    lieu d'une sur deux (`selfIntervalHeld`) : la main accélère le tissu plus vite que des passes
    espacées ne le rattrapent (ourlet soulevé de 27 cm : 30 à 45 croisements laissés, puis 0) ;
  - *Viewer* : le point saisi est trouvé par lancer de rayon sur les positions connues côté
    interface (mode CPU : celles du worker ; mode GPU : relues toutes les 120 ms tant que le tissu
    bouge), sauf si le corps est devant ; la main se déplace dans le plan face à la caméra ; la
    simulation, arrêtée au repos, est réveillée et tourne en temps réel pendant la prise et 1,5 s
    après (le tissu retombe à vitesse réelle), puis retrouve le repos ;
  - *Mesures* (`npm run bench -- --grab`, t-shirt jersey aux réglages du GPU sur le solveur de
    référence) : ourlet soulevé de 27 cm, le point tenu suit sur 21 cm ; replié de 36 cm jusqu'à la
    poitrine, sur 24 cm ; tiré de 50 cm vers le bas, le vêtement retient (1,6 cm). Dans les trois
    cas 0 croisement pendant et après, allongement p99 9 % pendant la prise (6,6 % au repos), point
    tenu revenu à 1 cm de son départ. Sur le GPU réel (16 croisements au repos sur ce t-shirt) : ourlet
    soulevé de 29 cm, suivi au millimètre, 20 croisements après, retour à 1 mm ; tiré de 40 cm vers le
    bas ou de 30 cm de côté à la poitrine, le vêtement retient (4 à 6 cm de déplacement), 20
    croisements après, retour à 1 cm ; allongement p99 pendant la prise 9 % (6,5 % au repos).
  *Limites* : replier fortement le tissu sur lui-même contre le corps (ourlet remonté de 36 cm
  jusqu'à la poitrine) laisse, une fois sur deux sur le GPU, une centaine de croisements — la même
  faiblesse de l'auto-collision que dans les poses assises ; « Recoudre » repart de zéro. Le repli
  CPU a la même force mais suit moins bien (maillage grossier, 10 sous-pas). On ne tire que dans le
  plan de l'écran : tourner la caméra pour tirer dans une autre direction. Pas encore d'épingle
  (tenir un point pendant qu'on en tire un autre).
- [x] **Manches qui s'agitaient à la marche** (2026-11, `IMPACT_MARGIN` dans
  `lib/sim/posedBody.ts`) : sur le GPU, le bas des manches du t-shirt sautait de 1 à 3 cm d'une
  image à l'autre, côté extérieur du bras (secousses 3,7 à 4,7 mm/image² en médiane, 13 à 16 au
  pire, contre 1,1 pour le devant ; 0,7 sur le solveur de référence, où le cycle ne s'amorçait
  pas). Cause : la marge d'impact des membres — prévue pour qu'un avant-bras rapide pousse la
  cape devant lui — comptait sur la vitesse du tissu *par rapport* à la peau : une manche qui
  retombe vite sur un bras lent passait pour un choc, était rejetée à la marge (jusqu'à 2,5 cm
  en un sous-pas), retombait plus vite encore, etc. La marge arrête toujours le tissu qui
  arrive ; elle ne le rejette plus que si la peau elle-même va vite (`IMPACT_SPEED`), sinon elle
  l'empêche seulement d'approcher. Mesuré sur le GPU réel : manches 0,85 à 0,95 mm/image² (2,3 à
  3,1 au pire), comme le reste du t-shirt. Au banc : marche inchangée (cape en laine, peau 0/0 ;
  jersey 0/1), avant-bras jamais à travers la cape en course (0 %).
  *Prix* : cape en laine à la course, 51 points de peau visibles en fin d'essai (0 à 41 selon
  les versions précédentes) et 9 400 croisements (5 200) : l'essai le plus chaotique du banc, à
  reprendre. Essais écartés : ne compter l'impact que si la peau va vite (avant-bras à travers
  la cape 58 % du temps en course, doigts visibles à la marche) ; ne jamais rejeter (53 %).
- [x] **Repos détecté quand plus aucun point ne bouge** (2026-11, `REST` dans `lib/sim/model.ts`) :
  le point le plus rapide sous 4 mm/s (un pixel en plusieurs secondes à l'écran) sur deux
  fenêtres de 0,25 s de suite, entières après le dernier mouvement du corps ou de la main.
  Sur le GPU la vitesse était lue dans les vitesses du solveur : un tissu posé y tremble de
  quelques centièmes de millimètre par sous-pas — 70 mm/s en moyenne, 570 au plus, immobile —
  si bien que le repos n'était jamais détecté et que tout s'arrêtait au délai (durée du
  vêtement, ou 3 s après le lâcher : le point le plus rapide allait encore à 6,5 mm/s, bien plus
  sur une cape). On mesure maintenant le chemin fait par chaque sommet d'une mesure à la
  suivante (`motionWGSL` : positions de la mesure précédente gardées sur le GPU, 16 octets
  relus). Mesuré sur le GPU réel, t-shirt jersey : enfilage arrêté à 6,5–7,3 s sous 1 mm/s (5 s
  à 5–6 mm/s avant) ; ourlet soulevé de 25 cm puis lâché, repos à 5,5 s (3 s avant). Même règle
  pour le repli CPU (`RestDetector`, qui comparait déjà les positions : 30 images au lieu de 20).
  Garde-fou : un pli qui glisse sans fin (10 à 20 mm/s pendant plus de 10 s, vu une fois sur un
  ourlet replié sur la poitrine) ne passe jamais le seuil ; arrêt 8 s après le dernier mouvement,
  ou à une fois et demie la durée du vêtement pendant l'enfilage (`restDeadline`).
- [ ] Rigidité réelle des tissés : l'étirement résiduel décroît en h² (10 sous-pas : 7,5 %,
  20 : 2,7 %, 40 : 1 % en haut du devant, denim). Cause mesurée (`npm run bench:physics`) : une
  charge portée le long de N arêtes n'est corrigée que d'environ 1/N² par balayage de Gauss-Seidel
  (bande de denim de 60 cm suspendue : 1,49 % d'allongement au lieu de 0,05 % ; idem pour la tension
  d'un anneau posé sur les hanches). **Fait (2026-11)** : 4 balayages d'étirement et de coutures +
  1 de flexion par sous-pas au lieu de 2 + 2 (`sweepPlan`, CPU et GPU), à coût égal (GPU : 9,45 ms
  par image contre 9,8) : bande suspendue 0,75 %, t-shirt jersey 0,72 % d'étirement moyen au lieu de
  1,81 % sur le GPU (p99 7,2 % au lieu de 16,5 %), flexion à peine plus souple (porte-à-faux de
  12 cm : +1,5 %). L'ancien plan 2 + 2 est gardé jusqu'au démarrage de l'auto-collision : plus
  raide, le tissu ne se dégageait plus des croisements de la couture.
  *Reste* : l'étirement se concentre là où le vêtement porte sur le corps (épaules : 10–20 %
  localement), la raideur effective d'une arête étant bornée par m / h² par balayage.
  **Précisé (2026-12)** : la convergence des balayages n'en est pas la seule cause. Avec
  l'étirement et la flexion résolus par un système linéaire à la place des balayages (gradient
  conjugué, `npm run bench -- --pcg`, voir plus bas), l'allongement moyen est divisé par deux
  mais le 99ᵉ centile reste (t-shirt en denim au repos : 10,2 → 9,8 % ; réglages GPU : 7,3 →
  6,0 %), et il baisse avec le nombre de sous-pas autant pour un solveur que pour l'autre
  (10 / 20 / 40 sous-pas : XPBD 10,2 / 5,8 / 4,6 %, gradient conjugué 9,8 / 5,5 / 4,5 %). Ce qui
  porte le vêtement — le contact avec le corps, projeté après la résolution du tissu — fait donc
  une part du pire allongement (mécanisme probable, pas isolé par une mesure : le tissu qui pend
  descend pendant la résolution, puis seuls les sommets en contact sont repoussés). Davantage
  d'itérations en reprennent une partie (20 au lieu
  de 5 à 10 sous-pas : 5,7 %), pas tout. Le réduire pour de bon demande que le contact soit dans
  la résolution, pas après.
  Essais non retenus : réappliquer les multiplicateurs du sous-pas précédent (« warm start ») —
  instable au-delà de la moitié avec un seul passage, gain 2 au mieux ; correction multigrille par
  agrégats rigides (les arêtes entre deux plaques résolues ensemble, plaques déplacées en bloc) —
  bande suspendue à 0,12 %, jupe tenue sans ceinture en denim, mais stable sur un tissu fluide
  seulement à demi-gain (sinon le tissu « bout » : plus la flexion est faible, plus c'est instable),
  quelques croisements en marche, et tension seule ou déplacements lissés font pire. À reprendre avec
  un prolongement cohérent avec les multiplicateurs. Vertex Block Descent à la place de XPBD
  (prototype `tools/sim-bench/vbd.ts`, `npm run bench:physics -- --vbd`, mêmes énergies) : à nombre
  de passes GPU voisin, bande suspendue à 0,5–0,7 % (20 sous-pas × 5 balayages) contre 0,75 %, pour
  5 × plus d'arithmétique ; 12 % à grands pas de temps (1 × 100) ; flexion moins bien résolue, sol
  en pénalité traversé de 0,1 à 4 mm. Le départ « adaptatif » de l'article masque l'allongement
  mais la bande ne s'arrête plus. C'est aussi un Gauss-Seidel local : la limite en 1/N² reste.
  Neural Deformable Optimizer (Zhou et al. 2026, <https://zhoujingyu.com/nedo/> ; prototype
  `tools/sim-bench/nedo.ts`, `npm run bench:physics -- --nedo`, poids des auteurs) et son
  équivalent classique, Newton à gradient conjugué préconditionné (`pcg.ts`, `--pcg`), écartés
  le 2026-12-07. Tous deux minimisent le pas entier depuis la position où mène la vitesse : au
  repos l'allongement est exact quel que soit le budget (bande en denim 0,094 % contre 0,75 %),
  et au balancement le gradient conjugué tient 1 % sur la pire arête contre 15 % pour XPBD, à
  100 itérations par image. Mais le réseau de NeDO coûte 100 000 multiplications par sommet et
  par itération (sa démonstration WebGPU tient tout juste 4 000 sommets en temps réel sur un
  M3 Pro) et devient erratique en mouvement sur nos tissus, 40 × plus raides que ceux de son
  entraînement ; et le gradient conjugué mis à la place des balayages sur les vêtements
  (`pcgGarment.ts`) ne réduit pas le pire allongement, ajoute des croisements — il relâche d'un
  coup l'allongement qu'XPBD laisse à l'habillage — et coûte 3 à 4 × les balayages remplacés.
  Aller plus loin serait un autre solveur : contacts et frottement dans le système, habillage
  sans XPBD. Mesures : `tools/sim-bench/README.md`.
  **Précisé (2026-12-16)** : où est l'allongement, et trois hypothèses écartées par la mesure.
  T-shirt en denim au repos (repli CPU) : le centième d'arêtes le plus étiré (10 à 27 %) est
  aux épaules (hauteur médiane 0,76 m pour un vêtement qui monte à 0,82), à 71 % entre deux
  sommets posés sur la peau, à 36 % sur une couture (7 % des arêtes le sont). C'est là que le
  vêtement porte et que la tension est la plus forte, pas un défaut réparti.
  - *Contact projeté pendant les balayages* (après chacun des trois premiers, au lieu d'une
    fois à la fin) — le mécanisme supposé plus haut : p99 10,2 → 10,8 %, contacts 4 × plus
    chers. Écarté.
  - *Sommets en appui alourdis* dans les balayages d'étirement et de couture (ils cèdent moins
    sous la charge qu'ils portent) : à 0,3 × leur masse inverse, p99 10,2 → 8,6 % et pire arête
    27 → 16,5 %, mais l'allongement passe aux arêtes voisines ; à 0,1, retour à 9,7 % ; à 0,03,
    instable (375 %). Pas de réglage sûr.
  - *Frottement sur la peau qui verrouillerait l'allongement de l'habillage* : sans frottement
    du tout, p99 11,0 % (10,2 avec). Écarté.
  - *30 sous-pas au lieu de 20 sur le GPU* (une passe d'auto-collision tous les 3 : même
    cadence), que le gain des listes de candidats paie : sur le GPU, t-shirt au repos 7,4 ms
    par image (8,7 avant les listes), cape 9,1 (13,3) ; allongement du t-shirt en jersey 0,68 →
    0,48 % en moyenne, p99 6,3 → 4,6 % ; denim (réglages GPU au banc) 0,71 → 0,50 %, p99 7,3 →
    5,5 %. Mais la jupe en marche se croise 2 à 4 fois plus (34 à 51 croisements en moyenne
    contre 11 à 14, 117 à 159 au pire contre 21 à 39, sur trois lancements) et la cape n'y
    gagne rien (p99 7,8 %). Non retenu ; reste la seule piste à coût connu (l'erreur décroît
    bien avec le pas), à reprendre avec une passe d'auto-collision par sous-pas.

## 4. Autres vêtements

Catalogue : `lib/pattern/garments.ts` — des **styles** (nom, réglages, tracé, accessoires fournis)
en deux **coupes**, homme et femme : le même tracé parti d'autres réglages (plus près du corps,
cintré, encolure dégagée, manches plus courtes pour la femme ; jupe droite façon kilt pour
l'homme) et sa propre image. Une coupe se trace sur les mesures du mannequin quelle que soit sa
morphologie. 8 styles (2026-11) sur trois blocs qui disent aussi comment le vêtement est posé
avant couture (`kind`) : t-shirt, **manches longues** (jusqu'au poignet, resserrées), **débardeur**
(sans manches : emmanchures libres, bretelle et profondeur réglables), **robe t-shirt** (couture
de côté passant par la taille et la hanche, bas évasé) ; cape, **pèlerine** (cape courte sans
capuche) ; jupe, **jupe longue**. Nouveaux réglages du bloc t-shirt : cintrage à la taille,
encolure abaissée. Nouvelles mesures : épaule-poignet, HPS-taille, taille-sol.
Choix par une fenêtre plein écran de **petites cartes** (6 par rangée : le catalogue doit en
recevoir une cinquantaine) avec une bascule Homme / Femme (`components/GarmentPicker.tsx`, bouton
« Changer » de l'onglet Patron) ; la coupe portée est rappelée sur la carte de l'autre coupe.
Images du vêtement drapé sur le mannequin de sa coupe dans `public/garments/<style>-<coupe>.webp`,
recapturées par `tools/thumbnails/capture.mjs` (mis à jour pour les coupes, **non relancé** : les
16 images ont été prises depuis le volet de test, même cadrage) ;
vérifié au banc (`catalogue: …`, 13 scénarios) : tous cousus et portés sans sommet sous la peau.
*Limites* : la coupe ne change pas le mannequin (la bascule part de la coupe portée) ; pas encore
de pantalon (fait depuis) ni de chemise (faite depuis, § 8.2, étape 15) ; la jupe longue
s'arrête 26 cm au-dessus du sol (plus bas, l'ourlet est piétiné à la marche : 875 croisements,
60 à 95 % d'allongement à 10 cm) ; réglages et modifications (avec leur historique) gardés par vêtement. Types communs dans
`lib/pattern/types.ts` ; chaque patron décrit ses cotes, ses coutures à comparer dans l'éditeur et
ses besoins de simulation (`sim` : finesse du maillage, hauteur de chute, amortissement, durée). Mise
en place 3D par type dans `lib/garment/place.ts`.

- [x] **Cape à capuche** (`lib/pattern/cape.ts`) : cercle complet ouvert devant (dos en
  demi-cercle, coupable au pli ; deux devants en quart de cercle moins 5°), capuche deux pièces à
  couture milieu, pointe réglable, encolure de capuche coupée au cran d'épaule (devant / dos).
  Placement : le cercle est plat, posé à plat à la base du cou juste au-dessus des épaules (hauteur
  mesurée sur le corps), sans distorsion ; capuche en deux panneaux verticaux de part et d'autre de la
  tête. Le tissu tombe ensuite en pendule autour des épaules : amortissement 6 /s (sur-amorti), sinon
  le bas passe sous la cape, s'y coince et s'emmêle. Maillage 2,2× plus lâche (~11 000 sommets GPU).
  Bouts des doigts qui traversaient la cape : la collision ne teste que les sommets du tissu, et les
  triangles de la cape (2,2 cm) sont plus larges qu'un doigt ; corrigé en « gonflant » les mains de
  1,2 cm dans le champ de distance (moufle : distance réduite selon le poids de peau des poignets,
  `BodySdf` option `inflate`), commun GPU / CPU.
  Cape éjectée en marchant bras le long du corps : le tissu pincé entre la main et la cuisse se
  croisait ; l'analyse globale des croisements (untangle.ts) découpait alors la cape en milliers de
  fragments (1 région, puis 95, 2 000… 10 000 sur 12 600 sommets en 15 s) et imposait un côté à chacun :
  l'auto-collision poussait presque tout le tissu dans des sens contraires, ce qui créait d'autres
  croisements — emballement jusqu'à l'éjection. Au-delà de 24 régions ou de 5 % du vêtement, l'analyse
  libère désormais les sommets concernés au lieu de les forcer (comme pour un contour ouvert) : 0 à 7
  petites régions pendant toute la marche, cape stable sur 3 essais de 30 s. Essais sans effet, retirés :
  plafonner la vitesse ou le déplacement d'un contact (pire), chercher plusieurs antécédents au repos
  (main et cuisse vues ensemble ; pas d'effet mesurable).
  *Limite* : 50 pages A4 pour la longueur par défaut (le SVG sur traceur est plus adapté).
  **Panneaux éditables en 2D** (2026-11) : dos et devants étaient des arcs de cercle purs, seule la
  capuche avait des points. Ils sont tracés par des points nommés et des courbes de Bézier
  (`PointSet` « cape » : milieu bas et milieu d'encolure du dos, bas et encolure à l'épaule, bas et
  encolure au milieu devant, poignées des courbes du bas et de l'encolure ; quart de cercle par une
  cubique : 0,4 mm d'écart sur le bas). Les deux points de la ligne d'épaule appartiennent au dos et
  au devant à la fois : une modification déplace les deux, la couture d'épaule reste appariée ;
  l'encolure de la capuche se recale sur l'encolure modifiée. L'éditeur cadre désormais les trois
  pièces (la capuche est à un zoom près).
- [x] **Jupe trapèze** (`lib/pattern/skirt.ts`) : devant et dos (au pli), sans pinces (galbe pris
  dans la couture de côté, de la hanche à la taille), évasement réglable, bas d'équerre avec le côté.
  Placement rang par rang : chaque ligne horizontale du patron enroulée sur une ellipse autour de la
  section du corps à cette hauteur (jambes réunies sous l'entrejambe), de périmètre égal à sa largeur.
  **Jupe qui tombait** (corrigé 2026-11, mesuré avec `tools/sim-bench`) : deux causes.
  (1) Au premier sous-pas de la marche, le corps descendait de 11,7 mm et les genoux avançaient de
  48 mm d'un coup (vitesse équivalente : 58 m/s) : le fléchissement du genou et la hauteur du pied
  s'appliquaient en entier au lieu de suivre le fondu de la marche ; à chaque pas, le genou
  « claquait » aussi de quelques mm en se verrouillant en extension (pente infinie de l'angle du
  genou à jambe tendue). Corrigé dans `lib/avatar/motion.ts` (fondu, extension limitée à celle de la
  pose de repos) : plus aucun saut, le point de peau le plus rapide est le pied en oscillation (2 m/s).
  (2) Rien ne retenait la taille sinon l'étirement du tissu, que le solveur sous-estime pour un
  anneau (voir « Rigidité réelle des tissés ») : la taille s'ouvrait de 19 % et passait les hanches,
  même au repos en jersey : sans ceinture, il est normal qu'elle tombe. D'où le réglage
  **« Élasticité de la ceinture »** (onglet Patron, Coupe) : allongement maximal du tour de taille,
  de 0 % (ceinture rigide, par défaut) à 40 % (« sans ceinture » : bord franc, comme avant).
  `Pattern.bands` → contrainte `BandModel` (CPU et GPU) : la longueur du tour de taille ne dépasse
  pas celle du patron × (1 + élasticité) ; un anneau trop long est contracté uniformément autour de
  son barycentre (exact pour le périmètre, sans distorsion, quantité de mouvement et moment cinétique
  conservés ; déplacer les sommets le long du gradient de la longueur déchirait le contour).
  Mesures : en marche (9 s, repli CPU) descente de 2,5 cm (denim) et 4,2 cm (jersey), oscillation du
  bassin comprise ; sur le GPU, ceinture rigide à la taille, 10 % : 11 cm plus bas, sur les hanches ;
  sans ceinture : la jupe tombe. **Dessinée sur le patron et dans les exports** (2026-12-16,
  `belt.ts` `beltPieces`, `markings.ts` `CutMark`) : sur chaque pièce, une ligne le long des
  bords qu'elle borde et « CEINTURE · élastique +10 % » ; ces bords prennent une marge de
  couture ; et une pièce de plus à couper par ceinture (les deux bas de manche : une, ×2) —
  rigide : une ceinture pliée en deux, 3 cm finis, longueur des bords + 3 cm pour boutonner,
  à entoiler ; élastique : une coulisse de la longueur des bords et un élastique de 2,5 cm de
  la même longueur ; froncée : la coulisse et un élastique plus court d'autant (« … plus court
  que le bord : il fronce »). Largeur fixe (3 cm). Vérifié sur les exports de la jupe et du
  t-shirt froncé de 20 % au bas (SVG rendus, DXF lus par ezdxf).
  *À faire* : image du sélecteur à recapturer ; largeur réglable.
- [x] **Pantalon et short** (2026-12-14, `lib/pattern/trousers.ts`) : homme et femme, deux devants
  et deux dos, cousus entre les jambes (entrejambe, fourche), pinces et ceinture à la taille ;
  jambe redressée, poches plaquées dessinées en volume en 3D (`lib/pattern/pocket.ts`). Placés
  autour des hanches puis de chaque jambe (`place.ts` `placeLegs`) ; au banc : repos, marche,
  assis, short.
- [x] **Banane** (2026-12-11, `lib/pattern/bag.ts`) : sac porté à la taille, dans les objets
  « Autre » : devant, dos, soufflet, bande à glissière, sangle à boucle clip.
- [x] **Tote bag** (2026-12-16, `lib/pattern/tote.ts`) : sac cabas ouvert, dans les objets
  « Autre » à côté de la banane : devant et dos (au pli), soufflet d'une pièce qui fait le tour du
  fond (droit-fil en long), deux anses prises dans l'ourlet du haut ; réglages largeur, hauteur,
  profondeur, longueur, largeur et écart des anses ; étapes de montage dans les exports. En 3D,
  couché sur le dos comme la banane, les anses posées à plat en arceau au-delà du haut
  (`Piece.arch`, `place.ts` `placeAlone`) et le tout centré sur le socle ; les collisions entre
  pièces dès la chute (`Pattern.sim.selfDelay` 0 : avec le délai habituel de 0,4 s, le devant
  passait à travers le dos). Au banc (`object: tote denim`) : ~20 croisements là où les deux anses
  se posent l'une sur l'autre au sol, la même limite que la lingette.
- [x] **Vignettes des objets** (2026-12-16) : `public/garments/<objet>.webp`, l'objet cousu seul
  sur le socle, vu de trois quarts haut, même tissu (jersey bleu marine) et même format 3:4 que
  les vêtements ; capturées depuis le volet de test (rendu 960×1280 ramené à 480×640).
- [x] **Objets qui ne se portent pas** (2026-12, `lib/pattern/plush.ts`, `cushion.ts`) : deux faces de
  même forme cousues l'une à l'autre, posées seules sur le socle — rien ne vient du corps. Garnis :
  coussin (rectangle, quatre points déplaçables), coussin rond, cœur ; à plat : lingette lavable
  (carré aux coins ronds), pochette plate (haut ouvert).
  - **Une base, et ce que chaque produit y ajoute** (`Feature`, `lib/pattern/garments.ts`) : la
    base est le patron, le tissu, la découpe et l'export ; un produit déclare en plus `body` (il
    se porte : mannequin, onglet Morphologie, pose), `filling` (onglet Rembourrage), `clasp`,
    `belt` (outils de l'éditeur 2D). Un vêtement a `body`, `clasp`, `belt` ; un coussin `filling` ;
    une lingette rien ; une pochette `clasp`. L'interface n'affiche que ce qui est déclaré.
  - **Fenêtre des modèles** : troisième étagère « Autre » à côté de Homme et Femme, pour ce qui
    ne se porte pas — sans mannequin : un vêtement n'y est jamais, qui que ce soit qui le porte.
    La carte du modèle choisi est en tête de l'atelier, au-dessus des onglets.
  - **Rangement des patrons dessinés** (`Filing`, `lib/pattern/garments.ts`) : l'assistant dit,
    en faisant dessiner un vêtement, s'il est d'homme, de femme ou pour tous (`shelf` de l'outil
    `drawGarment`) ; un patron « pour tous » est sur les deux étagères, comme ceux d'avant le
    rangement. Gardé dans la bibliothèque du navigateur et dans la bibliothèque partagée (colonne
    `shelf` de `db/schema.sql`) ; une retouche ou une variante reste rangée comme son modèle.
    Tant que la colonne n'est pas en base, la lecture répond « pour tous » et l'ajout se fait
    sans rangement. Essayé sur une branche Neon jetable : avant et après migration, valeur
    invalide refusée. Appliqué à la base de production le 2026-12-11 (les quatre patrons
    existants : « tous »). *Pas essayé de bout en bout avec un vrai dessin de l'assistant.*
  - **Simulation sans corps** (`prepareAlone`, dit par le bloc du patron : `standsAlone`) : les
    deux faces à plat l'une au-dessus de l'autre à 3 cm du socle (`placeAlone`), triangles
    orientés vers l'extérieur (`orientAway`), un champ de collision vide (tout point y lit
    « loin » : les solveurs ne changent pas), le sol seul. Mannequin masqué quand l'objet arrive
    à l'écran, caméra au-dessus, à une distance qui suit sa taille.
  - **Rembourrage** (`STUFFING`, `lib/sim/model.ts`) : la garniture a un volume et pousse le
    tissu par une pression qui suit sa compression, mise en une seconde après la couture. Et
    elle **pèse** : sa pression est la plus forte au sol et diminue de son poids par mètre de
    hauteur — le dessus repose dessus au lieu d'être tendu comme un ballon. Force extérieure,
    ajoutée aux vitesses. Sur le GPU : volume enfermé sommé par triangle (atomiques entiers, une
    case par sous-pas), pression rassemblée par sommet. Raideur limitée par ce que l'intégration
    tient (`stuffingLimit`) : un coussin de 25 cm en tissu de 40 g/m² était projeté 17 cm en l'air.
  - **Garnitures** (`lib/textiles/fillings.ts`, onglet Rembourrage) : ouate polyester, plumes et
    duvet, flocons de mousse, balles d'épeautre — masse volumique, raideur, part du poids qui
    porte sur les côtés (ordres de grandeur, non mesurés). L'onglet donne la quantité (40 à
    120 % de ce que les faces contiennent sans s'étirer, 0,2 × aire^1,5) en litres et en grammes.
  - **Mesuré** (jersey) : coussin 45 × 45 cm à 85 % sans poids, 43,5 × 43,5 × 13,4 cm et 15,4 L
    sur le CPU, 43,6 × 43,3 × 13,3 cm sur le GPU, au repos en 3,5 s ; le même en ouate 12,7 cm
    d'épaisseur, en plumes 10,7 cm, en balles d'épeautre 9,1 cm (CPU). Cœur de 40 cm à 80 %
    sur le GPU : 9,3 cm en ouate, 6,9 cm et 1,7 cm plus large en balles d'épeautre.
    `npm run bench:check` : 33 scénarios sur 33 dans leur budget.
  - **Adhérence au socle** (`FLOOR_GRIP`, 0,6 au moins) : rien d'autre ne tient un objet, et un
    coussin trop garni en satin (frottement 0,15) tournait sur lui-même, 6° par seconde, sans
    jamais s'arrêter — les balayages du solveur ne sont pas exempts de couple là où le tissu est
    tendu. Cela arrête la rotation, pas sa cause.
  **Ouverture de retournement** (2026-12-16, `lib/pattern/opening.ts`) : tracée sur les deux
  faces d'un objet cousu tout autour (ni glissière, ni bord libre) — sur le tronçon le plus droit
  du contour, le plus bas à égalité (le bas d'un coussin), 10 cm (4 po), un sixième du tour au
  plus (lingette) : crans aux deux bouts, ligne et « OUVERTURE 10 cm · NE PAS COUDRE » sur la
  découpe et les exports, pointillé dans l'éditeur 2D ; l'ordre de montage dit de la laisser
  entre ses crans. Pas simulée (l'objet 3D est cousu fermé).
  **Au banc** (`npm run bench`, scénarios « object: ») : coussin jersey ouate (41,1 × 41,0 ×
  12,1 cm, repos à 3,8 s), coussin denim balles d'épeautre à 120 % (42,2 × 41,8 × 14,1, p99
  22 %), coussin rond satin plumes (37,4 × 8,0), cœur jersey mousse (36,9 × 34,3 × 9,5),
  lingette lin. Mesures du corps sautées, taille finale au budget (`height`, `width`).
  *Constaté* : la lingette ne se pose jamais (115 croisements du début à la fin, 16 mm/s,
  auto-collision 40 ms par image sur le CPU) : ses deux faces, à 3 cm l'une de l'autre et
  cousues, se traversent en se refermant.
  *Limites* : une lingette a deux faces
  du même tissu ; un objet ne se copie pas en dessin et l'assistant ne sait pas en dessiner
  d'autres (les pièces d'un dessin se posent sur le corps) ni choisir la garniture ; pas d'image
  dans le sélecteur (un pictogramme) ; l'encoche du cœur
  et les coins d'un tissé raide trop garni montrent 25 à 30 % d'étirement, le résidu connu du
  solveur. *Ensuite* : le sac banane (porté, garni : il lui faut une pièce cousue sur une ligne
  à l'intérieur d'une autre, que le patron ne sait pas dire).

## 5. Socle technique

- [ ] Tests automatisés des parties de calcul (mesures, tracé du patron, maillage, solveur CPU).
  **Pas prévu pour l'instant** (2026-12-15) : ni tests automatisés ni intégration continue ; les
  bancs (`npm run bench:check`, `npm run embroidery:bench:check`) se lancent à la main quand un
  changement touche ce qu'ils mesurent.
  Premier pas : `tools/sim-bench` (`npm run bench`, `npm run bench:physics`, sonde GPU) mesure le
  solveur — étirement, croisements, pénétration, glissement, temps — sur les vêtements de
  l'application et contre des valeurs analytiques ; voir son README. Seuils sur les vêtements
  (2026-12-07) : `npm run bench:check` échoue quand une mesure sort de son budget (§ 3,
  Performance). Pas encore de seuils sur les essais physiques (`bench:physics`), de tests des
  mesures, du tracé et du maillage, ni d'intégration continue.
- [x] Mise en ligne : Vercel (projet `couture`), https://couture.anzieu.com ; un push sur `main`
  part en production. Base Neon, connexion SSO (auth.anzieu.com).
- [x] Sauvegarde / partage d'un modèle par lien : voir § 6, Projets.

## 6. Compte, projets et langues

- [x] **Compte** (2026-12-14) : connexion SSO via auth.anzieu.com ; l'atelier, les garde-fous de
  l'IA (§ 2, Patron décrit en texte) et les bibliothèques vont avec le compte.
- [x] **Bibliothèques personnelles** (2026-12-14) : mes tissus, morphologies, patrons et
  broderies, enregistrés sous un nom, en listes détaillées. La bibliothèque commune a été
  retirée : chacun n'a que la sienne.
- [x] **Projets** (2026-12-14/15) : un projet réunit patron, tissu, broderie et corps ; « Mes
  projets », île à quatre boutons, carte « Commencer » sans projet. Enregistrer demande un
  compte ; le travail d'un visiteur est repris après la connexion.
- [x] **Lien de projet** (2026-12-15) : un seul lien par projet ; une fois partagé, les autres le
  lisent sans le modifier et peuvent l'importer dans leurs projets (une copie).
- [x] **Routes** : page d'accueil « la table de coupe » sur `/`, atelier sur `/workshop` (était
  `/atelier`, sans redirection).
- [x] **Langues** (2026-12-14/15, `lib/i18n/`) : français, anglais, espagnol, allemand, avec un
  sélecteur ; les patrons sont tracés et gardés en français, montrés et exportés dans la langue
  de la page (`lib/i18n/terms.ts`).

## 7. Broderie

- [x] **Onglet Broderie** (2026-12-11/15, `lib/embroidery/`) : une image ou un texte numérisé en
  points pour une machine familiale — Brother SE700 par défaut (`machines.ts`), fichier PES
  (`pes.ts`) et autres formats (`formats.ts`) ; fils de la marque (`threads.ts`). Le motif est
  cousu sur le vêtement 3D (décalque) et recadré dans le cadre de la machine.
- [x] **Points** : remplissages, colonnes satin perpendiculaires au trait qui tournent avec les
  courbes, en vrai zigzag et en relief, densité jusqu'à 0,25 mm, compensation de traction ;
  lettrage en satin trait par trait (empattements compris, même collé à un soulignement) ;
  aperçu fil par fil sur la couleur du tissu.
- [x] **Moins de sauts** (2026-12-15) : la SE700 ne coupe le fil qu'en fin de couleur, donc
  l'ordre des formes et leurs entrées / sorties minimisent les sauts, et les croisements restants
  sont recouverts. Banc de régression `npm run embroidery:bench` (`--check`), à relancer après
  chaque changement de la numérisation ; `npm run embroidery:sample` écrit des fichiers et les
  vérifie (`tools/embroidery/check.py`).

## 8. Fonctions inspirées de CLO 3D

Écrite le 2026-12-15 (reprise de `ROADMAP-CLO3D.md`). On y reprend des **fonctions**
de CLO 3D (le logiciel de vêtement 3D de référence de l'industrie), jamais son nom, son interface
ni son apparence. Le public de Couture n'est pas celui de CLO : CLO sert des marques (gradation,
coloris, fiches techniques pour l'usine, rendu marketing) ; Couture sert **un couturier amateur
qui coud une pièce à ses mesures, dans un navigateur**. Chaque fonction est donc jugée sur ce qui
change pour lui, pas sur sa place dans CLO.

**Ce que les sections 1 à 7 couvrent n'est pas repris ici** :
finitions des bords (ourlet replié, biais, parementure, bord-côte), variantes du t-shirt (col V,
oversize), performance de l'auto-collision, rigidité des tissés, saisie d'une mesure en cm,
export DXF ASTM complet, ceinture dessinée sur le patron, petits restes de l'assistant et des
objets.

Sources : page Nouveautés de CLO 2026.2 (clo3d.com/fr/product/features, 2026-12-08), présentation
de CLO 2026.0 (binarycloth.com), notes de Marvelous Designer 2026.0 (digitalproduction.com,
2026-04-15), manuel CLO (support.clo3d.com : 3D Pen, Flatten, Free Sewing, Auto Sewing, rubrique
Sewing), page d'accueil clo3d.com/fr, `research.md` du dépôt.

Légende — **Valeur** pour un amateur : ★★★ change ce qu'il peut coudre, ★★ confort réel, ★ pour
plus tard. **Effort** : S (jours), M (1 à 2 semaines), L (plusieurs semaines, risque technique).

---

### 8.1 Comparaison par thème

#### 8.1.1 Patronage 2D

| Fonction CLO | Dans Couture | Écart |
|---|---|---|
| Blocs de base paramétriques, « Pattern Drafter » depuis des mesures | Oui : 18 modèles sur 6 blocs (t-shirt, chemise et veste, cape, jupe, pantalon, objets), tracés sur les mesures du mannequin | Pas de robe à découpes, de col à revers ni de manche en deux parties |
| Édition de points et courbes de Bézier | Oui (`PatternEditor`, modifications paramétriques qui survivent à la morphologie) | — |
| Dessin libre de pièces, lignes ouvertes | Oui (`free.ts`) pour les pièces fermées | Pas de **lignes internes** libres |
| **Pinces** (angle, forme, sens de repli) | Outil « Pince » de l'éditeur (bord, ouverture, longueur, pointe, sens) | Pas de pince intérieure ni de pivot de pince |
| **Lignes internes** : plis, pli creux, fronces, ligne de repassage, surpiqûre | Outils « Pli » (couché, creux, piqué) et « Fronces » ; lignes sur les exports | Pas de ligne de repassage ni de surpiqûre libres |
| Marges, crans, droit-fil | Oui (`markings.ts`), coins d'ourlet en miroir | Crans de position sur lignes internes (lignes internes : étape 4) |
| **Gradation** multi-tailles, POM, tableau de mesures | Non : une taille, celle du mannequin | Volontaire (sur mesure) ; utile seulement pour publier un patron |
| Mètre / mesure de longueurs de couture, comparaison de coutures | Longueurs de coutures comparées dans l'éditeur | **Fait** : mètre ruban sur le vêtement 3D et aisance (§ 8.2, étape 1) |
| Import DXF / PLT, export DXF AAMA | Import et export DXF AAMA, PDF tuilé, SVG | PLT (peu utile aux amateurs) ; ASTM : § 1, Export du patron |
| Stylo 3D, croquis sur l'avatar, aplatissement en patron | L'assistant reproduit un croquis 2D envoyé | Pas de dessin sur le mannequin 3D : non retenu (§ 8.2) |

#### 8.1.2 Construction 3D, fournitures

| Fonction CLO | Dans Couture | Écart |
|---|---|---|
| Points de placement (arrangement) autour de l'avatar | Placement automatique par type de bloc (`place.ts`) | Pas de placement manuel d'une pièce |
| Coutures : par segment, libre, 1:N, M:N, en 2D et en 3D, couture automatique | Bord entier ↔ bord entier, dans l'éditeur 2D, couture progressive | Pas de couture partielle ni 1:N, rien en 3D : voir § 8.4 |
| **Boutons, boutonnières, fermeture à glissière, pression** (onglet Fermetures) | Fermoir abstrait (`clasp.ts`), ceinture élastique | Pas de boutons ni de zip visibles et simulés, pas de braguette |
| Cordons, nœuds, laçage (2026.0/2026.2) | Non | Coulisse d'un short, d'un sac : utile ; laçage de corset : ★ |
| Collage d'une pièce (poche, étiquette) qui suit le mouvement | Poches plaquées en volume (`PocketShell`) | Étiquettes, appliqués |
| Rembourrage (padding) aux paramètres réels | Oui, garnitures avec masse volumique et poids | — |
| Embossage, effilochage, déchirures | Non | ★ |
| Plusieurs vêtements en couches | Un seul modèle à la fois | **Superposer** t-shirt + jupe/pantalon + cape |
| Thermocollant / entoilage, renforts | En partie : col, pied de col, poignets et bord devant boutonné, d'office | Pas au choix, pièce par pièce (étape 14) |

#### 8.1.3 Simulation et ajustement

| Fonction CLO | Dans Couture | Écart |
|---|---|---|
| Simulation GPU du tissu, auto-collision | XPBD WebGPU + repli CPU, auto-collision | — (rigidité des tissés : § 3) |
| Carte de contrainte / étirement / pression | Tension et étirement | Pas de vue par **chaîne / trame / biais**, ni de **pression sur le corps** (vêtement trop serré à un endroit) |
| Carte d'étirement « portable » selon le tissu (2026.0) | Non | Seuil d'alerte par tissu : « ce jersey tient, ce lin non » |
| Pose, marche, animation | Marche, course, assis, accroupi | Bras levés, mouvement personnalisé : ★ |
| Coupe en section (cross-section) | Dans le mètre ruban : corps et tissu à la hauteur mesurée | L'ordre des couches |

#### 8.1.4 Tissus et matières

| Fonction CLO | Dans Couture | Écart |
|---|---|---|
| Bibliothèque de tissus avec propriétés physiques | 10 tissus + tissu sur mesure + « mes tissus » | — |
| Mesure des propriétés d'un vrai tissu (kit, émulateur) | Fiche remplie à la main | **Assistant de mesure maison** (tests simples : tombé sur le bord d'une table, étirement à la main) |
| Texture depuis une photo, raccord du motif | Textures procédurales | **Photo de son tissu** → motif répété, échelle réelle |
| Recto / verso, impression sur l'épaisseur | Non | Envers visible au revers d'un ourlet, d'une cape |
| Placement précis d'un graphisme | Broderie : placement, recadrage | Imprimé / transfert placé sur une pièce |
| Coloris (colorways) | Non | Comparer 2 ou 3 tissus du même modèle côte à côte |

#### 8.1.5 Rendu, présentation

| Fonction CLO | Dans Couture | Écart |
|---|---|---|
| Rendu réaliste, image, vidéo tournante | Rendu temps réel | **Capture image / GIF tournant** à partager |
| Rendu « schéma » (dessin technique), toon | Non | **Dessin à plat** devant / dos généré : utile sur la fiche du patron |
| Export 3D (OBJ, glTF, FBX) | Non | glTF (pour montrer, imprimer, AR) : ★ |

#### 8.1.6 Production et partage

| Fonction CLO | Dans Couture | Écart |
|---|---|---|
| Placement / nesting, estimation du métrage | Oui (`marker.ts`, tissu plié ou à plat) | Raccord de motif, tissu à sens (velours) |
| Fiche technique, fiche de présentation | Ordre de montage numéroté dans les exports, pas à pas en 3D, fiche de fournitures (`supplies.ts`) | Entoilage au choix (étape 14) |
| Plateforme collaborative, commentaires | Projets, lien de lecture, import | Commentaires sur un projet partagé : ★ |
| Génération par IA (AI Studio) | Assistant : patron décrit en texte, croquis → patron | Image d'ambiance du vêtement porté : ★ |

---

### 8.2 Étapes priorisées

Ordre : valeur pour l'amateur d'abord, à effort égal le moins cher. Chaque étape est livrable seule.
Le chantier « coudre directement » est détaillé au § 8.4 ; ses étapes sont reprises ici à leur
rang.

#### Vague 1 — voir si ça va, coudre plus facilement

1. **Mètre ruban et aisance** — ★★★ / S.
   Cliquer deux points sur le vêtement 3D ou faire un tour (poitrine, taille…) : longueur du
   vêtement, du corps dessous, et **aisance** en cm. Plus une coupe en section à une hauteur
   donnée (corps et tissu). C'est la question n° 1 de l'amateur : « est-ce que ça m'ira ? »
   **Premier pas fait (2026-12-15, `lib/garment/ease.ts`)** : l'aisance à la poitrine, à la
   taille et aux hanches, sous la légende de la carte Serrage une fois le vêtement au repos,
   debout. Tours pris ruban tendu (enveloppe convexe de la coupe) aux hauteurs où Couture mesure
   le corps ; côté vêtement, la coupe des pièces qui font le tour du tronc (ni manches ni
   capuche), toutes ensemble. Mesuré (jersey, mannequin par défaut, solveur CPU) : t‑shirt homme
   +7 / +28 / +11 cm, oversize homme +21 / +42 / +26, t‑shirt femme +5 / +14 / +7, jupe femme
   +3 aux hanches. Une hauteur que le vêtement n'entoure pas est omise.
   **Fait (2026-12-21, `lib/garment/tape.ts`, `lib/viewer/TapeMeasure.ts`, bouton « Mesurer » de la
   vue 3D)** : l'outil mètre ruban, comme celui de CLO 3D. *Tour* : cliquer le vêtement, glisser
   dessus ou régler la hauteur donne le tour du vêtement, celui du corps dessous et l'aisance,
   avec la coupe des deux vue de dessus ; raccourcis poitrine, taille, hanches (mêmes chiffres que
   la carte Serrage). Sur une manche, la coupe est prise en travers du bras ; sur un pantalon, une
   jambe ; sous une jupe, les deux ; au-dessus des aisselles, les épaules avec les bras ; sur un
   chien, en travers du dos. *Deux points* : longueur le long du tissu, coutures comprises (le
   plus court des chemins coupés par un plan passant par les deux points), et en ligne droite ;
   les points suivent le tissu et se déplacent. Les tours se prennent mannequin debout, immobile.
2. **Carte d'ajustement lisible** — ★★★ / S→M.
   Ajouter à Tension / Étirement une vue **Serrage** (pression du tissu sur le corps) et un
   seuil par tissu : vert « à l'aise », orange « près du corps », rouge « trop serré pour ce
   tissu » (le jersey tolère 20 %, le lin 2 %). Réutilise le calcul existant.
   **Fait (2026-12-15, `lib/viewer/fitMap.ts` mode `snug`, affichage « Serrage » de la vue 3D)** :
   l'allongement chaîne / trame divisé par ce que ce tissu donne sous une charge légère
   (`Textile.stretch`) — c'est la tension divisée par la charge qui définit le module
   (`REFERENCE_LOAD`), donc le même calcul sur le CPU et le GPU. Légende : sous 50 % à l'aise,
   jusqu'à 100 % près du corps, au-delà trop serré pour ce tissu (échelle jusqu'à 125 %).
   L'assistant peut l'afficher (`setView`, `display: "snug"`). *Limite* : pas une pression sur
   le corps ; pour les tissés raides, le résidu d'étirement du solveur (0,5 à 1 %) est une grande
   part de ce qu'ils donnent (même réserve que la carte de tension).
3. **Coudre directement, premier lot** (§ 8.4, C1 à C4) — ★★★ / S→M.
   Coudre en cliquant sur le vêtement 3D, fils de couture visibles, couture vrillée détectée et
   redressée seule, longueurs et embu en couleur.
4. ~~**Lignes internes dans l'éditeur 2D : pinces, plis, fronces**~~ — fait (2026-12, § 2 « Pinces, plis et fronces »).
   Outil « pince » (deux jambes, pointe, sens de repli ; fermée à la couture pour la 3D, tracée
   ouverte sur le patron coupé avec ses crans), « pli » (couché, creux, piqué sur une longueur),
   « fronces » (longueur de départ → longueur d'arrivée). Une pince se simule comme une couture
   interne. Rend possibles robe cintrée, jupe froncée, pantalon à plis. *Banc physique après.*
5. **Coudre directement, second lot** (§ 8.4, C5 et C6) — ★★★ / M.
   Coutures partielles et 1:N par glisser, coutures proposées automatiquement.

#### Vague 2 — dessiner son vêtement sur le corps

9. **Boutons, boutonnières et fermeture à glissière** — ★★★ / M→L.
   Placement le long d'un bord (nombre, espacement, croisure), boutonnières dessinées sur le
   patron et dans l'export, bouton = petit objet rigide cousu ; zip = couture qu'on ouvre ou
   ferme par un curseur. Débloque chemise, veste, braguette. Dessin et export d'abord.
   **Fait (2026-12-16)** : voir « Fermetures » au § 1.
10. **Aimant : approcher deux pièces pour les coudre** (§ 8.4, C7) — ★★ / M→L.

#### Vague 3 — préparer et réussir la couture

11. **Fiche de fournitures et pas à pas** — ★★ / S. Métrage (depuis le plan de coupe), fil,
    boutons, zip, entoilage, élastique ; ordre de montage rejoué en 3D (§ 8.4, C8).
    **Fait (2026-12-21)** : `lib/pattern/supplies.ts`, montrée avec le récapitulatif dans la fiche à
    droite du mannequin (`WorkshopSheet.tsx` ; sur un écran étroit, dans le panneau, à l'étape
    Découpe) et imprimée au-dessus
    de l'ordre de montage (PDF, SVG). Tissu, bord-côte, biais, élastique, boutons, pressions, zip,
    sangle et boucles, garniture, couleurs à broder. Fil estimé : 2,5 m par mètre de piqûre, 7 m par
    mètre de zigzag (valeurs Coats), 25 % en plus ; un zigzag par bord, ou un seul par couture pour
    une maille, qui ne s'effiloche pas. Entoilage : la ceinture rigide seulement, le reste
    attend l'étape 14. Au passage, les poches plaquées ne reçoivent plus de parementures à la coupe
    et ont leur étape dans l'ordre de montage.
12. **Photo de son tissu** — ★★ / M. Prise de vue ou import, redressement, recherche du raccord,
    échelle par une règle posée dessus ; motif aussi dans le plan de coupe (raccords, tissu à sens).
13. **Superposition de vêtements** — ★★ / L. Deux modèles portés ensemble (haut rentré ou non,
    cape sur t-shirt) ; collision tissu-tissu entre deux maillages.
14. **Entoilage** — ★★ / S. Propriété d'une pièce ou d'une zone (col, ceinture, parementure).
    **En partie (2026-12-21)**, avec l'étape 15 : les pièces coupées en double (col, pied de col,
    poignets : `isDoubled`, `lib/pattern/types.ts`) et la bande boutonnée d'un devant sont plus lourdes
    et plus raides en 3D (`DOUBLED`, `lib/sim/model.ts`), et comptées dans les fournitures. *Reste* :
    le choisir pièce par pièce dans l'éditeur.
15. **Nouveaux blocs : chemise (col, pied de col, poignet, boutonnage) et veste simple** — ★★ / L.
    Dépend de 4 et 9.
    **Fait (2026-12-21)** : `lib/pattern/shirt.ts`, coupes homme et femme, graduées pour un enfant.
    - Chemise : devants croisés, empiècement, col sur pied de col, manche fendue froncée dans un
      poignet à un bouton, bas arrondi, poche de poitrine, 6 boutons au devant et un au pied de col.
      Veste de travail, non doublée : bas droit, col rabattu, 5 boutons, trois poches plaquées.
      L'homme boutonne gauche sur droite, la femme droite sur gauche. Parementure du devant et biais
      de la fente posés d'office ; ordre de montage, fournitures et traductions suivent.
    - 3D : col placé debout autour du cou puis rabattu, poignets enroulés, devants tenus par les
      boutons dès la couture. **Ordre des couches** (`lib/sim/layers.ts`), comme dans CLO : là où le
      vêtement se recouvre lui-même, le côté du dessus est connu (celui de la boutonnière ; le col
      par-dessus tout) et donné à l'auto-collision, au processeur comme au GPU.
    - Banc : trois scénarios (chemise au repos, chemise femme à la marche, veste à la marche).
    *Limites* : pas de patte de manche capucin (un biais), pas de veste doublée ni de col à revers ;
    l'emmanchure garde des plis qui se croisent sous le bras, sans que cela se voie.

#### Vague 4 — montrer et partager

17. **Image et GIF tournant**, **dessin à plat** devant / dos généré depuis le patron — ★★ / S.
18. **Coloris** : 2 à 4 tissus côte à côte sur le même modèle — ★ / S.
19. **Cordons et coulisses** (short, sac, capuche) — ★ / M.
20. **Assistant de mesure d'un tissu** par tests faits à la maison — ★ / M.
21. **Gradation** pour publier un patron en plusieurs tailles — ★ / L.
22. **Export glTF** — ★ / S.

#### Non retenu

Dessin sur le corps (découpe tracée sur le vêtement porté, stylo et crayon 3D sur le mannequin,
aplatissement des zones en pièces, pinces proposées) : fait puis retiré le 2026-12-16, à la
demande d'alexis.

Rendu V-Ray, fourrure, toon, MetaHuman, éditeur d'animation, automobile, chaussures, embossage,
effilochage, NURBS : servent la production industrielle ou le rendu marketing, pas la couture
d'une pièce chez soi.

---

### 8.4 Coudre plus directement, de façon plus ludique

#### 8.4.1 Ce que fait CLO

- **Couture par segment** (bord entier ↔ bord entier), **couture libre** (on clique-glisse le
  long d'un contour pour choisir un morceau de bord ; un point bleu montre où tombe la même
  longueur de l'autre côté et le curseur s'y aimante ; clic droit pour saisir une longueur
  exacte), **1:N** (un bord cousu à plusieurs), **M:N**. Chacune existe **en 2D et en 3D** : on
  coud en cliquant sur les pièces autour de l'avatar.
- **Lignes de couture** visibles dans les deux vues, crans de sens qui doivent rester
  parallèles (sinon la couture vrille), commande « inverser », « vérifier la longueur ».
- **Couture automatique** : à partir des points de placement (corps, bras, cou), CLO coud ce qui
  reste à coudre pour les hauts et robes : corps, manches, cols, poignets, pinces, plis. Elle
  dépend du bon placement et ne couvre pas tout (bas, pièces doubles).
- **Points d'attache** (tack) sur le vêtement ou l'avatar, **attache d'un bord** à une fourniture
  ou au corps.

#### 8.4.2 Ce que Couture a déjà

- Outil « Couture » de l'éditeur 2D : cliquer un bord, puis le bord auquel il se coud ; le sens
  est déduit (`addSeam`), un bouton l'inverse, un autre découd ; liste des coutures avec la
  longueur des deux bords et leur écart. Seulement pour un patron dessiné, et bord entier ↔ bord
  entier (`FreeSeam`).
- Couleur par couture, la même en 2D et sur le vêtement 3D ; le bord visé en 3D est repéré
  (`PatternOverlay`), et la couture survolée dans la liste s'allume sur le vêtement.
- Couture **progressive** dans la simulation : on voit le vêtement se fermer.
- `insertPoint` ajoute un point sur un bord : une couture partielle peut se faire **sans changer
  le modèle de données**, en coupant les bords aux bonnes longueurs avant de les coudre entiers.
- Ordre de montage (`assembly.ts`) : les coutures sont déjà rangées dans l'ordre où on les coud.

#### 8.4.3 Étapes

**C1. Coudre en 3D** — ★★★ / S. **Fait (2026-12-16).**
L'outil « Couture » marche aussi sur le vêtement : survol d'un bord = il s'allume ; clic = un
**fil** élastique part du milieu du bord et suit la souris ; second clic sur un autre bord = cousu,
et la couture progressive le referme sous les yeux. Échap ou clic dans le vide annule.
Réutilise `pickEdge` et `addSeam`.

**C2. Fils de couture visibles** — ★★ / S. **Fait (2026-12-16)** : faufils de toutes les coutures
pendant que le vêtement se coud, puis de la couture survolée et de celle que l'outil prépare.
Avant et pendant la couture, des fils pointillés relient les points appariés des deux bords
(un tous les 3 à 5 cm), comme un faufil. Survoler une couture dans la liste fait apparaître ses
fils. Ils rendent visible ce qui sera cousu à quoi.

**C3. Couture vrillée détectée et redressée** — ★★★ / S. **Fait (2026-12-16)** : une couture faite
à l'outil (2D ou 3D) prend le sens lu sur le vêtement ; une couture existante qui vrille est
repérée là où les pièces sont posées (sens des deux bords, vus de part et d'autre de l'écart qui
les sépare : la somme des distances ne tranche pas quand devant et dos sont posés à quelques
centimètres), fils en rouge et bouton « vrille » qui l'inverse dans la liste.
Une couture dans le mauvais sens se voit : ses fils se croisent. On compare, en 3D, la somme des
écarts entre points appariés dans un sens et dans l'autre ; si l'autre sens est nettement plus
court, la couture est inversée d'elle-même (ou proposée, fils en rouge). Le bouton « inverser »
devient l'exception.

**C4. Longueurs et embu en couleur** — ★★ / S. **Fait (2026-12-16)** : l'étiquette suit le pointeur en 2D
comme en 3D ; dans la liste, l'écart d'une couture d'un patron dessiné prend la même couleur,
et un bouton « ajuster » fait reculer le dernier point du bord le plus long (`trimEdge`) ;
laissé tel quel, l'écart est réparti en embu par la simulation.
Pendant qu'on choisit le second bord, l'écart de longueur s'affiche près du curseur : vert sous
3 mm, orange dans la plage d'un embu normal (tête de manche 1 à 3 cm plus longue que
l'emmanchure), rouge au-delà. Sur une couture rouge, deux propositions : « répartir en embu »
ou « ajuster le bord le plus long » (son dernier point recule de l'écart).

**C5. Couture partielle et 1:N par glisser** — ★★★ / M. **1:N fait (2026-12-16)** : avec l'outil
« Couture », Maj-clic ajoute des bords en face du premier (en 2D comme sur le vêtement), puis un
clic sans Maj ou Entrée coud : le premier bord est coupé en parts proportionnelles (`splitEdge`),
dans l'ordre où les bords se suivent le long de lui sur le vêtement, chacune dans le bon sens.
**Couture partielle faite (2026-12-16)** : glisser le long d'un bord (2D ou 3D) en choisit un
morceau, aimanté aux extrémités du bord, au demi-centimètre et à la longueur du premier bord
(1,5 cm près) ; longueur affichée près du curseur ; le morceau n'est découpé (`splitEdge`) qu'au
moment de coudre, pour que le vêtement ne se recouse pas entre les deux choix.
Appuyer sur un bord et glisser le long de lui choisit un morceau (aimanté aux points, aux crans,
au centimètre ; longueur affichée en direct). Côté second bord, un repère montre où tombe la même
longueur, et le curseur s'y aimante. Maj-clic enchaîne plusieurs bords en face d'un seul (une
ceinture cousue au devant et au dos) : le bord unique est coupé aux bonnes proportions. Tout se
fait par `insertPoint` puis des coutures bord à bord.

**C6. Coutures proposées** — ★★ / M. **Fait (2026-12-16)** : les bords libres sont appariés là où
les pièces sont posées (longueurs à 15 % près, distance moyenne entre points appariés ≤ 20 % de
la longueur : côtés 0, dessous de manche 0,15, emmanchures devant/dos 0,3) et les épaules par
leur dessin (devant/dos, même côté, à 10 cm de la ligne d'épaule) ; jamais un bord qui traverse
le milieu de sa pièce (bas, encolure, taille, tête de manche). Fils gris, liste « Coutures
proposées » avec « Tout coudre » ou une à une. Testé : un t-shirt importé sans coutures reçoit
ses 6 coutures (côtés, épaules, dessous de manche), aucune vrillée.
Pour un patron dessiné : chaque bord libre cherche un partenaire selon la longueur, la
proximité de ses extrémités une fois posé autour du corps, et des règles simples (côté devant ↔
côté dos, épaule ↔ épaule, dessous de manche ↔ lui-même). Les propositions s'affichent en fils
gris ; « tout coudre » ou une par une.

**C7. Aimant** — ★★ / M→L. **Fait en partie (2026-12-16)** : sans mode placement à part ; en
tenant le tissu (la saisie existante), un bord libre de la pièce tenue amené à moins de 5 cm en
moyenne d'un bord libre de longueur voisine (20 %) se faufile en aperçu, et lâcher coud. Les
paires déjà proches quand on a saisi le tissu sont ignorées (pas de couture par accident). Reste
le déplacement des pièces encore à plat avant la couture.
Un mode « placement » où les pièces, encore à plat, se déplacent à la main autour du mannequin
(la saisie du tissu existe déjà). Quand un bord libre arrive près d'un bord libre d'une autre
pièce, de longueur voisine, ses fils apparaissent en aperçu ; relâcher coud. Le plus ludique,
et aussi le placement manuel qui manque aujourd'hui (une pièce mal posée par sa zone).

**C8. Rejouer le montage** — ★★ / S. **Fait (2026-12-16)** : bouton « Monter pas à pas » dans
la liste des coutures ; chaque étape recoud le vêtement avec les coutures des étapes jusque-là
(`seamStages` de `assembly.ts`), le texte de l'étape s'affiche et ses coutures sont faufilées.
Sans toucher au solveur : chaque étape repart des pièces posées.
Un bouton « Monter pas à pas » : les coutures se ferment dans l'ordre de `assembly.ts`, une étape
à la fois, avec son texte (« 3. Coudre les épaules »). Pédagogique, et c'est le pas à pas de la
fiche de fournitures (étape 11).

---

### 8.5 Les 5 prochaines étapes recommandées

1. **Mètre ruban et aisance** (S) : gain immédiat, peu de risque.
2. **Coudre en 3D avec fils visibles et coutures vrillées redressées** (§ 8.4, C1 à C3, S) : rend
   le patron libre agréable.
3. **Carte d'ajustement « Serrage »** avec seuil par tissu (S→M).
5. ~~**Pinces, plis et fronces dans l'éditeur 2D**~~ (fait, 2026-12) : nécessaires aux vêtements cintrés.

Tout ce qui touche la simulation (pinces, placement) : banc physique (`npm run bench:check`)
après chaque étape.

## Repères techniques

- Rendu : Three.js `WebGPURenderer` (repli WebGL 2). Les buffers GPU des attributs de la coque sont
  créés via `renderer.backend` (API interne : à revérifier à chaque mise à jour de three).
- Le worker (`lib/garment/sim.worker.ts`) fait le travail CPU lourd ; en mode GPU il n'envoie que le
  modèle de contraintes, la simulation tourne sur le thread principal (`GarmentViewer.stepGpuGarment`).
- Les solveurs CPU (`lib/sim/cloth.ts`) et GPU (`lib/sim/gpu/`) partagent `lib/sim/model.ts` :
  toute modification physique doit être faite dans les deux.
- Pas de SMPL / SMPL‑X dans le dépôt (licences non commerciales).
- Simulation : 20 sous-pas sur GPU, 10 en repli CPU ; par sous-pas, 4 balayages étirement + coutures
  et 1 de flexion (`sweepPlan`), puis ceintures, auto-collision, contacts (corps puis sol). Toute modification du
  solveur se mesure avant / après avec `tools/sim-bench`. Placement initial sans étirement (ellipse
  dimensionnée sur le patron, longueurs conservées) et frottement de Coulomb proportionnel à la
  poussée de contact : sinon le tissu reste étiré artificiellement.
- Essai abandonné : attaches longue portée (LRA) à sens unique vers les épaules — elles injectent
  une force non compensée et font décoller les tissus lourds (grosse maille). À ne pas reprendre
  sans version symétrique (atomiques sur GPU).
- Placement des manches : tube qui suit le bras épaule → coude → poignet (repère qui tourne au
  coude). Un cylindre droit faisait traverser la manche par l'avant-bras (manches longues).
- Le champ de distance du corps a une vraie distance à l'intérieur (transformée de distance), pour
  qu'un point enfoncé soit toujours repoussé vers l'extérieur.
- Animation : `lib/avatar/skeleton.ts` (cinématique directe, rotations en axes du monde au repos
  autour des têtes d'os : valable pour toute morphologie), `lib/avatar/motion.ts` (`Animator`,
  fonction pure du temps, rejouée à l'identique par le worker), `lib/sim/posedBody.ts` (collision en
  espace repos, mêmes formules que le noyau `contactsWGSL`). En mode GPU l'horloge d'animation suit
  le temps simulé ; en mode CPU le worker possède la chronologie et envoie la pose avec chaque
  image.
- Cadence en mode GPU (`GarmentViewer.stepGpuGarment`) : **temps réel, toujours** (2026-11) —
  le vêtement se coud et tombe à la vitesse où il le ferait, comme quand la main ou le corps le
  remet en mouvement ensuite. Avant, l'enfilage était en avance rapide (2 à 24 images simulées
  par image affichée, réglé sur l'intervalle mesuré entre deux images) : le réglage suivait mal
  le coût des images, et l'on voyait le vêtement sauter en place à quelques images par seconde ;
  1,5 s après qu'on avait lâché le tissu, l'avance rapide reprenait au compte laissé par
  l'enfilage (23 pour le t-shirt), avec le même effet jusqu'à l'arrêt. Mesuré sur le GPU réel :
  t-shirt posé en 5,6 s simulées = 5,6 s, repos détecté (voir « Repos »).
  *Non mesuré à l'écran* : vérifié en pilotant la boucle image par image (1 à 2 images simulées
  par image), le volet de test étant en arrière-plan.
- Champ de distance du corps : boîte du vêtement (+ chute) bornée à celle du corps (hors de la boîte
  le champ vaut « loin ») ; pas de 1 cm, plus grossier au-delà de 1,5 M cellules (cape).
- Mesures pour les vêtements (`lib/avatar/bodyMeasures.ts`) : tête (hauteur, profondeur, largeur),
  cou (section à l'encolure), taille naturelle, taille → hanche / genou, sections du bas du corps.
- Après un nouvel export du mannequin, la grille d'influences (`BodySdf.skin`) dépend des attributs
  `JOINTS_0` / `WEIGHTS_0` du GLB et de `bones.parents` du JSON.
