# Mannequin paramétrique (export Anny → GLB)

Génère `public/mannequin/mannequin.glb` et `public/mannequin/mannequin.json` à partir
d'[Anny](https://github.com/naver/anny) (NAVER LABS Europe, Apache 2.0), modèle de corps
paramétrique construit sur les ressources MakeHuman/MPFB2 (CC0 1.0).

Python ne sert qu'ici, hors ligne : l'application web charge les deux fichiers statiques.

```sh
/opt/homebrew/bin/python3.12 -m venv tools/mannequin/.venv
tools/mannequin/.venv/bin/pip install -r tools/mannequin/requirements.txt
tools/mannequin/.venv/bin/python tools/mannequin/export.py   # ~1 min
tools/mannequin/.venv/bin/python tools/mannequin/verify.py   # compare au modèle Anny
# puis recalibrer les enfants et la grossesse (lib/avatar/growthCalibration.ts) :
node --experimental-transform-types --import ./tools/sim-bench/register.mjs tools/mannequin/growth.ts
```

N'installez pas l'extra `anny[smpl]` : les topologies SMPL/SMPL-X sont non commerciales.

## Contenu de l'export

- **64 déformations ACP** couvrant toutes les morphologies de la naissance à 83 ans (sexe, âge,
  musculature, corpulence, taille, proportions, poitrine, fermeté ; âge Anny 0 → 0,9, calibré
  sur les statures OMS : 0 = naissance, 0,05 = 1 an, 0,215 = 4 ans, 0,415 = 11 ans, 0,77 = 18 ans).
  Erreur moyenne < 0,1 mm, p99 0,45 mm, maximale ≈ 8 mm aux coins extrêmes.
- **18 ajustements locaux** (carrure, tours de poitrine / taille / hanches, longueurs…),
  en version + et −.
- Le JSON contient la formule curseurs → poids (portée en TypeScript dans
  `lib/avatar/anny.ts`) et 27 articulations clés pour chaque déformation, avec leur
  hiérarchie (`bones.parents`).
- **Skinning** : les 104 os d'Anny sont réduits à ces 27 articulations (les poids des
  doigts, orteils, os de torsion et yeux vont à leur ancêtre retenu) ; 4 influences par
  sommet, attributs `JOINTS_0` / `WEIGHTS_0` du GLB (octets, poids sommant à 255).
  Utilisé par l'animation (`lib/avatar/skeleton.ts`).

Les déformations sont quantifiées en int16 (`KHR_mesh_quantization`) ; la magnitude réelle
de chaque cible est `scale` dans le JSON.

`growth.ts` ramène ensuite les tours de poitrine, taille et hanches d'un enfant de corpulence
moyenne aux tableaux de mensurations par taille (`lib/avatar/growth.ts`), et calibre le ventre
de grossesse ; à relancer après chaque export.

Pour changer le contenu (rang de l'ACP, ajustements locaux, articulations), modifiez les
constantes en tête de `export.py` et relancez l'export.
