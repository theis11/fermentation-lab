import { fmtNum } from './format.ts'
import { parseNumber } from './lots.ts'
import { ingredientFor } from './stock.ts'
import type { Ingredient, Lot, LotEvent, StockMove } from './types.ts'

/**
 * Kombucha continu (fût à robinet) : on prélève une partie du kombucha et on réapprovisionne en thé sucré,
 * sans arrêter le lot. Fonctions pures.
 *
 * Prélèvement : événement `recolte` (volumeL = volume tiré). Réapprovisionnement : événement `nourrissage`
 * (volumeL ajouté, sucre et thé facultatifs). Le volume du fût se déduit du volume de départ et de ces événements.
 *
 * Le repère « prêt à prélever » est le seuil de pH du lot (4,2 par défaut pour le kombucha, document d'audit),
 * mesuré après le dernier réapprovisionnement : un ajout de thé sucré fait remonter le pH.
 */

const H = 3_600_000

export const isContinuousKombucha = (lot: Lot) => lot.culture === 'kombucha' && !!lot.continuous

/**
 * - `first` : première fermentation pas encore finie (aucun prélèvement ni ajout, durée minimale non atteinte) ;
 * - `measure` : aucun pH mesuré depuis le dernier ajout (ou depuis la fin de la première fermentation) ;
 * - `wait` : pH mesuré au-dessus du seuil ;
 * - `ok` : pH mesuré au seuil ou en dessous.
 */
export type Readiness = 'first' | 'measure' | 'wait' | 'ok'

export interface ContinuousState {
  readiness: Readiness
  /** Dernier réapprovisionnement, ou null. */
  lastRefillAt: number | null
  /** Début du cycle en cours : dernier réapprovisionnement, sinon démarrage du lot. */
  cycleStart: number
  /** Dernier pH mesuré depuis le début du cycle. */
  phSince: number | null
  /** Fin de la première fermentation (démarrage + durée minimale du profil). */
  firstReadyAt: number
  /** Volume dans le fût (L), si le volume de départ est connu. */
  volumeL: number | null
  drawnL: number
  draws: number
  refills: number
  refillL: number
  lastDrawAt: number | null
}

const round = (n: number) => Math.round(n * 100) / 100

export function continuousState(lot: Lot, events: LotEvent[], now: number): ContinuousState {
  const draws = events.filter(e => e.type === 'recolte')
  const refills = events.filter(e => e.type === 'nourrissage')
  const lastRefillAt = refills.length ? Math.max(...refills.map(e => e.at)) : null
  const cycleStart = lastRefillAt ?? lot.startedAt
  const ph = events.filter(e => e.type === 'mesure' && e.ph != null && e.at >= cycleStart).sort((a, b) => b.at - a.at)[0]
  const phSince = ph?.ph ?? null
  const firstReadyAt = lot.startedAt + lot.profile.minHours * H
  const drawnL = round(draws.reduce((s, e) => s + (e.volumeL ?? 0), 0))
  const refillL = round(refills.reduce((s, e) => s + (e.volumeL ?? 0), 0))
  const volumeL = lot.params.volumeL != null ? round(lot.params.volumeL + refillL - drawnL) : null
  const threshold = lot.profile.phMaxReady
  let readiness: Readiness
  if (!draws.length && !refills.length && now < firstReadyAt && (phSince == null || threshold == null || phSince > threshold)) readiness = 'first'
  else if (phSince == null) readiness = 'measure'
  else if (threshold != null && phSince > threshold) readiness = 'wait'
  else readiness = 'ok'
  return {
    readiness, lastRefillAt, cycleStart, phSince, firstReadyAt, volumeL, drawnL, refillL,
    draws: draws.length, refills: refills.length,
    lastDrawAt: draws.length ? Math.max(...draws.map(e => e.at)) : null,
  }
}

export const READINESS_LABEL: Record<Readiness, string> = {
  first: 'Première fermentation',
  measure: 'pH à mesurer',
  wait: 'pH encore haut',
  ok: 'Prélèvement possible',
}

/** Phrase d'explication sous l'état (fiche du lot, formulaire de prélèvement). */
export function readinessText(s: ContinuousState, lot: Lot): string {
  const t = lot.profile.phMaxReady
  const ref = s.lastRefillAt != null ? 'depuis le dernier réapprovisionnement' : 'depuis le démarrage'
  switch (s.readiness) {
    case 'first': return `Première fermentation en cours : pas de prélèvement avant la fin de la durée minimale${t != null ? ` ou un pH de ${fmtNum(t)} ou moins` : ''}.`
    case 'measure': return `Aucun pH mesuré ${ref}. Mesure le pH avant de prélever.`
    case 'wait': return `pH ${fmtNum(s.phSince!)} ${ref}, au-dessus de ${fmtNum(t!)} : attends qu’il redescende avant de prélever.`
    case 'ok': return t != null ? `pH ${fmtNum(s.phSince!)} ${ref}, au seuil de ${fmtNum(t)} ou en dessous.` : `pH ${fmtNum(s.phSince!)} ${ref}.`
  }
}

