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
- **enroulement** : un carré posé sans étirement sur un cylindre ; l'énergie de flexion du modèle
  sur sa valeur connue (B κ² / 2 par unité d'aire). Loin de 1, tous les tissus sont trop raides
  ou trop souples, ce que le porte-à-faux, comparé au même solveur, ne voit pas ;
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

### Budgets (`npm run bench:check`)

```sh
npm run bench:check                            # échoue (code de sortie 1) si une mesure sort de son budget : ~17 min
npm run bench:check -- --only cape --no-time   # une partie des scénarios, sans comparer les temps
npm run bench -- --update-reference            # enregistre la référence (reference.json) : ~35 min
npm run bench -- --update-reference --only skirt   # … pour une partie des scénarios, les autres gardent la leur
npm run bench -- --check --jitter 5e-4         # le même contrôle sur un tissu 0,05 % plus lourd
```

`--check` compare les mesures de chaque scénario à celles de `reference.json` (versionné) et
échoue si l'une sort de son budget (`budget.ts`). Un scénario sans référence, ou qui finit en NaN,
échoue aussi. `--grab` et `--full` ont leurs scénarios dans la même référence.

**La référence est une plage, pas une valeur.** Le solveur est déterministe (deux lancements
donnent les mêmes mesures au dernier chiffre, temps mis à part : vérifié sur 10 scénarios), mais
un tissu en contact est chaotique. Avec un tissu 0,01 % plus lourd, un t-shirt au repos ne bouge
pas (allongement moyen 1,079 % dans les deux cas, 30 croisements) quand une cape en laine qui
marche passe de 320 croisements au pire à 847 ; 24 des 33 scénarios ont au moins une mesure dont
la plage dépasse le plancher de sa marge. Une valeur de référence et une marge feraient échouer
ces scénarios sur n'importe quelle modification, même sans effet. La référence est donc prise sur
6 lancements — le scénario tel quel, puis avec un tissu plus lourd ou plus léger de 0,01 à 0,1 %
(`budget.ts` `JITTERS`, `Scenario.jitter`) — et garde pour chaque mesure la plus petite et la plus
grande valeur : `"crossMax": [320, 1184]`.

**Le budget** d'une mesure est le haut de sa plage, plus la largeur de la plage (ce que 6
lancements n'ont pas montré), plus une marge :

| Mesure | Marge |
| --- | --- |
| `ms/frame` | 25 % + 2 ms (sans la largeur de la plage, voir plus bas) |
| `strain mean` | 10 % + 0,05 point |
| `p99`, `p99 worst` | 15 % + 0,3 / 0,5 point |
| `cross mean / max` | 25 % + 5 / 10 |
| `pen verts` | 25 % + 3 sommets |
| `skin thr. max` | 25 % + 2 points |
| `limbs through %` | 10 points |
| `drop cm` | 20 % + 0,5 cm |
| sous le sol (`above floor` négatif) | 25 % + 0,2 cm |
| `held p99 / max`, `back to` (`--grab`) | 15 % + 0,5 / 1 point, 25 % + 1 cm |

Un scénario calme a une plage étroite et un budget serré (t-shirt au repos : allongement moyen
1,08 %, budget 1,24 %) ; un scénario chaotique, le budget qu'il mérite. Quatre colonnes du tableau
ne sont pas budgétées, parce qu'elles sont l'extrême d'un seul instant ou d'un seul point,
qu'aucun nombre de lancements ne borne : `cross end` (à la fin, une cape est démêlée ou ne l'est
pas : 0 le plus souvent, 98, 215 ou 779 sinon), `pen mm` et `skin thr. mm` (0 ou plusieurs
millimètres), `skin through` à la fin.

**Deuxième lancement.** Un scénario hors budget est relancé une fois, avec un décalage que la
référence n'a pas vu (`RETRY_JITTER`) : hors budget encore, il échoue ; dans le budget, le premier
lancement était du bruit et le contrôle le dit sans échouer. Au-delà d'un quart des scénarios hors
budget (ou de 3), pas de deuxième lancement : ce n'est pas du bruit.

Vérifié sur les 33 scénarios (2026-12-07, M3 Pro) :

