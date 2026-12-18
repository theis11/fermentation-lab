# Phase 2 : analyse, estimation, sauvegarde (application utilisable au quotidien)

Livrables
- Courbes pH et température avec zone cible et seuil (maquette 2).
- Estimation de fin pondérée par la température (fourchette, étiquetée indicative).
- Comparaison de 2 à 6 lots alignés par jour.
- Durée idéale suggérée d'après les lots passés ; mode sans limite pour le kéfir continu.
- Hôtel de cultures : SCOBY, grains de kéfir, rappel de nourrissage.
- Archive des lots ratés avec note et raison.
- Saisie rapide en une ligne (par exemple « pH 3,4 temp 24 »).
- Calendrier d'historique.
- Photos par lot (miniatures, stockage local).
- Export et import JSON ; export CSV.
- Alerte « lot trop fermenté » quand le dernier pH passe sous le seuil du produit.

Critères d'acceptation
- [ ] Une mesure ajoutée met à jour courbe, statut et estimation.
- [ ] Un export puis un import dans une installation vide redonne les mêmes lots.
- [ ] Les photos ne ralentissent pas la liste (miniatures).
- [ ] Tests : estimation, alignement par jour, import/export.
