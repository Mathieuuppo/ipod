# Haut Vol

Sport aérien en 3D pour téléphone, en paysage : cinq voltigeurs contre cinq, quatre minutes, un stade ovale dans la plaine.
Three.js 0.170 est fourni dans `vendor/`. Aucune installation, aucune étape de construction ; tout le décor est généré par le code.

## Lancer le jeu

Il faut Node.js 18 ou plus récent.

```bash
cd haut-vol
npm start
```

Le terminal affiche deux adresses. Sur le téléphone, connecté au même Wi-Fi que l'ordinateur, ouvrir celle de la forme `http://192.168.x.x:8080`, puis tourner l'écran et toucher **Jouer**.

- Autre port : `PORT=3000 npm start` (PowerShell : `$env:PORT=3000; npm start`).
- Page inaccessible depuis le téléphone : autoriser Node.js dans le pare-feu de l'ordinateur.
- iPhone en plein écran : Safari, Partager, « Sur l'écran d'accueil ».

## Commandes

| | Avec le ballon | Sans le ballon | Clavier |
|---|---|---|---|
| Pouce gauche | tourner, monter, plonger | idem | flèches ou ZQSD |
| Bouton gauche | PASSE (COURTE avec le gardien) | CHANGER | J |
| Gros bouton | TIR : maintenir, glisser, relâcher (LONGUE avec le gardien) | INTERCEPTER, ou CHARGE avec l'intercepteur | K |
| Bouton du haut | SPRINT | SPRINT | L ou espace |
| Portrait | pendant la rafale : piloter l'éclaireur, puis revenir au jeu | idem | E |

Pendant qu'une de tes passes est en l'air, TIR reste disponible : relâche avant la réception pour une reprise de première intention.

## Vérifier

```bash
npm test                          # règles, passes, buts, courses, revanche (Node seul)
node tests/tactile.cjs            # vrais gestes à plusieurs doigts (demande Playwright)
```

## Fichiers

- `src/sim.js` : règles, vol, ballon, intelligence artificielle (sans affichage, donc testable seul)
- `src/main.js` : chargement, caméra, interface, déroulement · `src/input.js` : multitouch · `src/audio.js` : sons synthétisés
- `src/world.js` : ciel, plaine, forêt, ruisseau · `src/stadium.js` : tribunes, six tours, buts, public · `src/pilots.js` : ailes, voltigeurs, ballon, vent
- `src/shadows.js` : deux cascades d'ombres (CSM), pénombre variable (PCSS), ombres de nuages
- `src/textures.js` : matières calculées sur le GPU · `src/post.js` : occlusion, ombres de contact, lumière volumétrique, halo, rayons, netteté, étalonnage AgX · `src/geo.js` : constructeur de géométrie
