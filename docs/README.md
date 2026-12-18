# Fermentation Lab : dossier développeur

Application Android (APK Samsung) de suivi de fermentations : kombucha, kéfir de lait, yaourt.
Données locales, aucun serveur, aucun compte, aucune IA à l'exécution.

## Ordre de lecture
1. `design-system.md` : couleurs, typographie, composants, liste des écrans (maquettes Figma).
2. `modele-donnees.md` : entités, états d'un lot, règles de calcul, stockage.
3. `roadmap/phase-0.md` à `roadmap/phase-5.md` : une phase = un lot de travail, avec livrables et critères d'acceptation.
4. `science.md` : règles d'affichage des références scientifiques.

## Stack (déjà en place sur la branche phase-0)
React 19, TypeScript, Vite, Lucide, Capacitor 8, `@capacitor/local-notifications`. JDK 21, Android SDK 36, Node 24.
APK de debug produit par `.github/workflows/android.yml`.

## Règles de travail
- Une branche par phase (`phase-1`, `phase-2`...), validation avant fusion.
- Aucune dépendance ajoutée sans justification écrite dans la pull request.
- Stockage : IndexedDB. Jamais le localStorage pour les données (limité à environ 5 Mo, effaçable).
- Notifications : occurrences datées, identifiants déterministes, pas de répétition du plugin (bug connu sur Android).
- Après tout ajout de plugin Capacitor : `npx cap sync android`.
- Les seuils de pH et les durées sont des valeurs par défaut modifiables, jamais des conseils médicaux.
- Les projets GitHub similaires (FermPal GPL-3.0, Kéfir Control AGPL-3.0) servent d'inspiration : ne pas copier leur code.
- Maquettes : https://www.figma.com/design/AOAdB5GvolXBJWc3przvQx (écrans 1 et 2 dessinés ; les autres sont décrits dans `design-system.md`).
