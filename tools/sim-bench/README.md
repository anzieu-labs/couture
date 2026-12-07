# Banc de mesure de la simulation

Boucle de rétroaction pour toute modification du solveur : on mesure avant, on change, on
remesure, et on ne garde que ce qui améliore le réalisme sans coûter plus cher (ou l'inverse).

Trois outils, du plus rapide au plus fidèle à ce que voit l'utilisateur.

## 1. Tests physiques (`npm run bench:physics`, ~1 min)

Une bande de tissu seule, sans corps ni couture, comparée à une valeur connue
(`physics.ts`) :

- **bande suspendue** par le haut : sous son propre poids elle s'allonge de ρ g L² / (2 Y).
  Un solveur XPBD pas convergé s'allonge bien plus (l'excès croît avec le nombre de rangs du
  maillage) : c'est la mesure directe de l'étirement parasite. La colonne « peak » dit si la
  bande rebondit quand on la lâche ;
- **porte-à-faux** : une bande tenue à l'horizontale fléchit sous son poids ; comparée au même
  essai avec 8 × plus de sous-pas (la réponse convergée du solveur), elle dit si la flexion
  est assez résolue ;
- **chute sur le sol** : un carré de tissu lâché à 30 cm, à cheval sur le bord du socle, doit
  se poser (dessus du socle d'un côté, sol 4 cm plus bas de l'autre) sans jamais le traverser ;
- **balancement** (`--nedo`, `--pcg`) : la bande lâchée à l'horizontale, articulée sur son bord
  haut, descend comme un pendule — grandes rotations et charge qui change à chaque pas, là où
  la bande suspendue ne dit que ce vers quoi un solveur se pose. On relève le pire allongement
  des arêtes en chemin.

`npm run bench:physics -- '{"stretchSweeps":2,"bendSweeps":2}'` rejoue les essais avec
d'autres réglages du solveur (`ClothParams`).

