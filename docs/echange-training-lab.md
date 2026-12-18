# Échange avec Training Lab (format version 1)

Fichier JSON que Fermentation Lab produit pour Training Lab (hydratation, nutrition). L'échange va dans un seul sens, sans réseau : l'utilisateur exporte le fichier (Réglages › Échange avec Training Lab › « Exporter pour Training Lab »), puis le partage ou l'enregistre. Training Lab le lit s'il le veut bien : son dépôt n'est pas modifié ici. La lecture côté Training Lab reste **à convenir** dans un lot de Training Lab.

- Producteur : `src/exchange.ts` (`buildExchange`, fonction pure, testée dans `tests/exchange.test.mjs`).
- Lecteur de référence : `parseExchange` dans le même fichier. Il applique toutes les règles ci-dessous et sert de modèle à Training Lab, qui peut le réécrire.
- Schéma JSON (draft 2020-12) : [`echange-training-lab.schema.json`](echange-training-lab.schema.json).
- Exemple complet : [`echange-training-lab.exemple.json`](echange-training-lab.exemple.json). Il est produit par `buildExchange`, validé par le schéma et relu par `parseExchange` dans les tests.
- Nom du fichier : `fermentation-lab-training-lab-AAAA-MM-JJ.json`.

## Ce que le fichier dit et ne dit pas

Fermentation Lab sait ce qui a été **produit**, et **quand un volume est devenu disponible** : un prélèvement au robinet d'un fût de kombucha continu, ou la fin d'un lot. Il ne sait pas :
- **ce qui a été bu**, ni par qui, ni quand. Un volume disponible n'est pas un apport d'eau.
- **le sucre restant** : la fermentation en consomme une part inconnue. Le fichier ne donne donc ni calories, ni glucides, ni sucre consommé. `sugarAddedG` est le sucre **mis** dans le lot, pas celui qu'on boit.
- **l'alcool** : il n'est pas mesuré.

Training Lab ne doit donc rien ajouter automatiquement aux apports d'une journée. La lecture proposée plus bas laisse la décision à l'utilisateur. Le pH et les mesures ne font pas partie de l'échange : ils n'ont pas de sens pour l'hydratation ni la nutrition, et la sauvegarde JSON de Fermentation Lab les contient déjà.

## Conventions (alignées sur Training Lab)

La structure reprend celle de l'export Health Connect de Training Lab (`format`, `version`, `exportedAt`, `timeZone`, liste d'enregistrements).
- **Unités** : volumes en **mL**, comme le champ `water` de Nutrition et `volumeMl` de l'hydratation Health Connect ; masses en **g**.
- **Instants** : ISO 8601 en UTC (`2026-12-02T08:00:00.000Z`).
- **Jours** : `AAAA-MM-JJ` **locaux** dans `timeZone`, le fuseau IANA de l'appareil au moment de l'export. C'est la même convention que `dayKey` de Training Lab : un prélèvement à 0 h 30 le 1er janvier à Paris porte la date `2027-01-01`.
- **Identifiants stables** : un même lot ou un même volume garde le même `id` d'un export à l'autre. Réimporter un export plus récent permet donc de dédoublonner : les entrées connues sont ignorées, les nouvelles sont ajoutées.
- Clés en anglais (camelCase), comme dans les formats de Training Lab ; textes (`name`) tels que saisis.

## Champs

### En-tête
| Champ | Type | Sens |
|---|---|---|
| `format` | `"fermentation-lab-training-lab"` | Identifie le fichier. |
| `version` | `1` | Version du format (voir « Versions »). |
| `exportedAt` | instant | Moment de l'export. |
| `timeZone` | texte | Fuseau IANA des champs `date`, `startDate` et `endDate`. |
| `app` | `{ name: "Fermentation Lab", version }` | Version de l'application qui a produit le fichier (diagnostic). |
| `batches` | liste | Tous les lots, en cours, terminés et ratés, triés par démarrage. |
| `volumes` | liste | Volumes rendus disponibles, triés par instant. |

