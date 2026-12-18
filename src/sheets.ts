import { SOURCES, type SourceId } from './sources.ts'
import type { Culture } from './types.ts'

/**
 * Fiches pratiques, embarquées dans l'application (hors ligne). Chaque point porte ses sources
 * (document d'audit), ou `unsourced: true` quand il relève de la pratique courante non sourcée.
 */

export interface Item { text: string; sources?: SourceId[]; unsourced?: boolean; tone?: 'danger' | 'ok' }
export interface Part { culture: Culture | 'all'; heading: string; items: Item[] }
export interface Sheet { id: string; title: string; intro: string; parts: Part[] }

export const SHEETS: Sheet[] = [
  {
    id: 'demarrage',
    title: 'Démarrer un lot',
    intro: 'Les gestes de départ pour chaque culture. Les quantités se calculent dans la rubrique Calculs.',
    parts: [
      {
        culture: 'kombucha', heading: 'Kombucha',
        items: [
          { text: 'Première fermentation : thé sucré, SCOBY et une partie de kombucha précédent, 7 à 10 jours à température ambiante.', sources: ['ksu'] },
          { text: 'Couvrir le récipient d’un tissu plutôt que de le fermer : le SCOBY a besoin d’oxygène (bactéries acétiques aérobies).', sources: ['discover'] },
          { text: 'Mesurer le pH au démarrage puis le lendemain : une baisse dès le premier jour confirme que la fermentation démarre.', sources: ['fsa'] },
          { text: 'À la fin, retirer le SCOBY et une partie du liquide, gardés pour le lot suivant.', unsourced: true },
        ],
      },
      {
        culture: 'kefir', heading: 'Kéfir de lait',
        items: [
          { text: 'Ajouter les grains à un lait pasteurisé refroidi à 20-25 °C (méthode traditionnelle).', sources: ['cambridgeDairy'] },
          { text: 'Laisser fermenter environ 24 h, puis filtrer pour séparer les grains.', sources: ['garofalo'] },
          { text: 'Remettre les grains dans un lait neuf : leur vitalité dépend de cycles réguliers, de la température, du pH, du lavage et du renouvellement du lait.', sources: ['pmc8150857'] },
          { text: 'Autour de 25 °C, les grains croissent le mieux (parmi 25, 30 et 35 °C).', sources: ['mljekarstvo', 'aidic'] },
        ],
      },
      {
        culture: 'waterKefir', heading: 'Kéfir d’eau',
        items: [
          { text: 'Eau sucrée (6 à 10 % de sucre) et grains de kéfir d’eau (6 à 20 %), entre 20 et 25 °C pendant 24 à 72 h.', sources: ['pmc11259891'] },
          { text: 'Dans une étude à 21 °C, les grains sont transférés dans un milieu neuf tous les 3 jours, et leur masse augmente à chaque cycle.', sources: ['pmc3993195'] },
          { text: 'Filtrer pour récupérer les grains, puis mettre le liquide en bouteille (seconde fermentation) ou au frais.', unsourced: true },
        ],
      },
      {
        culture: 'yogurt', heading: 'Yaourt',
        items: [
          { text: 'Chauffer le lait à 85-95 °C pendant quelques minutes, puis le refroidir vers 43 °C.', sources: ['agroscope'] },
          { text: 'Ensemencer avec un yaourt vivant ou un ferment contenant Streptococcus thermophilus et Lactobacillus bulgaricus.', sources: ['smccd'] },
          { text: 'Maintenir à 43 °C pendant 4 à 6 h, sans bouger le pot.', sources: ['smccd'] },
          { text: 'Mettre au froid dès que l’acidité voulue est atteinte, pour ralentir la fermentation.', sources: ['agroscope'] },
        ],
      },
    ],
  },
  {
    id: 'contamination',
    title: 'Moisissure ou voile normal ?',
    intro: 'Reconnaître ce qui est normal et ce qui impose de jeter le lot. Dans le doute, ne pas goûter et jeter.',
    parts: [
      {
        culture: 'kombucha', heading: 'Kombucha : normal',
        items: [
          { text: 'Nouvelle couche lisse et humide qui se forme en surface, blanchâtre à beige, parfois irrégulière ou trouée.', unsourced: true, tone: 'ok' },
          { text: 'Filaments bruns de levure qui pendent sous le SCOBY, dépôt brun au fond, bulles prises sous le voile.', unsourced: true, tone: 'ok' },
        ],
      },
      {
        culture: 'kombucha', heading: 'Kombucha : à jeter',
        items: [
          { text: 'Moisissure sur le SCOBY : colonies poilues et colorées. Le lot est à jeter.', unsourced: true, tone: 'danger' },
          { text: 'Signe typique : duvet sec, en relief, en taches rondes (blanc, vert, bleu ou noir), en surface.', unsourced: true, tone: 'danger' },
          { text: 'pH encore trop haut en fin de première fermentation : acidification insuffisante et risque microbien.', sources: ['ksu'], tone: 'danger' },
          { text: 'Un kombucha mal préparé a causé des effets nocifs.', sources: ['connectsci'], tone: 'danger' },
        ],
      },
      {
        culture: 'kefir', heading: 'Kéfir de lait',
        items: [
          { text: 'Petit-lait qui se sépare, goût très acide : fermentation trop longue, pas une contamination.', unsourced: true, tone: 'ok' },
          { text: 'Moisissure, odeur putride ou colorations : le lot est à jeter.', unsourced: true, tone: 'danger' },
          { text: 'Grains qui s’affaiblissent : cycles irréguliers, type de lait changé, températures hors plage.', unsourced: true },
        ],
      },
      {
        culture: 'waterKefir', heading: 'Kéfir d’eau',
        items: [
          { text: 'Moisissure en surface, odeur putride ou colorations inhabituelles : le lot est à jeter.', unsourced: true, tone: 'danger' },
          { text: 'Grains qui ne grossissent plus, liquide qui reste très sucré : cycles irréguliers ou température trop basse.', unsourced: true },
        ],
      },
      {
        culture: 'yogurt', heading: 'Yaourt',
        items: [
          { text: 'Sérum en excès et forte acidité : temps dépassé, pas une contamination.', unsourced: true, tone: 'ok' },
          { text: 'Lait insuffisamment chauffé ou matériel mal nettoyé : d’autres bactéries prennent le dessus. Texture ou odeur anormale : lot à jeter.', unsourced: true, tone: 'danger' },
          { text: 'Température qui dérive (yaourtière, four) : texture ou acidification irrégulière.', unsourced: true },
        ],
      },
      {
        culture: 'all', heading: 'Dans l’application',
        items: [
          { text: 'Un lot à jeter se marque « Raté » depuis sa fiche, avec la raison (par exemple « Moisissure ») : il rejoint l’archive des lots ratés.' },
        ],
      },
    ],
  },
  {
    id: 'conservation',
    title: 'Conservation',
    intro: 'Le froid ralentit la fermentation sans l’arrêter. L’audit ne donne pas de durée de conservation : note la date de mise au frais et fie-toi à l’aspect et à l’odeur.',
    parts: [
      {
        culture: 'kombucha', heading: 'Kombucha',
        items: [
          { text: 'Au réfrigérateur, le pH se stabilise vers 3,75 après 72 h, contre 3,10 à température ambiante après 120 h.', sources: ['bcit'] },
          { text: 'La fermentation produit de l’alcool ; un lot filtré et gardé au froid peut passer sous 0,5 %.', sources: ['massey'] },
          { text: 'Seconde fermentation en bouteille fermée : le gaz s’accumule, la surpression est un risque physique. Ouvrir ou mettre au frais à temps.', unsourced: true, tone: 'danger' },
          { text: 'Entre deux lots, garder le SCOBY dans du kombucha et le nourrir régulièrement (rubrique Hôtel de cultures).', unsourced: true },
        ],
      },
      {
        culture: 'kefir', heading: 'Kéfir de lait',
        items: [
          { text: 'La composition du kéfir évolue au réfrigérateur : garder la date de mise au frais.', sources: ['pmc8150857'] },
          { text: 'Les grains restent vigoureux avec des cycles réguliers et un lait renouvelé.', sources: ['pmc8150857'] },
        ],
      },
      {
        culture: 'waterKefir', heading: 'Kéfir d’eau',
        items: [
          { text: 'Seconde fermentation en bouteille fermée : le gaz s’accumule, la surpression est un risque physique. Ouvrir ou mettre au frais à temps.', unsourced: true, tone: 'danger' },
          { text: 'Entre deux lots, garder les grains dans de l’eau sucrée au frais et les nourrir régulièrement (rubrique Hôtel de cultures).', unsourced: true },
        ],
      },
      {
        culture: 'yogurt', heading: 'Yaourt',
        items: [
          { text: 'Le pH continue de baisser au froid (post-acidification) : noter la date de mise au frais.', sources: ['uspto9808022'] },
          { text: 'Le ferment peut s’épuiser si l’on réensemence trop de générations d’affilée.', unsourced: true },
        ],
      },
    ],
  },
]

