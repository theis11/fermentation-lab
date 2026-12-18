# Performance

## Jeu de données de test

```bash
node scripts/seed.mjs 200
```

Le script écrit `fermentation-lab-test-200-lots.json` : 200 lots (20 en cours, 180 archivés sur deux ans, dont quelques ratés), de 3 à 8 mesures chacun, environ 1 460 événements. Les données sont reproductibles (générateur pseudo-aléatoire à graine fixe, `src/seed.ts`, testé dans `tests/seed.test.mjs`).

Pour l'essayer sur le téléphone : copier le fichier dans Téléchargements, puis Réglages › Importer une sauvegarde. Attention : l'import ajoute ces 200 lots à tes données réelles, et aucun lot ne peut être supprimé. À faire seulement sur une installation de test.

## Mesures (navigateur, phase 4)

Chromium sans cache, processeur ralenti ×4 pour approcher un téléphone de milieu de gamme, 390 × 844 px, médiane de 5 essais, base IndexedDB contenant les 200 lots.

| Mesure | Résultat |
| --- | --- |
| Démarrage à froid jusqu'à l'affichage des cartes d'Aujourd'hui | ≈ 335 ms |
| Ouverture de l'onglet Lots (200 cartes rendues) | ≈ 160 ms |
| Changement de filtre de culture | ≈ 200 ms |

Le JavaScript chargé au démarrage passe de 391 à 347 ko (109 ko compressé) : l'onglet Science et le générateur PDF sont chargés à la demande, depuis l'APK (aucun accès réseau).

Pistes écartées : la liste virtualisée et `content-visibility` n'apportent pas de gain mesurable à 200 lots ; elles compliqueraient le défilement et TalkBack.

Ces chiffres ne remplacent pas une mesure sur le Samsung : la WebView Android et le démarrage natif de Capacitor ajoutent leur propre délai.