- le solveur inchangé passe (33 sur 33, temps compris) ;
- un tissu décalé autrement que pour la référence (5 décalages de 0,05 à 0,2 %, soit 165
  lancements de scénario) : avec le haut de la plage et la marge seule, toutes les colonnes
  budgétées, 3 à 8 scénarios échouaient à chaque fois ; avec la règle ci-dessus, 2 sur 165 sortent
  de leur budget (cape en laine en marche : 7 points de peau visibles au pire au lieu de 0 ; cape
  en jersey sans fermoir : 1 617 croisements en moyenne pour une plage de 686 à 921), tous deux
  dans le même lancement, et ils y rentrent au deuxième lancement. Un sixième décalage (0,3 %) :
  rien hors budget ;
- 8 sous-pas au lieu de 10 (`--cloth '{"substeps":8}'`) : 23 scénarios sur 33 échouent, par
  l'allongement d'abord (t-shirt en jersey au repos : 1,50 % en moyenne pour un budget de 1,24 %).
  Les 10 qui passent (capes en laine, pèlerines, jupe longue, squat, jupe assise…) sont ceux dont
  la plage est large, ou sur qui deux sous-pas de moins pèsent moins que la marge. À 6 sous-pas,
  aucun ne passait (mesuré avec la première règle, plus stricte) ;
- deux scénarios seuls à 8 sous-pas : hors budget, relancés, hors budget encore, échec.

Une mesure passée sous le bas de sa plage d'autant est signalée sans faire échouer : la référence
est périmée (elle cacherait une régression ultérieure), à réenregistrer.

`--update-reference` fait d'abord le lancement habituel, seul, puis les lancements décalés en
parallèle, sur la moitié des cœurs moins un. Refusé avec `--cloth`, `--pcg`, `--hold` ou
`--jitter` : la référence est celle du solveur tel qu'il est livré. À refaire après toute
modification voulue du solveur, une fois l'écart lu (`--check` le donne) et accepté.

**Temps.** Ils ne sont comparés que sur la machine de la référence (même modèle de processeur ;
`--no-time` pour s'en passer, par exemple machine occupée). Leur plage est large : des lancements
côte à côte sont par endroits plus lents que seuls (jusqu'à 30 % sur un scénario sans croisement),
et le coût d'un scénario chaotique dépend de son état (cape au repos sur un corps mince : 69 à 128
ms par image, pour 390 à 1 630 croisements). Seul, d'un lancement à l'autre, un scénario varie de
−4 à +12 %. Le budget de temps arrête donc un ralentissement de 30 à 70 % selon le scénario
(40 % pour le scénario médian ; 130 % pour la cape sur un corps mince), pas moins. Les mesures de tenue ne devraient pas dépendre de la machine (même arithmétique) : non
vérifié ailleurs que sur celle-ci.

Les résultats (`results/`) ne sont pas versionnés : les temps dépendent de la machine ; la
référence des budgets (`reference.json`) l'est.
Le lanceur est Node seul (`register.mjs` résout les imports sans extension) : les boucles du
solveur tournent comme une fois empaquetées, ce qui n'est pas le cas sous `jiti` ou `tsx`
(4 × plus lent sur les contacts).

## 3. Solveur GPU dans le navigateur (`npm run bench:gpu`, ~1 min)

Le solveur GPU ne tourne que dans un navigateur WebGPU. `npm run bench:gpu` ouvre l'application
(`npm run dev`, dans un autre terminal) dans un Chrome à lui, sans fenêtre, y fait passer les
vêtements l'un après l'autre et relève le coût d'une image simulée dans chaque état :

```sh
npm run bench:gpu -- --label avant               # enregistre results/gpu-avant.json
npm run bench:gpu -- --compare avant             # … après la modification : affiche les écarts
npm run bench:gpu -- --garments cape,longskirt --cut femme   # d'autres vêtements du catalogue (lib/pattern/garments.ts)
npm run bench:gpu -- --headed                    # avec la fenêtre, si ce Chrome n'a pas WebGPU sans elle
npm run bench:gpu -- --kernels                   # + ce que coûte chaque noyau de l'auto-collision
```

Chaque vêtement est enfilé par le sélecteur, drapé jusqu'au repos, puis mis en marche (110
pas/min) et en course (170). Temps GPU par image simulée (1/60 s ; le temps réel en laisse 16,7,
rendu compris), médiane de 7 lots de 10 images mises en file d'un coup :