/** Chaque point a une source connue, ou est marqué « non sourcé », ou décrit l'application elle-même. */
export function checkSheets(sheets: Sheet[] = SHEETS): string[] {
  const errors: string[] = []
  const ids = new Set<string>()
  for (const s of sheets) {
    if (ids.has(s.id)) errors.push(`${s.id} : fiche en double.`)
    ids.add(s.id)
    for (const p of s.parts) for (const it of p.items) {
      for (const src of it.sources ?? []) if (!(src in SOURCES)) errors.push(`${s.id} : source inconnue « ${src} ».`)
      if (it.sources?.length && it.unsourced) errors.push(`${s.id} : « ${it.text.slice(0, 30)}… » à la fois sourcé et non sourcé.`)
      if (!it.sources?.length && !it.unsourced && p.culture !== 'all') errors.push(`${s.id} : « ${it.text.slice(0, 30)}… » sans source ni mention.`)
    }
  }
  return errors
}

/** Parties d'une fiche pour une culture (les parties générales restent visibles). */
export function partsFor(sheet: Sheet, culture: Culture | 'all'): Part[] {
  return sheet.parts.filter(p => culture === 'all' || p.culture === 'all' || p.culture === culture)
}

/** Part du contenu sourcé, pour le signaler honnêtement. */
export function sourcedShare(sheet: Sheet): { sourced: number; unsourced: number } {
  let sourced = 0, unsourced = 0
  for (const p of sheet.parts) for (const it of p.items) {
    if (it.sources?.length) sourced++
    else if (it.unsourced) unsourced++
  }
  return { sourced, unsourced }
}
