Lis `CLAUDE.md`, `docs/README.md`, `docs/design-system.md`, `docs/modele-donnees.md` et `docs/roadmap/phase-1.md`.

Mission : réaliser la phase 1 (lots, journal de mesures, statuts, rappels).

Point de départ : la branche `phase-1` contient déjà une première version (stockage, statuts, rappels, trois écrans, 7 tests). Relis-la d'abord et dis-moi ce que tu gardes, ce que tu réécris et pourquoi, avant de modifier quoi que ce soit.

Reste à faire, d'après `docs/roadmap/phase-1.md` :
1. Kombucha : champs note de pellicule et poids du SCOBY dans le lot et dans la mesure.
2. Écran « Ajouter une mesure » séparé, clavier numérique, avertissement avant enregistrement si le pH dépasse le seuil du produit.
3. États vides, erreurs de lecture de la base, bandeau de permission avec distinction « pas encore demandée » / « bloquée dans les réglages ».
4. Rappels : régler l'avance (2 h par défaut) dans les réglages ; reprogrammer tous les rappels au lancement de l'application (utile après redémarrage du téléphone).
5. Migration de base testée (version 1 vers 2 fictive) et tests des cas limites (lot sans mesure, mesures dans le désordre, date de démarrage modifiée).
6. Thème clair et réglage manuel du thème.
7. Écran Lots : liste complète (actifs et archivés), filtre par culture.

Contraintes : voir `CLAUDE.md`. Ne touche pas à la phase 2.

Livraison : branche `phase-1`, pull request, `npm run build` et `npm test` verts, workflow vert. Dans la description : tableau des critères d'acceptation de `phase-1.md` avec preuve pour chacun, et liste de ce qui n'a pas pu être testé sur téléphone.