`npm run bench:physics -- --vbd` rejoue les mêmes essais sur un prototype de solveur Vertex
Block Descent (`vbd.ts`, pour ce banc seulement), à côté du solveur XPBD : mêmes énergies, donc
seule la convergence diffère. Le budget est donné de deux façons — millisecondes sur ce CPU
(l'arithmétique) et passes par image sur un GPU (une passe résout une couleur en parallèle).

`npm run bench:physics -- --nedo` rejoue la bande suspendue, le balancement et le porte-à-faux
sur un prototype du Neural Deformable Optimizer (`nedo.ts` ; Zhou et al. 2026,
<https://zhoujingyu.com/nedo/>) : même minimisation que VBD, mais les itérations sont celles
d'un réseau de 114 000 poids qui ne lit que le gradient. Les poids sont ceux des auteurs
(Apache-2.0) et ne sont pas versionnés : `python3 tools/sim-bench/nedo-weights.py` les
télécharge (460 Ko) et les convertit, une fois. Le réseau coûte 100 000 multiplications par
sommet et par itération : un essai prend des minutes sur ce CPU.

`npm run bench:physics -- --pcg` fait de même sur un prototype de Newton à gradient conjugué
préconditionné (`pcg.ts`) : ce à quoi le réseau de NeDO ressemble d'après ses auteurs, pour
quelques dizaines d'opérations par sommet et par itération. `--solver '{"jacobi":false}'`
règle ses options (`PcgOptions`).

Pour les deux : `--runs 5x5,5x20` (pas par image × itérations par pas), `--textiles`,
`--spacing`, `--seconds`, `--start`, `--no-reference`, `--no-hang`, `--no-swing` et
`--no-cantilever`, de quoi répartir les essais sur plusieurs processus (`physics.ts`
`checkPrimal`).

## 2. Vêtements sur le mannequin (`npm run bench`, ~3 min)

Les vêtements de l'application, cousus sur le mannequin par défaut par le solveur CPU
(`lib/sim/cloth.ts`, la référence du solveur GPU : mêmes formules), au repos et en marche.
La préparation est celle de l'application (`lib/garment/prepare.ts`) et le mannequin est lu
directement dans `public/mannequin/` (`mannequin.ts`).

```sh
npm run bench -- --label avant                 # enregistre results/avant.json
npm run bench -- --compare avant               # … après la modification : affiche les écarts
npm run bench -- --only skirt --verbose        # un scénario, suivi toutes les 0,5 s simulées
npm run bench -- --cloth '{"substeps":20}'     # avec d'autres réglages du solveur
npm run bench -- --full                        # + réglages du GPU (maillage 1 cm, 20 sous-pas) : lent
npm run bench -- --grab                        # le tissu tenu à la main (voir plus bas), au lieu des scénarios habituels
npm run bench -- --grab --hold '{"force":1.5}' # … avec d'autres réglages de la prise (lib/sim/grab.ts GRAB)
npm run bench -- --pcg '{"iterations":5}'      # l'élasticité par Newton et gradient conjugué au lieu des balayages d'XPBD
```

`--pcg` (`pcgGarment.ts`) garde le solveur XPBD tel quel — sous-pas, couture, bandes, attaches,
auto-collision, contacts avec le corps — et n'y remplace que les balayages d'étirement et de
flexion par le système linéaire de `pcg.ts`, les sommets cousus fusionnés ; XPBD habille
d'abord le mannequin, puis lui passe la main (`delay` secondes plus tard).

Mesures (`metrics.ts`, indépendantes des variables internes du solveur) :

| Colonne | Ce qu'elle dit |
| --- | --- |
| `ms/frame` | temps de calcul par image simulée (1/60 s), médiane des 2 dernières secondes ; détail par phase en tête |
| `strain mean / p99 / max` | allongement des arêtes par rapport au patron à plat. Un tissé (1–2 % sous charge légère) ne devrait montrer qu'une fraction de pour cent : au-delà, c'est le solveur |
| `p99 worst` | pire 99ᵉ centile pendant l'essai : un pic trahit un à-coup (corps qui saute, contact brutal) |
| `cross end / mean / max` | arêtes traversant un triangle non voisin : 0 pour un vêtement sans auto-intersection |
| `pen verts / mm` | sommets sous la peau du corps posé, contre un champ de distance reconstruit dans la pose (indépendant de la collision en espace repos ; distances exactes aux triangles du corps) |
| `skin through / max / mm` | points du corps affiché (sommets et milieux de faces) qui dépassent du tissu, à la fin et au pire de l'essai, et de combien : ce que l'œil voit comme un trou. Les sommets du tissu peuvent tous être où le solveur les veut pendant que la peau passe entre eux (`pen` ne le voit pas) |
| `limbs through %` | part des relevés où un avant-bras, une main, une jambe ou un pied traverse un triangle du tissu : 0 pour un membre resté sous le vêtement (il peut sortir par une ouverture) |
| `drop cm` | descente du haut du vêtement depuis la fin de la couture : au-delà de quelques cm, il glisse |
| `above floor cm` | hauteur du sommet le plus bas au-dessus du sol sur tout l'essai : négative, le tissu a traversé le sol |
| `speed mm/s`, `rest at` | mouvement résiduel à la fin, instant où le détecteur de repos se déclenche |

Avec `--grab`, une main prend le tissu une fois le vêtement tombé (`lib/sim/grab.ts`), le tire
en une demi-seconde, le tient une seconde et le lâche — là où il peut suivre (ourlet soulevé) et
là où le vêtement le retient (ourlet tiré vers le bas, poitrine tirée de côté) :

| Colonne | Ce qu'elle dit |
| --- | --- |
| `held verts` | sommets tenus (le disque de tissu autour du point saisi) |
| `pull asked / moved cm` | déplacement demandé à la main, et celui du point tenu à la fin : égaux, le tissu suit ; très inférieur, le vêtement retient et la prise glisse (force plafonnée) |
| `held p99 / max %` | pire allongement des arêtes pendant la prise : il doit rester borné même quand le vêtement ne peut pas suivre |
| `back to cm` | distance du point tenu à sa position de départ, une fois lâché et retombé |

Les colonnes habituelles (`cross end`, `pen mm`, `strain`) disent dans quel état la prise laisse
le vêtement : à comparer au même vêtement au repos.

Les résultats (`results/`) ne sont pas versionnés : les temps dépendent de la machine.
Le lanceur est Node seul (`register.mjs` résout les imports sans extension) : les boucles du
solveur tournent comme une fois empaquetées, ce qui n'est pas le cas sous `jiti` ou `tsx`
(4 × plus lent sur les contacts).

## 3. Solveur GPU dans le navigateur (`gpu-probe.js`)

Le solveur GPU ne tourne que dans un navigateur WebGPU. En développement (`npm run dev`),
`window.__couture` est le viewer : coller `gpu-probe.js` dans la console puis
`await coutureProbe()` donne, pour le vêtement affiché, le temps GPU par image simulée,
l'allongement des arêtes et la hauteur du haut du vêtement. À comparer à
`npm run bench -- --full` (mêmes réglages sur le solveur CPU) pour vérifier que les deux
solveurs s'accordent.

## Ce que le banc a déjà montré

- un à-coup du corps (1 cm en un sous-pas) suffit à décrocher un vêtement : toujours vérifier
  la continuité d'une animation (`p99 worst`) ;
- l'étirement parasite vient de la convergence, pas des paramètres du tissu : un rang de
  maillage ne transmet qu'une fraction d'une charge par balayage ;
- réappliquer les multiplicateurs du sous-pas précédent (« warm start ») diverge avec un seul
  passage de Gauss-Seidel (stable seulement en dessous de la moitié, soit un gain de 2 au mieux) ;
- tenir le tissu à la main (`--grab`) : ce qui limite la force d'une prise, c'est l'auto-collision.
  Une main qui accélère le tissu plus vite que les passes ne le rattrapent le fait traverser les
  autres épaisseurs, loin du point tenu (là où le vêtement soulevé se tasse, sous les bras) : d'où
  une passe à chaque sous-pas pendant la prise et une accélération plafonnée (`lib/sim/grab.ts`).
  Élargir le disque tenu aggrave les choses (la prise devient plus forte) ;
- la collision se résout dans une pose de référence (`lib/sim/posedBody.ts`), par une
  approximation dont l'erreur croît avec l'écart à cette pose. Tant que la référence était la
  pose A du mannequin (bras à 40°) alors qu'il se tient bras à 20°, le tissu posé sur les épaules
  était jusqu'à 7 mm à côté de la peau affichée : la peau passait au travers (cape au repos :
  37 points visibles, 82 sommets sous la peau jusqu'à 26 mm ; 0 et 0 avec la pose debout comme
  référence, et un contact 7 × moins cher au repos puisqu'il n'y a plus rien à inverser) ;
- la marge peau se règle sur la maille (`prepare.ts` `skinGapFor`) : trop petite, la peau sort
  au milieu des triangles ; trop grande, le tissu n'a plus de place entre le bras et le corps et
  se croise (cape en marche, maille 3,3 cm : 9 mm de marge → 460 croisements, 6 mm → 0 à 13) ;
- le champ de distance du solveur valait, près de la peau, la distance au plan du sommet le plus
  proche : 1 mm d'écart quadratique avec la vraie distance sur épaules et cou, jusqu'à 2,5 mm à la
  base du cou — presque toute la marge. Avec la distance exacte aux triangles (`bodySdf.ts`
  `exactBand`) : 0,24 mm, le reste venant de l'interpolation sur les cellules de 1 cm ;
- la peau ressort d'abord là où le corps est anguleux et les triangles grands : dessus des épaules
  d'une silhouette mince, sous les triangles de bord d'une cape (1,75 × la maille). D'où le
  scénario « cape jersey rest, thin body » (`phenotype`), et un champ gonflé selon sa propre
  courbure (`bodySdf.ts` `inflateSharp`) plutôt qu'une marge uniforme plus grande ;
- borner un membre par une sphère est trop large dès que les bras sont le long du corps : celle
  de l'avant-bras (21 cm) englobait la hanche, dont le tissu recevait le traitement des impacts
  (jupe étirée de 180 %). D'où des capsules (`bodySdf.ts`) ;
- Vertex Block Descent (`--vbd`) ne fait pas mieux que XPBD sur la bande suspendue en denim
  (0,05 % attendu) : à nombre de passes GPU voisin, 0,5 à 0,7 % (20 sous-pas × 5 balayages, 700
  passes) contre 0,75 % (XPBD 20 sous-pas, 860 passes), pour 5 × plus d'arithmétique ; à grands
  pas de temps (1 × 100) la bande s'allonge de 12 % ; la flexion est moins bien résolue
  (porte-à-faux 11,8 cm contre 10,9 ; convergé 10,5) et le sol, en pénalité, se laisse traverser
  de 0,1 à 4 mm. Le départ « adaptatif » de l'article masque l'allongement (0,06 à 0,3 %) mais la
  bande ne s'arrête jamais (10 à 200 mm/s résiduels) : sans convergence, le point de départ des
  itérations fait partie de la dynamique ;
- un solveur qui minimise le pas entier en partant de là où mène la vitesse (`--nedo`, `--pcg`)
  n'a pas d'allongement parasite au repos, quel que soit son budget : l'équilibre est un point
  fixe de ses itérations (gradient nul, donc aucun déplacement). Bande suspendue en denim
  (réponse convergée du modèle discret : 0,094 %) : 0,092 à 0,096 % pour NeDO comme pour le
  gradient conjugué, de 1 pas × 10 itérations à 5 × 30, à 1,5 cm comme à 1 cm de maille, contre
  0,37 % et 0,75 % pour XPBD à 20 sous-pas ; rebond au lâcher 0,14 à 0,24 % contre 1,4 à 2,8 % ;
  porte-à-faux convergé (denim 10,41 cm ; XPBD 160 sous-pas 10,46, 20 sous-pas 10,90). C'est le
  point de départ qui fait tout : le même gradient conjugué parti de la prédiction avec gravité
  s'allonge de 1,6 % (5 × 10) à 33 % (1 × 10). La bande suspendue ne mesure donc pas la
  convergence de ces solveurs : le balancement, si ;
- au balancement (maille 1 cm ; pire arête, puis moyenne au pire instant ; convergé : denim
  0,5 % et 0,07 %, jersey 2,2 % et 0,21 %), XPBD à 20 sous-pas étire une arête de 15 % (moyenne
  1,5 %), VBD 20 × 5 de 3,9 % (0,48 %). Le gradient conjugué est erratique sous 100 itérations
  par image sur le denim (7 à 36 % à 5 × 5 et 5 × 10 ; jusqu'à 100 % et plus à 1 ou 2 pas par
  image : un seul pas de Newton ne suit pas la rotation) et propre au-delà : 0,9 à 1,0 % (moyenne 0,10 à
  0,12 %) à 5 × 20, 10 × 10 ou 20 × 5, soit 10 à 17 ms par image sur ce CPU contre 3,3 pour XPBD
  et 17 pour VBD, et 310 à 340 passes GPU contre 860. Le préconditionneur de Jacobi ne change
  rien sur une bande uniforme, ni la simple précision là où le solveur est propre ;
- NeDO (`--nedo`) ne tient pas le balancement sur nos tissus : denim 1,1 % à 5 × 5 mais 35 % à
  5 × 10 et 13 % à 5 × 20, jersey 9 à 69 % — plus d'itérations n'arrange rien. Sur un tissu de
  son entraînement (5 à 50 N/m ; le denim en fait 2 000) il va bien, et ses itérations y valent
  2 à 4 de celles du gradient conjugué (11 % à 5 × 5, ce que le gradient conjugué atteint à
  5 × 10 ou 5 × 20). Son coût l'écarte de toute façon : 400 à 1 000 × l'arithmétique des
  autres sur ce CPU, et la démonstration WebGPU des auteurs tient tout juste le temps réel à
  4 000 sommets sur un M3 Pro (3,65 ms par pas de 1/300 s à 5 itérations, auto-collision
  comprise) quand nos vêtements en ont 10 000 à 13 000. Ce qu'il y a à en retenir n'est pas le
  réseau mais la formulation : minimiser le pas entier depuis la position où mène la vitesse,
  par des itérations globales. Non mesuré pour ces deux prototypes : corps, coutures,
  auto-collision, là où XPBD est le plus à l'aise ;
- sur les vêtements (`npm run bench -- --pcg`), ce gradient conjugué mis à la place des
  balayages d'XPBD ne tient pas ce que la bande promettait. L'allongement moyen est bien divisé
  par deux là où le tissu pend (t-shirt en marche 1,04 → 0,48 %, jupe en denim 1,63 → 1,06 % ;
  réglages GPU, t-shirt au repos 0,70 → 0,40 %), mais le pire ne bouge guère (99ᵉ centile :
  t-shirt en marche 8,7 → 6,5 %, jupe en denim 15,8 → 16,0 %, cape en laine 23,7 → 22,6 % ;
  réglages GPU 7,3 → 6,0 %), les croisements augmentent presque partout (t-shirt en marche 45
  → 80 en moyenne, jupe en denim 0 → 77, t-shirt en course 105 → 439 ; réglages GPU au repos
  0 → 53) et la cape en course est pire à 10 itérations qu'à 5. Le tout pour 3 à 4 × le temps
  des balayages remplacés (36 → 98 à 141 ms par image aux réglages GPU, sur 416 dont 366
  d'auto-collision). Deux causes mesurées :
  - *le passage de relais* : XPBD laisse le vêtement posé avec 10 % d'allongement au 99ᵉ
    centile ; le gradient conjugué, qui converge, le relâche d'un coup (pointe à 770 mm/s sur un
    t-shirt immobile, même en attendant 1,5 s de plus : `delay`) et 44 croisements apparaissent
    dans la demi-seconde, que l'auto-collision verrouille ensuite ;
  - *ce qui porte le vêtement n'est pas dans le système* : corps, bandes et auto-collision
    restent des projections après la résolution, et le pire allongement est là où elles
    agissent. Il baisse avec le nombre de sous-pas autant pour un solveur que pour l'autre
    (t-shirt en denim au repos, 10 / 20 / 40 sous-pas : XPBD 10,2 / 5,8 / 4,6 %, gradient conjugué
    9,8 / 5,5 / 4,5 %).
  Aller plus loin demanderait les contacts dans le système (gradient conjugué filtré de Baraff
  et Witkin, frottement compris) et un habillage qui ne passe pas par XPBD : un autre solveur,
  pas un remplacement des balayages. La main (`--grab`) n'est pas prise en charge ;
- une correction multigrille par agrégats rigides divise l'allongement d'une bande suspendue
  par 10, mais n'est stable sur un tissu fluide qu'à demi-gain et crée des croisements en marche :
  piste à reprendre (voir ROADMAP).
