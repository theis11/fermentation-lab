import { PROFILES } from './profiles.ts'
import type { SourceId } from './sources.ts'
import type { Culture } from './types.ts'

/**
 * Guide pH par culture. Repères repris du document d'audit, chacun avec ses sources.
 * Les seuils de l'application (PROFILES) sont des valeurs par défaut, modifiables par lot.
 */

export type Tone = 'ok' | 'danger' | 'neutral'
export interface Band { min: number; max: number; label: string; tone: Tone }
export interface Point { text: string; sources: SourceId[] }
export interface CultureGuide { bands: Band[]; points: Point[] }

/** Échelle affichée (pH). */
export const SCALE = { min: 2, max: 7 } as const

export const PH_GUIDE: Record<Culture, CultureGuide> = {
  kombucha: {
    bands: [
      { min: 2, max: 2.5, label: 'Sous 2,5 : plus acide que la fourchette citée', tone: 'neutral' },
      { min: 2.5, max: 4.2, label: '2,5 à 4,2 : fourchette sûre ou acceptable', tone: 'ok' },
      { min: 4.2, max: 7, label: 'Au-dessus de 4,2 : seuil de sécurité dépassé', tone: 'danger' },
    ],
    points: [
      { text: 'pH de fin : fourchette sûre ou acceptable de 2,5 à 4,2 ; seuil de sécurité 4,2 ; objectif sous 3,0 selon la source.', sources: ['sfa', 'pa', 'fsa'] },
      { text: 'Environ 7 jours pour passer sous pH 3,0 ; première fermentation de 7 à 10 jours.', sources: ['ksu', 'fsa'] },
      { text: 'Une baisse du pH dès le premier jour confirme que la fermentation démarre.', sources: ['fsa'] },
      { text: 'Température : pH 3,47 à 23 °C après 7 jours, contre 2,96 à 28 °C après 15 jours (thé noir 10 g/L, sucre 70 g/L).', sources: ['foods2026'] },
      { text: 'Au réfrigérateur, le pH se stabilise vers 3,75 après 72 h, contre 3,10 à température ambiante après 120 h.', sources: ['bcit'] },
      { text: 'Acidification insuffisante (durée trop courte, température trop basse) : pH trop haut et risque microbien.', sources: ['ksu'] },
      { text: 'Mesure : un pH-mètre numérique étalonné est recommandé.', sources: ['vt'] },
    ],
  },
  kefir: {
    bands: [
      { min: 2, max: 4.2, label: 'Sous 4,2 : plus acide que la fin citée', tone: 'neutral' },
      { min: 4.2, max: 4.6, label: '4,2 à 4,6 : pH de fin cité', tone: 'ok' },
      { min: 4.6, max: 7, label: 'Au-dessus de 4,6 : pas encore au pH de fin', tone: 'neutral' },
    ],
    points: [
      { text: 'pH de fin : environ 4,2 à 4,6.', sources: ['pmc7466173'] },
      { text: 'Fermentation à 24-26 °C jusqu’à pH 4,6 ; 25 °C donne la meilleure croissance des grains parmi 25, 30 et 35 °C.', sources: ['mljekarstvo', 'aidic'] },
      { text: 'Durée de 18 à 30 h, 24 h le plus souvent.', sources: ['aidic'] },
      { text: 'Pas de règle officielle pour la production domestique ; ratios grains/lait très variables.', sources: ['cambridge'] },
    ],
  },
  waterKefir: {
    bands: [
      { min: 2, max: 3.45, label: 'Sous 3,45 : plus acide que la fin observée', tone: 'neutral' },
      { min: 3.45, max: 4.26, label: '3,45 à 4,26 : baisse observée sur 72 h (une étude)', tone: 'ok' },
      { min: 4.26, max: 7, label: 'Au-dessus de 4,26 : avant la baisse observée', tone: 'neutral' },
    ],
    points: [
      { text: 'Une étude (21 °C, grains transférés tous les 3 jours) : le pH passe de 4,26 à 3,45 pendant les 72 premières heures.', sources: ['pmc3993195'] },
      { text: 'Fermentation optimale entre 20 et 25 °C pendant 24 à 72 h, avec 6 à 10 % de sucre et 6 à 20 % de grains.', sources: ['pmc11259891'] },
    ],
  },
  yogurt: {
    bands: [
      { min: 2, max: 4, label: 'Sous 4,0 : plus acide que la fourchette visée', tone: 'neutral' },
      { min: 4, max: 5, label: '4,0 à 5,0 : fourchette visée par des brevets industriels', tone: 'ok' },
      { min: 5, max: 7, label: 'Au-dessus de 5,0 : acidification en cours', tone: 'neutral' },
    ],
    points: [
      { text: 'Le streptocoque fait tomber le pH vers 5,0, le lactobacille poursuit vers 4,0.', sources: ['smccd'] },
      { text: 'Environ 4,55 à 43 °C en production test ; des brevets industriels visent 4,0 à 5,0.', sources: ['uspto12317904', 'uspto9808022'] },
      { text: 'Le pH continue de baisser au réfrigérateur (post-acidification) : note la date de mise au frais.', sources: ['uspto9808022'] },
      { text: '43 °C pendant 4 à 6 h ; 42 °C acidifie le plus vite dans une étude ; 30-37 °C reste acceptable en goût, mais le déroulement change.', sources: ['smccd', 'pubmed37427487'] },
    ],
  },
}