### `batches[]` : un lot
| Champ | Requis | Sens |
|---|---|---|
| `id` | oui | Identifiant du lot dans Fermentation Lab. |
| `name` | oui | Nom donné par l'utilisateur. |
| `culture` | oui | `kombucha`, `milkKefir` (kéfir de lait), `waterKefir` (kéfir d'eau), `yogurt`. |
| `drink` | oui | `true` pour une boisson ; `false` pour le yaourt, qui n'a jamais de volume dans `volumes`. |
| `state` | oui | `running` (en cours), `done` (terminé), `failed` (raté : jeté, jamais de volume). |
| `continuous` | oui | Fermentation continue (fût de kombucha, kéfir de lait continu). |
| `startedAt`, `startDate` | oui | Démarrage (instant, jour local). |
| `endedAt`, `endDate` | ensemble | Fin, pour `done` et `failed`. Absents pour un lot en cours. |
| `startVolumeMl` | non | Volume saisi au démarrage. |
| `sugarAddedG` | non | Sucre ajouté au démarrage, plus celui des réapprovisionnements d'un fût. **Pas un apport.** |
| `milkMl` | non | Kéfir de lait : lait utilisé. |

Un champ facultatif absent veut dire « non saisi ». Il n'est jamais écrit à 0.

### `volumes[]` : un volume disponible
| Champ | Sens |
|---|---|
| `id` | Identifiant stable : celui de l'événement de prélèvement, ou `<id du lot>:fin`. |
| `batchId` | Lot d'origine (présent dans `batches`). |
| `type` | `draw` : prélèvement au robinet d'un fût de kombucha continu. `batchEnd` : fin d'un lot terminé. |
| `at`, `date` | Instant et jour local. |
| `volumeMl` | Volume rendu disponible, en mL, toujours strictement positif. **Pas un volume bu.** |

Règles du producteur :
- `draw` : chaque prélèvement du journal d'un fût, avec son volume.
- `batchEnd` d'un lot classique : le volume saisi au démarrage, daté de la fin. C'est une approximation : le levain gardé pour le lot suivant n'est pas déduit.
- `batchEnd` d'un fût arrêté : ce qui restait dans le fût d'après le journal (départ + réapprovisionnements − prélèvements).
- Pas de volume pour un lot en cours sans prélèvement, un lot raté, un yaourt, ou un lot dont le volume n'a pas été saisi.

## Lecture proposée côté Training Lab (à convenir)
Ce ne sont que des suggestions : rien n'est codé dans Training Lab.
1. Importer le fichier depuis Paramètres, avec un aperçu, comme pour Health Connect. Garder une archive locale distincte, dédoublonnée par `id`.
2. Proposer chaque `volumes[]` comme **suggestion** au jour `date` (« Kombucha disponible : 1,5 L »). L'utilisateur saisit la quantité **bue** ; seule cette saisie compte dans `water`. Une saisie locale garde la priorité, comme pour les autres sources.
3. Ne jamais convertir `sugarAddedG` en glucides ou en calories. Il peut seulement s'afficher comme information sur le lot.
4. Refuser un fichier dont `format` diffère, ou dont `version` est supérieure à celle prise en charge, avec un message clair (voir `parseExchange`).

## Versions
- **Ajout compatible** : un nouveau champ facultatif. La version reste `1` ; le lecteur ignore les champs qu'il ne connaît pas.
- **Changement de sens** (unité, champ requis, nouvelle valeur de `culture`, `state` ou `type`, valeur existante redéfinie) : la version passe à `2`. Fermentation Lab continuera d'écrire la version 1 tant que Training Lab ne lit pas la 2.
- Le format de sauvegarde de Fermentation Lab (`fermentation-lab`, voir `modele-donnees.md`) est distinct : un fichier d'échange ne se réimporte pas dans Fermentation Lab.
