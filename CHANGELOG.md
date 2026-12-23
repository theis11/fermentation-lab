# Journal des versions

Format : une section par version, la plus récente en haut. Le numéro suit `package.json` (majeur.mineur.correctif) ; Android exige qu'il augmente à chaque mise à jour.

## 1.1.0 (2026-12-23)

### Ajouté
- **Recettes avec versions** : quantités, température, durée cible et déroulé ; chaque modification crée une version, chaque lot retient la sienne ; historique avec différences et bilan par version ; démarrage d’un lot en un geste (fiche de la recette, liste des recettes ou en tête de « Nouveau lot ») ; « Enregistrer comme recette » depuis un lot. Recettes incluses dans les sauvegardes.
- **Stock d’ingrédients** : quantité calculée à partir des mouvements (achat, perte, inventaire), seuil d’alerte, contenance d’un paquet. Le thé, le sucre et le lait reliés à un usage sont décomptés au démarrage de chaque lot.
- **Liste de courses** : ce qu’il faut racheter pour repasser au-dessus des seuils et couvrir les lots prévus (par recette), arrondi au paquet ; « J’ai acheté » enregistre l’achat ; liste libre à cocher ; partage en texte. Ligne « Courses » sur Aujourd’hui quand un seuil est franchi. Stock et liste inclus dans les sauvegardes.
- **Kéfir d’eau** : quatrième culture. Nouveau lot (grains, sucre, volume), durée par défaut 24 à 72 h à 22 °C, seconde fermentation en bouteille, recettes, calculateur, guide pH, fiches pratiques, grains dans l’hôtel de cultures, sucre décompté du stock. Aucun seuil de pH par défaut : les sources lues n’en donnent pas.
- **Fiche de production en Markdown** : « Exporter la fiche en Markdown » dans le détail d’un lot. Texte lisible tel quel ou dans une application de notes : en-tête de métadonnées, résumé et paramètres (identiques à la fiche PDF), recette et version, culture utilisée, ingrédients sortis du stock, tableau des mesures, journal.
- **Kombucha continu** : case « Fermentation continue » (nouveau lot, recettes) pour un fût à robinet. Carte « Fermentation continue » dans le détail : volume dans le fût, prélèvements et réapprovisionnements (thé sucré, sucre et thé décomptés du stock), indication « prélèvement possible » d’après le pH mesuré depuis le dernier ajout (seuil 4,2 par défaut, modifiable). Journal, calendrier et fiches PDF et Markdown les reprennent.
- **Échange avec Training Lab** : Réglages › « Exporter pour Training Lab ». Fichier JSON versionné (format `fermentation-lab-training-lab`, version 1) avec les lots et les volumes rendus disponibles, datés au jour local, en mL. Il ne contient ni quantité bue, ni calories, ni sucre restant. Documentation, schéma et exemple dans `docs/echange-training-lab.md`.
- **Science › Actualités** : bouton « Rafraîchir » qui cherche les titres les plus récents sur PubMed, par thème (kombucha, kéfir, yaourt, aliments fermentés). Sur demande seulement ; titres non relus, marqués « Non vérifié » ; dernière liste lisible hors ligne.
- **Science › Favoris** : étoile sur les références et sur les articles d’actualité, rubrique « Favoris » pour les retrouver. Inclus dans la sauvegarde JSON.

- **Interface pixel art « rétro doux »** : angles droits, contours de 2 px, ombres dures, espacements sur une grille de 4 px, palette de 16 couleurs au plus (celle de l’application, rien d’ajouté). Polices Pixelify Sans (texte) et Press Start 2P (titre d’écran) embarquées, licence OFL, sans dépendance ni réseau.
- **Logo et icône** en pixel art (bocal de kombucha) : icône classique, ronde, adaptative et monochrome à toutes les densités, écran de lancement Android, favicon. Régénérables avec `scripts/make-icons.py`.
- **Écran d’accueil animé** (1,3 s, fermé d’un appui) et **transitions** légères (160 ms) entre les écrans, désactivés quand le système demande de réduire les animations.

- **Sons** : petits sons quand on touche les boutons, onglets et choix, bulles quand un lot, une mesure ou une étape est enregistré et à l’ouverture, son grave en cas d’échec. Option « Bulles de fermentation en fond » (désactivée par défaut). Réglages › Sons : activer, volume. Sons générés par l’application, sans fichier audio.

