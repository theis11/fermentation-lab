# Bibliothèque scientifique

- Contenu de départ : les 14 références du document de cadrage (consensus ISAPP sur les aliments fermentés, revues sur le kombucha, méta-analyses sur le kéfir et le yaourt). Les copier dans un fichier `src/data/science.json`.
- Chaque fiche affiche : titre, auteurs, année, revue, lien, résumé en une ou deux phrases, limites de l'étude, date de vérification.
- Seuls les résumés (abstracts) ont été lus lors de la préparation : ne pas présenter la fiche comme une lecture complète de l'article.
- Aucun conseil médical. Mention fixe : « Information générale, pas un avis médical. »
- Pas de citation longue : résumé reformulé, lien vers la source.
- Mise à jour : ajout manuel de références ; vérifier que le lien est actif avant chaque version.

## Actualités (phase 5)
- Rubrique « Actualités » de l'écran Science, séparée des références vérifiées. Bouton **Rafraîchir** : c'est la seule fonction de l'application qui contacte un service en ligne, et seulement à l'appui sur ce bouton. Rien ne part en arrière-plan.
- Source : PubMed (NCBI E-utilities, `esearch` puis `esummary`, JSON, gratuit et sans compte). Requête par thème (kombucha, kéfir, yaourt, aliments fermentés, ou tous) sur le titre et le résumé, un an en arrière, plafonnée à aujourd'hui (PubMed date aussi les numéros de revue à venir), 20 articles, les plus récents d'abord. Ce qui est envoyé : les mots de recherche, les dates et le nom de l'outil (`fermentation-lab`). Aucune adresse e-mail, aucun identifiant, aucune donnée de lot.
- Date affichée : la date de mise en ligne quand PubMed la donne, sinon la date de publication.
- Chaque article porte la mention **Non vérifié** : seul le titre est lu (ni résumé, ni texte), le niveau de preuve est inconnu. Les articles rétractés sont écartés. Aucune conclusion n'est tirée ni présentée comme un conseil.
- Hors ligne : la dernière liste reçue pour le thème reste affichée avec sa date. Sur Android, la requête passe par le client HTTP natif de Capacitor (`CapacitorHttp`, inclus dans `@capacitor/core`, aucune dépendance en plus).
- Pour passer un article en référence vérifiée : le lire, puis l'ajouter à `src/data/science.json` à la main, avec la mention de ce qui a été lu.

## Favoris (phase 5)
- Étoile sur chaque référence (liste et fiche) et sur chaque article d'actualité ; rubrique **Favoris** : tout ce qui est gardé, les derniers ajoutés en premier. Un article d'actualité gardé est copié : il reste lisible hors ligne même quand la liste est rafraîchie, seul son lien demande une connexion.
- Stockage : IndexedDB (`favorites`), inclus dans la sauvegarde JSON.
