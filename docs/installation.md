# Installer et mettre à jour Fermentation Lab

Fermentation Lab n'est pas sur le Play Store : on installe directement le fichier APK. Ce guide est écrit pour un téléphone Samsung (One UI) ; les noms de menus peuvent légèrement varier selon la version d'Android.

## Où trouver l'APK

- **Version signée (à utiliser au quotidien)** : page **Releases** du dépôt GitHub, fichier `fermentation-lab-<version>.apk`. Elle est produite par le workflow « Release signée (manuelle) » (voir `docs/signature.md`) ; la release est d'abord un brouillon, à publier depuis GitHub.
- **Version de test** : onglet **Actions** › dernière exécution verte de « Vérifications et APK » › artefact `fermentation-lab-debug` (un fichier zip qui contient `app-debug.apk`). Elle est signée avec une clé différente à chaque construction : **ne l'installe pas par-dessus la version signée**.

À côté de l'APK signé, le fichier `.sha256` donne son empreinte, pour vérifier que le téléchargement n'est pas abîmé.

## Première installation

1. Sur le téléphone, ouvre la page de la release dans le navigateur et touche `fermentation-lab-<version>.apk` pour le télécharger.
2. Ouvre le fichier (notification de téléchargement, ou application **Mes fichiers › Téléchargements**).
3. La première fois, Android bloque l'installation : touche **Paramètres**, active **Autoriser depuis cette source** pour l'application qui ouvre le fichier (navigateur ou Mes fichiers), puis reviens en arrière.
4. Touche **Installer**. Si Play Protect affiche un avertissement sur une application inconnue, choisis **Plus de détails › Installer quand même**.
5. Ouvre Fermentation Lab, puis :
   - accepte les **notifications** (sinon aucun rappel) ;
   - dans **Réglages › Rappels**, si l'application signale que les alarmes exactes ne sont pas autorisées, touche **Autoriser les alarmes exactes** ;
   - recommandé : **Paramètres Android › Applications › Fermentation Lab › Batterie › Non restreinte**, pour que One UI ne retarde pas les rappels.
6. Dans **Réglages › Sauvegarde automatique**, la ligne **Emplacement** indique où vont les copies quotidiennes. Si elle indique `Documents/FermentationLab`, les fichiers restent sur le téléphone même après une désinstallation.

## Mettre à jour (version signée par-dessus version signée)

C'est le cas normal, à partir de la version 1.0.0. Les données sont conservées : Android garde la base de l'application, les photos et les réglages quand la nouvelle version a **la même signature** et un **numéro de version plus grand**.

1. Par précaution : **Réglages › Sauvegarde › Exporter (JSON)**, et range le fichier hors du téléphone (Drive, e-mail à toi-même). Les sauvegardes automatiques existent aussi, mais une copie hors du téléphone protège en cas de perte de l'appareil.
2. Télécharge le nouvel APK depuis la page Releases.
3. Ouvre-le et touche **Mettre à jour** (et non « Installer » : si Android propose d'installer une application séparée ou refuse, voir « En cas de problème »).
4. Ouvre l'application une fois : elle vérifie sa base, reprogramme tous les rappels et écrit une sauvegarde automatique si celle du jour manque.
5. Vérifie dans **Lots** que tes lots sont là, et dans **Réglages** que le numéro de la dernière sauvegarde automatique a continué (n° suivant).

Ne désinstalle **jamais** l'application pour mettre à jour : la désinstallation efface la base et les photos.

## Passer de l'APK de test à la version signée (une seule fois)

L'APK de test des phases 1 à 3 est signé avec une clé de test. Android refuse d'installer la version signée par-dessus (« Application non installée » ou « conflit avec un package existant »). Il faut donc désinstaller, ce qui efface les données de l'application : elles passent par une sauvegarde.

**Ce qui est conservé** : lots, mesures, journal, hôtel de cultures, réglages. **Ce qui est perdu** : les **photos** (elles ne font pas partie des sauvegardes). Si certaines comptent, enregistre-les avant (capture d'écran depuis la visionneuse de photos du lot, ou fiche PDF du lot, qui contient les six dernières photos).

1. Dans l'APK de test : **Réglages › Sauvegarde › Exporter (JSON)**. Choisis **Enregistrer dans Mes fichiers** (ou Drive) dans la feuille de partage. Note le nom du fichier, par exemple `fermentation-lab-2026-12-18.json`.
2. Vérifie que le fichier existe bien (Mes fichiers › Téléchargements, ou Drive). Ne passe pas à l'étape suivante sans ce fichier.
3. Désinstalle l'APK de test : appui long sur l'icône › **Désinstaller**.
4. Installe la version signée (section « Première installation »).
5. Dans la version signée : **Réglages › Sauvegarde › Importer une sauvegarde**, choisis le fichier de l'étape 1. Le message indique le nombre de lots et d'événements ajoutés.
6. Contrôle **Lots** et **Aujourd'hui**. Les rappels des lots en cours sont reprogrammés à l'import.

Si tu as oublié l'export : les fichiers `fermentation-lab-auto-a.json` et `fermentation-lab-auto-b.json` du dossier **Documents/FermentationLab** (si c'était l'emplacement affiché) sont des sauvegardes complètes. Importe le plus récent avec **Importer une sauvegarde** (le sélecteur de fichiers d'Android permet d'aller dans Documents). Le bouton « Restaurer la dernière sauvegarde automatique » peut ne pas les voir, car sur Android 11 et plus une application réinstallée ne peut pas relire directement les fichiers créés par l'installation précédente.

## Restaurer après une perte de données

- **Réglages › Sauvegarde automatique › Restaurer la dernière sauvegarde automatique** : ajoute depuis la meilleure des deux copies tout ce qui manque. Rien n'est effacé ni écrasé.
- Si l'application est vide (réinstallation, nouveau téléphone), la sauvegarde automatique se met en pause pour ne pas écraser les copies plus complètes ; restaure d'abord, ou touche « Sauvegarder maintenant » si repartir de zéro est voulu.
- Sinon : **Importer une sauvegarde** avec un export JSON ou un fichier `fermentation-lab-auto-*.json`.

## En cas de problème

| Message | Cause probable | Que faire |
| --- | --- | --- |
| « Application non installée » ou « conflit avec un package existant » | L'application installée a une autre signature (APK de test, ou version signée avec une autre clé). | Procédure « Passer de l'APK de test à la version signée ». Si les deux sont des versions signées, vérifie l'empreinte du certificat dans le résumé du workflow : elle doit être identique. |
| « Application non installée » sans autre détail, en mettant à jour | Le nouvel APK a un numéro de version plus petit ou égal (rétrogradation). | Installe la version la plus récente. Android refuse de revenir en arrière sans désinstaller. |
| « Fichier d'analyse syntaxique » / « problème lors de l'analyse du package » | Téléchargement incomplet, ou zip de l'artefact ouvert au lieu de l'APK. | Retélécharge ; pour un artefact, extrais d'abord l'APK du zip. Compare l'empreinte SHA-256. |
| Aucun rappel | Notifications ou alarmes exactes refusées, optimisation de batterie. | **Réglages › Rappels › Tester une notification dans 1 minute**, et section « Première installation », étape 5. |
