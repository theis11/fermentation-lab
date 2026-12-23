# Design system

## Principes
Interface chaude et sobre, inspirée du thé, du lait et de la cuisine : fond brun très sombre, une couleur par culture, une information principale par carte. Depuis la phase 5, style pixel art « rétro doux » : angles droits, contours de 2 px, ombre portée dure de 4 px, pictogrammes dessinés pixel par pixel. Lecture d'un coup d'œil : « que dois-je faire maintenant ? ».

## Couleurs (jetons)
| Jeton | Sombre | Clair | Usage |
| --- | --- | --- | --- |
| bg | #14110d | #faf6ee | fond d'écran |
| surface | #1f1a14 | #ffffff | cartes |
| surface-2 | #2a231b | #f1eadc | pastilles, pistes de progression |
| border | #3a3025 | #e2d8c6 | contours |
| text | #f3ece0 | #231d14 | texte principal |
| muted | #a89c88 | #6f6454 | texte secondaire |
| kombucha | #c98a2b | #8f5e15 | accent kombucha, action principale |
| kefir | #6c8ebf | #496a9a | accent kéfir de lait |
| water-kefir | #b48fd6 | #7a4f9e | accent kéfir d'eau (phase 5) ; contraste AA vérifié par `tests/contrast.test.mjs` |
| yogurt | #5fa88b | #35745b | accent yaourt |
| danger | #db6a61 | #b2443b | retard, seuil dépassé |
| ok | #7fb069 | #467337 | estimation, état sain |
| on-accent | #1a1208 | #ffffff | texte sur bouton d'accent |

**Palette pixel art** : 16 couleurs au plus par thème (les 13 jetons ci-dessus et les séries 4 à 6 des graphiques ; en clair `surface` et `on-accent` sont tous deux blancs, soit 15). Aucune couleur n'est ajoutée : le style pixel art réutilise la palette de l'application, et `tests/pixelart.test.mjs` refuse plus de 16 couleurs. Les contrastes AA restent vérifiés par `tests/contrast.test.mjs`.