### Amélioré
- **Pictogrammes de culture** redessinés en pixel art (feuille, bouteille, goutte, bol), toujours à côté du nom.
- **Pictogrammes de culture** (première version, icônes Lucide) : feuille (kombucha), bouteille de lait (kéfir de lait), goutte (kéfir d’eau), bol (yaourt) sur les cartes de lot (Aujourd’hui, Lots, ratés), les filtres, le choix de la culture (grille 2 × 2), les recettes, le détail d’un lot et l’hôtel de cultures.
- **Lots** : les quatre raccourcis (Recettes, Calendrier, Lots ratés, Comparer) ont maintenant un nom visible au lieu d’icônes seules.
- **Aujourd’hui** : le titre « À faire maintenant » ne s’affiche que s’il y a vraiment un lot à contrôler (sinon « En cours ») ; l’état d’un lot passe sous son nom quand la place manque.
- **Accessibilité** : calendrier sans rôle de grille incorrect, dates lues en français (« lundi 30 novembre »), jours hors mois lisibles ; sélection des lots à comparer annoncée correctement ; boutons secondaires de Réglages visibles ; plus de débordement à 200 % de police dans le calendrier et la sauvegarde automatique.
- La carte Photos d’un lot reprend la couleur de sa culture ; boutons secondaires de même fond partout.
- Filtres par culture (Lots, lots ratés, bibliothèque) : les puces passent à la ligne au lieu de sortir de l’écran.

## 1.0.0 (2026-12-18)

Première version signée, installable et mise à jour par-dessus elle-même sans perte de données.

### Ajouté
- **Sauvegarde automatique quotidienne** : à l'ouverture, une copie de toutes les données (sans les photos) est écrite en alternance dans deux fichiers numérotés. Une écriture interrompue laisse l'autre fichier intact ; une application vidée (après réinstallation) n'écrase jamais une sauvegarde plus complète. Réglages › Sauvegarde automatique : sauvegarder maintenant, restaurer la dernière.
- **Fiche PDF d'un lot** : résumé, paramètres, courbe pH et température, mesures, journal, six dernières photos, mention « pas un avis médical ». Bouton « Exporter la fiche en PDF » dans le détail d'un lot.
- **Icône** (bocal) adaptative, avec couche monochrome pour les icônes thématiques d'Android 13 et plus, et **écran de lancement** sombre.
- Script `scripts/seed.mjs` : jeu de test de 200 lots pour mesurer les performances.

### Amélioré
- **Accessibilité** : contrastes du thème clair conformes WCAG AA (4,5:1) ; la taille de police choisie dans Android s'applique à l'application (jusqu'à 200 %) ; TalkBack sur Aujourd'hui, Détail et Nouveau lot (titre annoncé à chaque écran, courbe décrite en clair, avancement des lots lu, alerte « trop fermenté » utilisable).
- **Démarrage** plus léger : l'onglet Science et le générateur PDF se chargent à la demande.
- Textes relus : noms par défaut en « n° 1 » au lieu de « #1 », quelques formulations.

### Technique
- APK release signé par un workflow GitHub manuel ; la clé vient des secrets du dépôt (`docs/signature.md`).
- Version et numéro de version Android tirés de `package.json`.

### À savoir
- Passer de l'APK de test (phases 1 à 3) à cette version signée impose **une désinstallation** : voir `docs/installation.md`, section « Passer de l'APK de test à la version signée ». Les photos ne font pas partie des sauvegardes.

## Versions de test (non signées)

Les APK de debug des phases 0 à 3 n'avaient pas de numéro de version public (versionCode 1) :

- **Phase 3** : onglet Science (14 références, filtres, fiches), guide pH par culture, calculateurs d'ingrédients et de seconde fermentation, fiches pratiques hors ligne.
- **Phase 2** : courbes, estimation de fin selon la température, comparaison de lots, durée suggérée, kéfir continu, hôtel de cultures, archive des ratés, saisie rapide, calendrier, photos, export et import JSON, export CSV, alerte « trop fermenté ».
- **Phase 1** : lots, statuts, journal de mesures, rappels datés avec actions « Fait » et « Reporter », écrans Aujourd'hui, Lots, Nouveau lot, Détail, thème clair et sombre.
- **Phase 0** : socle Capacitor, thème, notification de test.
