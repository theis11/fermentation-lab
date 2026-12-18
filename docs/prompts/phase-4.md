Lis `CLAUDE.md`, `docs/README.md` et `docs/roadmap/phase-4.md`.
Pré-requis : phase 3 fusionnée ; branche `phase-4`.

Mission : finition et APK signé.
1. Sauvegarde automatique quotidienne, écriture en deux fichiers alternés avec numéro de séquence, restauration testée.
2. Export PDF d'un lot.
3. Accessibilité : contrastes, tailles de police système, TalkBack sur Aujourd'hui, Détail et Nouveau lot.
4. Performance : démarrage à froid et liste de 200 lots (jeu de données de test généré par script).
5. Icône adaptative, écran de lancement, relecture de tous les textes en français.
6. Signature : configuration Gradle lisant la clé depuis des secrets GitHub ; workflow de release manuel. Ne commit jamais la clé. Explique-moi comment créer la clé et où la sauvegarder.
7. `CHANGELOG.md` et guide d'installation.

Livraison : comme les phases précédentes, plus la procédure de mise à jour par-dessus une installation existante.
