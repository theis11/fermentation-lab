Lis `CLAUDE.md`, `docs/README.md`, `docs/design-system.md`, `docs/modele-donnees.md` et `docs/roadmap/phase-2.md`.
Pré-requis : la pull request de la phase 1 est fusionnée. Crée la branche `phase-2` depuis elle.

Mission : réaliser la phase 2 (analyse, estimation, sauvegarde).

Ordre conseillé, un commit par point :
1. Export et import JSON versionnés (`{format: "fermentation-lab", version: 1}`), avec validation et message d'erreur clair ; export CSV des mesures.
2. Estimation de fin par jours cinétiques (`src/estimate.ts`, fonction pure, Q10 modifiable), affichée comme fourchette « indicative ». Tests avec températures constantes et variables.
3. Courbe température en plus du pH, zone cible, légende.
4. Comparaison de 2 à 6 lots alignés par jour.
5. Durée idéale suggérée d'après les lots passés (au moins 3 lots terminés de la même culture, sinon rien).
6. Hôtel de cultures : SCOBY, grains de kéfir, rappel de nourrissage, historique.
7. Archive des lots ratés avec note et raison.
8. Saisie rapide en une ligne (« pH 3,4 temp 24 ») : analyseur pur et testé.
9. Photos par lot avec miniatures (stockage IndexedDB en Blob, pas en base64).
10. Calendrier d'historique.

Contraintes : voir `CLAUDE.md`. Justifie toute dépendance de graphique ; préfère le SVG maison.
Livraison : comme la phase 1, avec preuves des critères de `phase-2.md`.