**Pictogrammes de culture** (phase 5, `CultureIcon` dans `src/ui.tsx`, pixel art 12 × 12 défini dans `src/pixelart.ts`, rendu en rectangles SVG nets) : feuille (kombucha), bouteille de lait (kéfir de lait), goutte (kéfir d'eau), bol (yaourt). Toujours à côté du nom écrit, jamais seuls ; décoratifs pour les lecteurs d'écran. Pastille de 38 px (fond surface-2, icône à la couleur de la culture) dans les cartes de lot, de l'hôtel de cultures et de la liste des ratés ; version 15 px en ligne dans les puces de filtre, les sous-titres et les sélecteurs. Contraste 3:1 vérifié par `tests/contrast.test.mjs`.

**Science (phase 5)** : la barre de rubriques passe à la ligne (Références, Actualités, Favoris, Guide pH, Calculs, Fiches). Étoile de favori 40 px, pleine quand l'élément est gardé (la forme change, pas seulement la couleur), à droite de chaque carte de référence ou d'article. Carte d'actualité : titre, revue et date, auteurs, pastille « Non vérifié », lien « Ouvrir sur PubMed ». Bouton « Rafraîchir » pleine largeur, icône qui tourne pendant l'actualisation (fixe si l'animation est réduite dans Android).

Dans Figma, seul le thème sombre est en variables (le forfait gratuit limite à un mode). Le thème clair est défini ici : implémenter en variables CSS, avec `prefers-color-scheme` et un réglage manuel.

## Typographie
Phase 5 : **Pixelify Sans** (400 et 700) pour tout le texte, **Press Start 2P** pour le titre d'écran (`h1`) et celui de l'écran d'accueil, nulle part ailleurs (illisible en petit). Polices embarquées dans `src/assets/fonts` (licence SIL OFL 1.1, textes de licence à côté), chargées par `@font-face` : aucune dépendance npm, aucun accès réseau. Liaisons de lettres (ligatures) désactivées. Titre d'écran 1,05 rem ; corps 1,06 rem ; légende 0,7-0,9 rem, tout en rem pour suivre la taille de police d'Android.

*Historique (phases 1 à 4) : Inter ou police système ; titre d'écran 30/Bold, titre de carte 16/Semi Bold, corps 13-14/Regular.*

## Mise en page
Écran 390 x 844. Grille de 4 px (`--px`) : espacements de 4, 8, 12, 16, 24. Rayon 0 partout (pastilles, boutons, champs). Contour 2 px (jeton border), 6 px à gauche des cartes de lot (couleur de la culture). Ombre dure `4px 4px 0` (jeton border) sur cartes et boutons ; le bouton enfoncé se décale de 2 px.

**Animations (phase 5)** : écran d'accueil 1,3 s (bocal qui saute par paliers, `steps()`), fermé d'un appui ; transition d'écran de 160 ms (fondu et glissement de 8 px par paliers). Sous « réduire les animations » (`prefers-reduced-motion`), il n'y a ni écran d'accueil animé, ni transition, ni rotation (le logo natif d'Android reste affiché une fraction de seconde, c'est le système qui le gère).

**Sons (phase 5)** : tous synthétisés par l'application (oscillateurs Web Audio, `src/sound.ts` et `src/audio.ts`) : aucun fichier audio, aucune licence, aucun accès réseau. Un écouteur unique choisit le son d'après l'élément touché : onglet et retour (deux notes), choix et cases (tic), bouton ordinaire (clic), bouton rouge (grave), bouton « + » (arpège). Des bulles (« bloup » : sinus dont la hauteur monte) accompagnent l'enregistrement d'un lot, d'une mesure ou d'une étape, et l'écran d'accueil ; un son grave signale un échec. Réglages › Sons : sons de l'interface, volume (0 à 100 %), bulles de fermentation en fond (désactivées par défaut, seulement pendant que l'application est visible). Niveau de crête plafonné (jamais de saturation, mesuré hors ligne), volume qui suit le volume multimédia d'Android. Aucun son n'est nécessaire pour comprendre l'interface : chaque action garde son texte et son retour visuel.

**Logo et icône** : bocal de kombucha 16 × 16 (grille `JAR_LOGO`), généré par `scripts/make-icons.py` à toutes les densités (mipmap, calque adaptatif 108 dp, calque monochrome Android 13, écran de lancement 288 dp, favicon, `docs/logo-512.png`). Couleurs de la palette sombre.

## Composants à construire
- Carte lot : pastille de couleur, titre, sous-titre, pastille d'état, barre de progression, ligne de mesures.
- Pastille d'état (texte + contour coloré) : « En retard » (danger), « Dans 2 h », « Prêt ».
- Barre d'onglets : Aujourd'hui, Lots, Science, Réglages (icônes Lucide).
- Tuile de mesure : libellé, valeur, couleur selon l'état.
- Graphique de mesures : courbe, zone cible ombrée, ligne de seuil pointillée, légende.
- Liste d'étapes avec point plein pour l'étape en cours.
- Boutons : principal (accent), secondaire (surface), icône seule.
- Bandeau d'alerte (permission de notification bloquée).

## Écrans
| N° | Écran | Statut maquette | Contenu |
| --- | --- | --- | --- |
| 1 | Aujourd'hui | dessiné | date, résumé (lots actifs, à contrôler), cartes triées par urgence, hôtel de cultures, bouton + |
| 2 | Détail du lot | dessiné | statut, tuiles pH / température / fin estimée, courbe pH, étapes, boutons « Ajouter une mesure » et photo ; en bas, exports de la fiche (PDF, Markdown en phase 5) ; kombucha continu (phase 5) : carte « Fermentation continue » avant la courbe (état du fût, volume, boutons « Prélever » et « Réapprovisionner » qui ouvrent chacun un court formulaire) |
| 3 | Nouveau lot | à dessiner | choix de la culture (4 grandes cartes depuis la phase 5), nom, volume, température prévue, démarrage ; kombucha : poids du SCOBY, thé, sucre ; kéfir : grains en g et lait en mL ; kéfir d'eau : grains et sucre en g ; yaourt : température et durée |
| 4 | Ajouter une mesure | à dessiner | pH, température, note, photo, date et heure ; clavier numérique ; avertissement si pH sous le seuil |
| 5 | Lots | à dessiner | liste des lots actifs et archivés, filtre par culture, recherche, accès à l'archive des lots ratés |
| 6 | Comparer | à dessiner | 2 à 6 lots alignés par jour, courbes superposées |
| 7 | Hôtel de cultures | à dessiner | SCOBY, grains de kéfir, rappel de nourrissage, historique |
| 8 | Science | à dessiner | liste de références vérifiées, filtre par thème, fiche avec résumé, limites, lien |
| 9 | Réglages | à dessiner | notifications (permission, heure calme, avance du rappel), seuils de pH, unités, thème, export et import JSON ; export pour Training Lab (phase 5) |
| 10 | Recettes (phase 5) | à dessiner | depuis Lots (icône signet) : liste avec bouton « Démarrer » (un geste) ; fiche : version actuelle, démarrer, modifier (crée la version suivante), retirer, historique des versions (ce qui change, différences, bilan par version), lots de la recette ; éditeur ; en tête de Nouveau lot : « Depuis une recette » |
| 11 | Stock (phase 5) | à dessiner | depuis Recettes (lien « Stock ») : ingrédients avec quantité, seuil et pastille de niveau (OK, Stock bas, Épuisé) ; ajout (nom, usage relié, unité, seuil, paquet, quantité de départ) ; fiche : quantité, Achat / Perte / Inventaire, historique des mouvements (lien vers le lot), modifier, retirer |
| 12 | Courses (phase 5) | à dessiner | depuis Recettes, Stock ou Aujourd'hui (ligne « Courses · n ingrédients à racheter » si un seuil est franchi) : lignes calculées (quantité ou paquets, stock, lots prévus, seuil) avec « J'ai acheté » ; lots prévus par recette (− / +, non enregistrés) ; liste libre à cocher ; partager la liste en texte |

## États à prévoir pour chaque écran
Vide (aucun lot), chargement, erreur, permission refusée, hors plage de mesure.