| Ligne | Ce qu'elle dit |
| --- | --- |
| `rest`, `walk` | comme l'application les simule ; `no self-coll.` : les mêmes sans les passes d'auto-collision — la différence est leur part |
| `run (motion mode)` | la course comme l'application la fait : tissu tenu par ses attaches, sans auto-collision (`lib/sim/tether.ts`) |
| `run, whole sim.` | la simulation entière que ce mode remplace, mesurée sur 70 images juste après : le coût des passes, pas celui d'une cape emmêlée par une longue course |

Avec l'allongement des arêtes au repos (moyenne, 99ᵉ centile), à comparer à
`npm run bench -- --full` (mêmes réglages sur le solveur CPU) pour vérifier que les deux solveurs
s'accordent. Relevé du 2026-12-07 (M3 Pro, Chrome sans fenêtre, ms par image) :

| Vêtement (sommets) | repos | sans auto-coll. | marche | sans auto-coll. | course | course, simulation entière |
| --- | --- | --- | --- | --- | --- | --- |
| t-shirt (9 704) | 9,3 | 4,2 | 9,7 | 4,4 | 5,2 | 10,5 |
| robe (13 052) | 11,2 | 5,0 | 11,6 | 5,4 | 5,3 | 12,3 |
| cape (12 581) | 13,4 | 4,8 | 12,0 | 5,3 | 5,6 | 13,6 |

D'un lancement à l'autre : ± 0,5 ms pour le t-shirt et la robe ; la cape au repos va de 13,4 à
16,8 ms (son coût dépend de l'état où le drapé la laisse, comme sur le solveur CPU). Pas de
budget ni de seuil ici : un relevé à lire, `--compare` à l'appui.

`--kernels` ajoute, au repos, le coût de chaque noyau de l'auto-collision : ils sont ajoutés un
à un dans l'ordre où ils tournent (`GpuClothSolver.selfKernels`, `selfLimit`) et chacun est
compté pour ce qu'il ajoute — `frame:` une fois par image (hachage, listes de candidats),
`pass:` à chaque passe. Le tissu est simulé sans ses auto-collisions pendant ce relevé : les
lignes `walk` et `run` qui suivent ne sont plus celles de l'application.

Relevé du 2026-12-16, après le passage aux listes de candidats par image
(`lib/sim/selfCollision.ts` ; même machine, ms par image ; « sans auto-coll. » inchangé) :

| Vêtement | repos | marche | course, simulation entière |
| --- | --- | --- | --- |
| cape, avant | 13,3 | 12,8 | 13,8 |
| cape, après | 7,8 | 8,5 | 8,0 |
| t-shirt, avant | 8,7 | 9,8 | 9,6 |
| t-shirt, après | 5,9 | 6,5 | 6,7 |

Par noyau, cape au repos (ms par image) — avant : hachage des triangles 1,6, sommet ↔
triangle 1,9, hachage des arêtes 1,0, arête ↔ arête 3,9, application 0,5 (8,9 en tout, dix
passes) ; après : hachage et liste des triangles 0,6, hachage et liste des arêtes 1,4 (une fois
par image), puis sommet ↔ triangle 0,7, arête ↔ arête 0,7, application 0,1 (3,5 en tout).

Sans dépendance : `gpu.mjs` lance Chrome (`CHROME=/chemin` pour un autre) avec un profil
temporaire et le pilote par son protocole DevTools ; la mesure elle-même est `coutureBench()`
dans `gpu-probe.js`, qui arrête la boucle d'images de la page et fait avancer le solveur
elle-même (une page cachée ou ralentie mesure donc pareil), puis remet le vêtement du départ.

À la main, dans la console de l'application en développement (`window.__couture` est le
viewer) : coller `gpu-probe.js`, puis `await coutureBench()` pour le même relevé, ou
`await coutureProbe()` pour le seul vêtement affiché (temps GPU par image, allongement des
arêtes, hauteur du haut du vêtement).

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
