# Fermentation Lab : consignes pour Claude Code

Application Android de suivi de fermentations (kombucha, kéfir de lait, yaourt). Locale, sans serveur, sans compte, sans IA à l'exécution.

## À lire avant de coder
`docs/README.md`, puis `docs/design-system.md`, `docs/modele-donnees.md`, `docs/science.md` et le fichier de la phase demandée dans `docs/roadmap/`.

## Rôles
Le chef de projet (Claude dans claude.ai) écrit la roadmap, les prompts et fait les revues. Toi, tu codes une phase à la fois, sur sa branche.

## Règles
- Une branche par phase (`phase-N`). Ne jamais pousser sur la branche d'une autre phase. Ouvrir une pull request, ne pas fusionner sans validation.
- Ne coder que la phase demandée. Une idée hors périmètre va dans la description de la pull request, pas dans le code.
- Aucune dépendance ajoutée sans justification écrite dans la pull request.
- Données : IndexedDB uniquement. Jamais localStorage pour les données.
- Notifications : occurrences datées, identifiants déterministes (`src/reminders.ts`), pas de répétition du plugin. Après tout ajout de plugin : `npx cap sync android`.
- Logique métier en fonctions pures dans `src/*.ts`, testées dans `tests/*.test.mjs` (`npm test`).
- Textes de l'interface en français. Couleurs via les variables CSS du thème, jamais en dur.
- Seuils de pH et durées : valeurs par défaut modifiables, jamais présentées comme conseil médical.
- Ne pas copier de code de FermPal (GPL-3.0) ni de Kéfir Control (AGPL-3.0) : idées seulement.
- Ne jamais committer de clé de signature, de keystore ni de secret.

## Avant de dire « terminé »
`npm run build` et `npm test` passent ; le workflow GitHub Actions est vert ; les critères d'acceptation de la phase sont cochés un par un dans la pull request, avec la preuve (test ou manipulation).
Ce qui n'a pas pu être vérifié (téléphone, notifications) est listé comme tel, pas déclaré réussi.

## Maquettes
Figma : https://www.figma.com/design/AOAdB5GvolXBJWc3przvQx (écrans 1 et 2). Les autres écrans sont décrits dans `docs/design-system.md`.