export interface DrawForm { volume: string; note: string }
export interface RefillForm { volume: string; sugar: string; tea: string; note: string }

type Draft = Omit<LotEvent, 'id' | 'lotId' | 'at'>

function positive(s: string, label: string, errors: string[], required: boolean): number | undefined {
  const v = parseNumber(s)
  if (v === undefined) { if (required) errors.push(`${label} : obligatoire.`); return undefined }
  if (Number.isNaN(v) || v <= 0 || v > 10_000) { errors.push(`${label} : nombre positif.`); return undefined }
  return v
}

/** Prélèvement : volume obligatoire, au plus le volume du fût quand il est connu. */
export function readDraw(f: DrawForm, s: ContinuousState): { value?: Draft; errors: string[] } {
  const errors: string[] = []
  const v = positive(f.volume, 'Volume prélevé (L)', errors, true)
  if (v != null && s.volumeL != null && v > s.volumeL) errors.push(`Volume prélevé : le fût ne contient que ${fmtNum(s.volumeL)} L d’après le journal.`)
  if (errors.length) return { errors }
  const value: Draft = { type: 'recolte', volumeL: v! }
  if (f.note.trim()) value.text = f.note.trim()
  return { value, errors }
}

/** Réapprovisionnement : volume obligatoire, sucre et thé facultatifs. */
export function readRefill(f: RefillForm): { value?: Draft; errors: string[] } {
  const errors: string[] = []
  const v = positive(f.volume, 'Volume ajouté (L)', errors, true)
  const sugar = positive(f.sugar, 'Sucre (g)', errors, false)
  const tea = positive(f.tea, 'Thé (g)', errors, false)
  if (errors.length) return { errors }
  const value: Draft = { type: 'nourrissage', volumeL: v! }
  if (sugar != null) value.sugarG = sugar
  if (tea != null) value.teaG = tea
  if (f.note.trim()) value.text = f.note.trim()
  return { value, errors }
}

/** Part du fût prélevée (0 à 1), si le volume est connu. */
export const drawShare = (volumeL: number, s: ContinuousState) => (s.volumeL ? volumeL / s.volumeL : null)

/** Sorties de stock d'un réapprovisionnement : sucre et thé reliés à un ingrédient. */
export function refillMoves(e: LotEvent, items: Ingredient[], newId: () => string): StockMove[] {
  const out: StockMove[] = []
  for (const [use, q] of [['sugarG', e.sugarG], ['teaG', e.teaG]] as const) {
    const item = ingredientFor(items, use)
    if (q == null || q <= 0 || !item) continue
    out.push({ id: newId(), ingredientId: item.id, at: e.at, delta: -q, reason: 'lot', lotId: e.lotId, note: 'Réapprovisionnement' })
  }
  return out
}

/** Lignes ajoutées au résumé des fiches (PDF, Markdown) d'un kombucha continu. */
export function continuousRows(lot: Lot, events: LotEvent[], now: number): [string, string][] {
  const s = continuousState(lot, events, now)
  const rows: [string, string][] = [['Fermentation continue', READINESS_LABEL[s.readiness]]]
  if (s.volumeL != null) rows.push(['Volume dans le fût', `${fmtNum(s.volumeL)} L`])
  rows.push(['Prélèvements', s.draws ? `${s.draws} (${fmtNum(s.drawnL)} L au total)` : 'aucun'])
  rows.push(['Réapprovisionnements', s.refills ? `${s.refills} (${fmtNum(s.refillL)} L au total)` : 'aucun'])
  return rows
}

/** Texte d'un prélèvement ou d'un réapprovisionnement dans le journal. */
export function describeContinuous(e: LotEvent): string | null {
  if (e.type === 'recolte' && e.volumeL != null) return [`${fmtNum(e.volumeL)} L prélevés`, e.text].filter(Boolean).join(' · ')
  if (e.type === 'nourrissage' && e.volumeL != null) {
    const extra = [e.sugarG != null ? `sucre ${fmtNum(e.sugarG)} g` : null, e.teaG != null ? `thé ${fmtNum(e.teaG)} g` : null].filter(Boolean).join(', ')
    return [`${fmtNum(e.volumeL)} L de thé sucré ajoutés${extra ? ` (${extra})` : ''}`, e.text].filter(Boolean).join(' · ')
  }
  return null
}
