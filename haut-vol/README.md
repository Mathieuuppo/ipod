# Haut Vol

Sport aérien en 3D pour téléphone (en paysage) et pour PC (clavier et souris, ou manette) : cinq voltigeurs contre cinq, quatre minutes, deux stades : Le Pré-aux-Vents (entraînement, prairie d'automne au couchant) et L'Arène Céleste (championnat, marbre et projecteurs au-dessus des nuages, la nuit).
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

| | Avec le ballon | Sans le ballon | PC | Manette |
|---|---|---|---|---|
| Pouce gauche | tourner, monter, plonger | idem | ZQSD ou flèches | stick gauche |
| Bouton gauche | PASSE (COURTE avec le gardien) | CHANGER | clic droit ou J | A |
| Gros bouton | TIR : maintenir, viser, relâcher (LONGUE avec le gardien) | INTERCEPTER, ou CHARGE avec l'intercepteur | clic gauche ou K | X ou RT, stick droit pour viser |
| Bouton du haut | SPRINT | SPRINT | Espace, Maj ou L | B ou RB |
| Portrait | pendant la rafale : piloter l'éclaireur, puis revenir au jeu | idem | E | Y |

Sur PC : Entrée pour jouer ou passer une scène, Échap ou P pour la pause, F pour le plein écran, M pour le son. Avec K, les touches de vol déplacent le viseur tant que la touche est tenue. Sur l'ordinateur qui lance `npm start`, ouvrir `http://localhost:8080`. L'affichage passe tout seul du tactile au clavier ou à la manette selon ce qui est utilisé.

Pendant qu'une de tes passes est en l'air, TIR reste disponible : relâche avant la réception pour une reprise de première intention.

## Cinématiques

Ouverture avec présentation des équipes, décompte, buts (ralentis, public, buteur), course des éclaireurs, but en or, fin de match. Le chronomètre est gelé pendant ces séquences ; un appui ou **Passer** les coupe. Le décompte de départ ne se passe pas.

## Vérifier

```bash
npm test                          # règles, passes, buts, courses, revanche (Node seul)
node tests/tactile.cjs            # vrais gestes à plusieurs doigts (demande Playwright)
```

## Menus

Fond sombre, filets dorés, petites capitales Cinzel, cartes ornées et parchemin. Quatre onglets : Jouer (choix du stade compris), Défis, Commandes, Réglages. On change d'onglet au doigt, avec A et E (Q et E en QWERTY), les flèches, ou LB et RB à la manette. Les défis se remplissent avec les matchs terminés et restent sur l'appareil. Tous les dessins sont du SVG écrit dans `src/menu.js`.

## Voltigeurs et engins

Tout est sculpté par le code, sans fichier 3D. Les corps, visages, gants, bottes et casques sont décrits en volume (distances signées) puis maillés (`src/sdf.js`, `src/craft.js`). Dix matières fines (cuir, toile, peau, métal, laque…) et les livrées sont peintes au chargement (`src/livery.js`). Capes et écharpes sont un vrai tissu simulé : l'air relatif, les virages, la pesanteur et le corps agissent sur chaque point (`src/cloth.js`). Au vent, les joues tremblent, les cheveux flottent, les yeux clignent et se plissent. Un modèle allégé remplace automatiquement les voltigeurs éloignés.

## Qualité d'image

Ultra ajoute : textures 2048 et relief creusé (parallaxe), ombres jusqu'à 6144, 130 000 touffes d'herbe, arbres trois fois plus fournis, public détaillé jusqu'à 60 m, feuilles mortes, occlusion et lumière volumétrique renforcées, image calculée plus grande que l'écran. Changer de niveau reconstruit le stade.

Trois niveaux pour tous, Bas, Moyen et Élevé, plus **Ultra** sur ordinateur (réservé aux cartes graphiques puissantes, comme une RTX 3080), choisis au premier lancement par une mesure de la carte graphique (bouton « Auto » du menu). En jeu, la définition baisse d'abord si la cadence passe sous 53 images/s, puis le niveau ; en dernier recours, l'affichage se cale sur 30 images/s régulières. Choisir un niveau à la main le verrouille, seule la définition s'ajuste encore. La densité du décor est fixée au lancement : recharge la page après avoir choisi un niveau plus élevé.

## Fichiers

- `src/sim.js` : règles, vol, ballon, intelligence artificielle (sans affichage, donc testable seul)
- `src/main.js` : chargement, caméra, interface, déroulement · `src/input.js` : multitouch · `src/audio.js` : sons synthétisés
- `src/world.js` : ciel, plaine, forêt, ruisseau · `src/stadium.js` : tribunes, six tours, buts, public · `src/pilots.js` : ailes, voltigeurs, ballon, vent
- `src/shadows.js` : deux cascades d'ombres (CSM), pénombre variable (PCSS), ombres de nuages
- `src/lut.js` : AgX et étalonnage cinéma dans une table 3D · `src/bake.js` : occlusion précalculée du stade · `src/crowd.js` : public détaillé de près, imposteurs au loin
- `src/textures.js` : matières calculées sur le GPU · `src/post.js` : halo en demi-résolution, rayons, netteté ; en Élevé, occlusion écran, ombres de contact et lumière volumétrique · `src/geo.js` : constructeur de géométrie
- `src/arena.js` : réglages de chaque stade · `src/celeste.js` : L'Arène Céleste · `src/lightvol.js` : éclairage global précalculé (occlusion des murs, un rebond) et projecteurs mobiles · `src/tower.js` : fenêtres des tours (escalier intérieur en « interior mapping », faisceaux de lumière)
- `src/cine.js` : enregistreur et réalisateur · `src/shots.js` : découpage des plans · `src/fx.js` : confettis et feux d'artifice