/** Rappel affiché en tête du guide. */
export const DIVERGENCE = 'Les autorités et les sources ne donnent pas les mêmes seuils (4,2 ; 4,6 ; moins de 3,0 pour le kombucha). Les repères ci-dessous sont indicatifs : l’application suit, elle ne certifie pas qu’un aliment est sûr.'

/** Zone d'un pH pour une culture. Les bornes citées (2,5 et 4,2 ; 4,2 et 4,6 ; 4,0 et 5,0) sont incluses dans la fourchette. */
export function bandOf(culture: Culture, ph: number): Band | null {
  if (!Number.isFinite(ph) || ph < SCALE.min || ph > SCALE.max) return null
  const hits = PH_GUIDE[culture].bands.filter(b => ph >= b.min && ph <= b.max)
  return hits.find(b => b.tone === 'ok') ?? hits[0] ?? null
}

/** Position en % sur l'échelle (0 à gauche = pH 2). */
export function scalePct(ph: number): number {
  const v = Math.min(SCALE.max, Math.max(SCALE.min, ph))
  return ((v - SCALE.min) / (SCALE.max - SCALE.min)) * 100
}

/** pH avec une décimale et une virgule : 3 → « 3,0 ». */
export const ph1 = (n: number) => n.toFixed(1).replace('.', ',')

export interface AppThreshold { ph: number; label: string }

/** Seuils actifs par défaut dans l'application (profils), pour les comparer aux sources. */
export function appThresholds(culture: Culture): AppThreshold[] {
  const p = PROFILES[culture]
  const out: AppThreshold[] = []
  if (p.phMaxReady != null) out.push({ ph: p.phMaxReady, label: 'pH au-dessus duquel un lot est signalé après la durée minimale' })
  if (p.phTooAcid != null) out.push({ ph: p.phTooAcid, label: 'pH sous lequel un lot est signalé « Trop fermenté »' })
  return out
}

/** Écarts à signaler entre réglage de l'application et sources (ex. kombucha : alerte sous 3,0 alors qu'une source vise moins de 3,0). */
export function divergences(culture: Culture): string[] {
  const p = PROFILES[culture]
  const out: string[] = []
  if (culture === 'kombucha' && p.phTooAcid != null && p.phTooAcid > 2.5) {
    out.push(`L’application signale par défaut « Trop fermenté » sous ${ph1(p.phTooAcid)}, alors qu’une source vise justement moins de 3,0 et que la fourchette citée descend à 2,5. C’est une valeur par défaut, pas une règle.`)
  }
  if (culture === 'waterKefir' && p.phMaxReady == null && p.phTooAcid == null) {
    out.push('Les sources lues ne donnent pas de seuil de pH de sécurité pour le kéfir d’eau : l’application n’en signale aucun par défaut. La zone ci-dessus décrit une seule étude, pas une règle.')
  }
  if (culture === 'yogurt' && p.phMaxReady != null && p.phMaxReady < 5) {
    out.push(`L’application attend par défaut un pH de ${ph1(p.phMaxReady)} ou moins ; des brevets visent jusqu’à 5,0.`)
  }
  return out
}
