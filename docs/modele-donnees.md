# Modèle de données

Stockage IndexedDB, base `fermentation-lab`, versionnée (migrations dans `src/migrations.ts` ; v1 : lots et journal ; v2 : réglages, `params` et `archived` des lots ; v3 : hôtel de cultures `cultures` et `cultureEvents` ; v4 : photos `photos` (image réduite, Blob JPEG ≤ 1600 px) et `thumbs` (miniature ≤ 320 px, index `lotAt` = [lotId, at]), jamais en base64 ; v5 : recettes `recipes` et `recipeVersions` (index `recipeId`) ; v6 : stock `ingredients`, `stockMoves` (index `ingredientId`) et liste de courses `shopping`). Journal d'événements en ajout seul : l'état d'un lot est dérivé des événements et de l'heure.

## Entités
- **Culture** : id, type (scoby, grains-kefir, starter-yaourt), nom, origine, créée le, notes. Implémentée en phase 2 (`CultureStock`) avec l'intervalle de nourrissage et l'indicateur « retirée » ; son historique (création, nourrissage, pesée, note, retrait) est dans `cultureEvents`. Rappel de nourrissage : identifiant déterministe `culture:<id>:feed`.
- **Lot** : id, culture (kombucha, kefir, yaourt), nom, démarré le, paramètres (volume, sucre, thé, poids du SCOBY, poids des grains, volume de lait, température prévue), profil copié au démarrage (durées cibles, seuils), cultureId, archivé.
- **Recette** (phase 5, `src/recipes.ts`) : id, culture, nom, créée le, retirée. Son contenu est dans ses **versions**, en ajout seul et jamais modifiées : numéro (1, 2, 3…), date, température, quantités (volume, thé, sucre, SCOBY, grains, lait), durée cible min et max (heures), kéfir continu, déroulé libre, « ce qui change », lot d'origine éventuel. Modifier une recette crée la version suivante ; une version identique à la précédente est refusée ; renommer ou retirer ne crée pas de version. Un lot démarré depuis une recette porte `recipeId` et `recipeVersionId` : ses paramètres et sa durée cible sont copiés de la version (les seuils de pH restent ceux par défaut de la culture), et le bilan par version (lots, réussis, ratés, durée médiane de la première étape, pH final médian) en est dérivé.
- **Ingrédient** (phase 5, `src/stock.ts`) : id, nom (unique parmi les ingrédients actifs), unité (g, mL, pièce), usage facultatif (`teaG` thé ou `sugarG` sucre des lots de kombucha, `milkMl` lait des lots de kéfir ; un seul ingrédient actif par usage, unité imposée), seuil d'alerte, contenance d'un paquet, créé le, retiré. Pas de quantité stockée : elle est la somme de ses **mouvements**.
- **Mouvement de stock** : id, ingredientId, date, delta (positif = entrée), motif (`achat`, `lot`, `inventaire`, `perte`), lotId (motif `lot`), note. En ajout seul, jamais modifié ni supprimé. Au démarrage d'un lot, une sortie `lot` est écrite pour chaque quantité du lot (thé, sucre, lait) reliée à un ingrédient ; un inventaire écrit l'écart entre la quantité comptée et la quantité calculée. Niveau : épuisé (≤ 0), bas (sous le seuil), OK.
- **Ligne de courses** : id, texte, créée le, cochée. Seules les lignes libres sont enregistrées (et peuvent être effacées une fois cochées) ; les lignes d'ingrédients sont calculées : besoin = lots prévus + seuil − stock, arrondi au paquet si la contenance est connue. Les lots prévus (recette × nombre, dernière version) ne sont pas enregistrés.
- **Événement** : id, lotId, date, type (demarrage, mesure, note, photo, etape, nourrissage, recolte, echec), données.
- **Mesure** (données d'un événement) : pH, température, note de pellicule et poids du SCOBY (kombucha).
- **Rappel** : id déterministe `lotId:etape:decalage`, date, état (programmé, envoyé, reporté, fait).
- **Réglages** : thème, seuil de pH par culture, avance des rappels, heures calmes.
- **Référence scientifique** : id, titre, auteurs, année, revue, lien, thème, résumé, limites, vérifiée le. Implémentation : `src/data/science.json` (figé dans l'application, pas en base), avec en plus `label` (libellé du cadrage), `identifier` (PMID, PMC, DOI ou NBK, tiré du lien), `level` (consensus, essais, revue, observationnel, animal) et `levelLabel` (niveau écrit dans le cadrage). Un champ absent du cadrage reste vide (`""` ou `null`) : rien n'est complété de mémoire.

## Statuts d'un lot (machine à états)
Kombucha : première fermentation, prêt à goûter, contrôle en retard, seconde fermentation, prêt à refroidir, au frais, terminé.
Kéfir de lait : en fermentation, à filtrer, en repos au frais, terminé.
Yaourt : chauffe, incubation, prêt à refroidir, au frais, terminé.
Le statut est calculé par une fonction pure testée (`computeStatus(lot, events, now)`).

## Estimation de fin
Jours cinétiques : somme par jour d'un facteur `Q10^((T - Tref) / 10)` avec Q10 d'environ 2,5 par défaut.
Implémentation : `src/estimate.ts`, intégrée heure par heure (température constante entre deux mesures, température prévue avant la première) ; Tref = `profile.refTempC` (24 °C kombucha, 22 °C kéfir, 42 °C yaourt) ; Q10 réglable dans les Réglages. Résultat affiché comme fourchette, étiqueté « indicatif ». Le facteur n'est pas constant selon la température : ne jamais présenter l'estimation comme exacte.

## Seuils de pH par défaut
Kombucha : après la durée minimale de première fermentation, un pH au-dessus de 4,2 est signalé (4,6 en repli plus souple) ; un pH sous 3,0 est signalé comme très acide. Kéfir et yaourt : pH au-dessus de 4,6 après la durée minimale. Les valeurs viennent du document d'audit ; elles divergent selon les autorités, donc réglables.

## Export et import
JSON versionné `{format: "fermentation-lab", version: 1, ...}`. Export manuel vers le partage Android. Import avec validation de version. Écriture sûre : deux fichiers alternés avec numéro de séquence pour la sauvegarde automatique (phase 4).

Sauvegarde automatique (`src/autobackup.ts`, `src/autostore.ts`) : une fois par jour local, le même format JSON plus un champ `seq` est écrit dans `fermentation-lab-auto-a.json` ou `-b.json`, jamais dans le fichier qui porte la dernière copie lisible, puis relu pour vérification. La meilleure copie est celle au `seq` le plus haut qui se lit sans erreur. Si l'application contient moins de lots, d'événements ou de cultures que cette copie, l'écriture quotidienne est suspendue (protection après réinstallation). Emplacement : `Documents/FermentationLab` si le téléphone l'autorise, sinon le stockage interne de l'application. Les photos ne sont pas sauvegardées. Un fichier automatique s'importe aussi à la main (le champ `seq` est ignoré).
Les recettes et leurs versions font partie de la sauvegarde (`recipes`, `recipeVersions`, facultatifs : format toujours en version 1, les sauvegardes antérieures restent lisibles et une ancienne version de l'application ignore ces champs). L'import est en ajout seul ; la sauvegarde automatique se suspend aussi si l'application contient moins de versions de recette que la meilleure copie.

Le stock et la liste de courses en font partie de la même façon (`ingredients`, `stockMoves`, `shopping`, facultatifs, format toujours en version 1) ; chaque mouvement doit désigner un ingrédient présent dans le fichier. La sauvegarde automatique se suspend aussi si l'application contient moins de mouvements de stock que la meilleure copie.
### Fiche de production en Markdown (phase 5)
Export d'un lot en texte (`src/lotMarkdown.ts`, fichier `fiche-<nom>-<AAAA-MM-JJ>.md`), lecture seule : rien ne se réimporte depuis ce fichier, la sauvegarde JSON reste la seule source de restauration.
- **En-tête YAML** (entre deux lignes `---`, lu par les applications de notes) : `fiche: "fermentation-lab/lot"`, `version: 1` (numéro du format de la fiche, augmenté si un champ change de sens), `lot`, `culture` (`kombucha`, `kefir`, `yogurt`), `demarre`, `termine` (si fini), `etat`, `rate: true` (si raté), `recette` et `recette_version` (si le lot vient d'une recette), `genere`. Dates en ISO 8601 UTC ; textes entre guillemets doubles.
- **Corps** : titre (nom du lot), ligne culture, date et état, recette et culture de l'hôtel ; rubriques `## Résumé` et `## Paramètres` (mêmes libellés et valeurs que la fiche PDF, via `src/lotFacts.ts`), `## Ingrédients sortis du stock` (si décompte), `## Mesures (n)` en tableau (colonne SCOBY seulement si une pesée existe), `## Journal` en liste ; nombre de photos (non incluses) ; mention « pas un avis médical ».
- Les textes libres (noms, notes) sont échappés pour ne pas changer le rendu (emphase, liens, HTML, tableaux, listes) ; dans un tableau, une note tient sur une ligne. Dates complètes avec l'année.

Échange avec Training Lab : JSON séparé, versionné, importé comme saisies nutritionnelles manuelles (phase 5, après accord sur le lot côté Training Lab).
