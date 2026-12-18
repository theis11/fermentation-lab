# Signature de l'APK

Android n'installe une mise à jour que si elle est signée avec **la même clé** que la version installée. Cette clé est donc précieuse : la perdre, c'est ne plus jamais pouvoir mettre l'application à jour sans la désinstaller (donc sans passer par un export et un import des données).

La clé ne va **jamais** dans le dépôt. `.gitignore` refuse déjà les fichiers `*.jks` et `*.keystore`.

## 1. Créer la clé (une seule fois)

Sur ton ordinateur, avec Java installé (la commande `keytool` est fournie avec Java ; Android Studio en contient une copie) :

```bash
keytool -genkeypair -v -keystore fermentation-lab-release.jks -storetype PKCS12 -alias fermentation-lab -keyalg RSA -keysize 4096 -validity 10000
```

- La commande demande un **mot de passe** : choisis-en un long (générateur du gestionnaire de mots de passe). Avec le format PKCS12, le mot de passe de la clé est le même que celui du fichier.
- Elle demande ensuite ton nom, ville, pays : ces informations sont visibles dans le certificat de l'APK. Tu peux te contenter de ton prénom ou d'un pseudonyme.
- `-validity 10000` : environ 27 ans de validité.

## 2. Sauvegarder la clé (avant toute autre chose)

Garde **deux copies**, dans deux endroits différents :

1. dans ton **gestionnaire de mots de passe** (Bitwarden, 1Password, KeePass…) : une entrée « Fermentation Lab, clé de signature » avec le fichier `.jks` en pièce jointe, le mot de passe et l'alias `fermentation-lab` ;
2. une copie **hors ligne** : clé USB rangée chez toi, ou fichier sur un stockage chiffré.

Ne l'envoie pas par e-mail ni dans un dossier partagé non chiffré. Une fois les secrets GitHub créés (étape 3), le fichier peut être supprimé de ton dossier de travail : GitHub ne permet pas de relire un secret, il faut donc impérativement garder ces copies.

## 3. Donner la clé à GitHub (secrets du dépôt)

Encoder le fichier en texte (base64), sur une seule ligne :

```bash
base64 -w 0 fermentation-lab-release.jks > fermentation-lab-release.b64
```

Sur macOS : `base64 -i fermentation-lab-release.jks -o fermentation-lab-release.b64`.
Sous Windows (PowerShell) : `[Convert]::ToBase64String([IO.File]::ReadAllBytes("fermentation-lab-release.jks")) | Set-Content fermentation-lab-release.b64`.

Puis sur GitHub : dépôt › **Settings › Secrets and variables › Actions › New repository secret**, quatre secrets :

| Nom du secret | Valeur |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | tout le contenu de `fermentation-lab-release.b64` |
| `ANDROID_KEYSTORE_PASSWORD` | le mot de passe choisi à l'étape 1 |
| `ANDROID_KEY_ALIAS` | `fermentation-lab` |
| `ANDROID_KEY_PASSWORD` | le même mot de passe |

Supprime ensuite `fermentation-lab-release.b64` de ton ordinateur.

## 4. Produire l'APK signé

Onglet **Actions › Release signée (manuelle) › Run workflow** (branche `phase-0`). Le workflow :

1. refuse de démarrer si un secret manque ;
2. lance les tests, construit l'application, décode la clé dans un fichier temporaire du serveur de GitHub ;
3. construit `fermentation-lab-<version>.apk`, vérifie sa signature avec `apksigner`, calcule son empreinte SHA-256 ;
4. efface la clé du serveur, publie l'APK comme artefact de l'exécution et, si la case est cochée, crée un **brouillon** de release GitHub (à publier toi-même) avec les notes du `CHANGELOG.md`.

Le résumé de l'exécution affiche l'empreinte du certificat : elle doit rester la même d'une version à l'autre.

## Comment c'est branché

`android/app/build.gradle` lit quatre variables d'environnement (`FL_KEYSTORE_PATH`, `FL_KEYSTORE_PASSWORD`, `FL_KEY_ALIAS`, `FL_KEY_PASSWORD`). Sans elles, l'APK release n'est pas signé : aucune clé par défaut n'existe. La version (`versionName`) et le numéro de version (`versionCode` = majeur × 10000 + mineur × 100 + correctif) viennent de `package.json` : pour une nouvelle version, on change seulement `package.json` et le `CHANGELOG.md`.

Le workflow habituel « Vérifications et APK » construit aussi un APK release avec une clé jetable créée sur le serveur, pour vérifier à chaque push que cette configuration fonctionne.
