# Phase 0 : socle (en place sur la branche phase-0)

Objectif : prouver que le projet compile en APK et que les notifications arrivent sur le Samsung.

Livrables
- Projet Vite + React + TypeScript + Capacitor 8, identifiant `app.fermentationlab.mobile`.
- Thème (jetons de `design-system.md`), écran de démonstration.
- Bouton « Tester une notification dans 1 minute ».
- Workflow GitHub Actions qui publie `app-debug.apk`.

Critères d'acceptation
- [ ] L'APK s'installe sur le Samsung (installation hors Play Store).
- [ ] La notification arrive application fermée, après acceptation de la permission.
- [ ] Mesurer le retard de la notification avec l'optimisation de batterie active, puis désactivée pour l'application. Noter les résultats dans le dépôt.
- [ ] Bandeau visible si la permission est bloquée.
- [ ] `npm test` et le workflow passent.

À faire en plus
- Thème clair, réglage manuel du thème.
- Remplacer l'icône par défaut ; nom affiché « Fermentation Lab ».
