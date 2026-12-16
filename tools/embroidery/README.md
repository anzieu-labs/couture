# Broderie : bancs d'essai

## Banc de régression de la numérisation (`npm run embroidery:bench`)

À lancer **après chaque modification de l'algorithme de broderie** (`lib/embroidery/digitize.ts`, `plan.ts`), comme
`npm run bench:check` après une modification de la simulation des textiles.

```bash
npm run embroidery:bench:check   # compare à reference.json, échoue s'il y a une régression
npm run embroidery:bench -- --update   # réécrit la référence, une fois le changement jugé bon
```

Motifs : lettrage A–Z, a–z, 0–9 dans six polices (Georgia, Times, Helvetica, Futura, Arial Black, Snell Roundhand :
feuilles dessinées dans le navigateur, `fixtures/*.txt.gz`), des traits croisés et en anneau (N I X, O S), des lettres
collées à un soulignement, une carte trois couleurs, une illustration (un piano à queue de 63 × 66 mm, contours noirs
épais, touches, dorures : `fixtures/piano.rgba.gz`, l'image telle que l'app la trame, à 0,2 mm le pixel, avec les
réglages du projet où elle a été brodée).

Mesures, pour chacun :
- points, et sauts (fils à couper sur une machine qui ne coupe pas en cours de couleur) ;
- couverture : part de l'encre de l'image couverte par le fil (chaque point tracé large de 0,4 mm) ;
- plus grand trou : la plus grande plage d'encre laissée nue (mm²) ;
- hors motif : fil posé hors de l'encre (en part de l'encre : la compensation de traction et l'anticrénelage en
  comptent une partie, c'est un repère relatif) ;
- point le plus long (7 mm au plus), points de moins de 0,3 mm ;
- liaisons dessus : longueur des points de liaison posés par-dessus du déjà brodé (ils se voient). La numérisation
  préfère un saut (arrêt et reprise du fil) à une liaison de plus de 1,5 mm sur du fini : une hausse des sauts face à
  une ancienne référence peut être voulue, une hausse de ce chiffre ne l'est pas ;
- temps.

`--check` échoue si : couverture en baisse de plus d'un point, trou plus grand (de moitié, et d'au moins 0,5 mm²),
plus de sauts, plus de 2 points de fil hors motif, 25 % de liaisons dessus en plus (et 2 mm), 25 % de points en plus,
ou un point de plus de 7 mm.

## Formats de fichier (`npm run embroidery:sample`)

Écrit un motif dans chaque format et le compare à pyembroidery (`check.py`) : mêmes octets, relecture identique.
