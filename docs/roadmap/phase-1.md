# Phase 1 : cœur de l'application (lots, journal, rappels)

Objectif : suivre un lot de bout en bout, avec notifications.

Livrables
- Stockage IndexedDB, migrations, journal d'événements (`modele-donnees.md`).
- Écran Aujourd'hui (maquette 1), écran Nouveau lot, écran Détail (version sans courbe), écran Ajouter une mesure.
- Profils par défaut : kombucha (7 à 10 jours), kéfir de lait (environ 24 h), yaourt (environ 4 à 6 h à 42 °C). Profil copié dans le lot au démarrage.
- Statuts calculés par une fonction pure et testés.
- Rappels : fin d'étape, 2 h avant la fin, contrôle en retard. Identifiants déterministes ; reprogrammation à chaque modification.
- Actions dans la notification : « Fait » et « Reporter ».
- Note de pellicule et poids du SCOBY dans le lot kombucha.
- Écran vide, états d'erreur, bandeau de permission.

Critères d'acceptation
- [ ] Créer un lot de chaque culture, voir son statut évoluer avec l'heure simulée.
- [ ] Modifier la date de démarrage remplace les rappels (aucun doublon).
- [ ] Redémarrer le téléphone : les rappels futurs existent encore (vérifier sur Samsung).
- [ ] Tests unitaires : statuts, dates de rappels, migration de base.
