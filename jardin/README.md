# Le court du jardin

Paysage 3D pour PC à explorer : un court de tennis en gazon au fond d'un jardin anglais, reproduit d'après une photo de référence. Ce n'est pas un jeu.

## Lancer

```
npm start
```

Puis ouvrir l'adresse affichée. Il n'y a rien à installer ni à compiler, tout est généré par le code.

## Commandes

| Action | Commande |
| --- | --- |
| Regarder | glisser la souris, ou double-clic pour capturer le pointeur |
| Marcher | ZQSD ou flèches |
| Courir | Maj |
| Mode photo (l'image s'affine à l'arrêt) | P |
| Revenir au point de vue de la photo | R |
| Masquer les boutons | H |

Trois qualités : légère, haute, maximale (par défaut sur PC, prévue pour une carte du niveau d'une RTX 3080). La résolution baisse toute seule si l'affichage passe sous 45 images par seconde.

## Fichiers

- `src/place.js` : position de l'appareil photo (calculée à partir des lignes du court), relief, zones où l'on marche
- `src/tex.js` : textures peintes par le code
- `src/plants.js` : arbres, arbustes et fleurs aux vrais pétales
- `src/build.js` : chaque élément placé d'après l'image
- `src/render.js` : ombres douces, lumière du ciel précalculée en volume, lissage temporel, mode photo
- `src/main.js` : commandes, qualité, boucle
- `tests/jardin.cjs` : `npm test` (demande Playwright)
