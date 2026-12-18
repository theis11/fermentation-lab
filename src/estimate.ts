import { CULTURES } from './profiles.ts'
import type { Lot, LotEvent } from './types.ts'

/**
 * Estimation de fin par « temps cinétique » : chaque heure à la température T compte pour
 * Q10^((T − Tref) / 10) heure à la température de référence du profil. C'est la somme par jour du modèle
 * de données, calculée heure par heure (la température est supposée constante entre deux mesures).
 *
 * Le facteur Q10 n'est pas constant selon la température : le résultat est une fourchette indicative,
 * jamais une prédiction exacte.
 */

const H = 3_600_000
export const DEFAULT_Q10 = 2.5

export interface Estimate {
  /** Heures écoulées, converties en heures à la température de référence. */
  kineticH: number
  /** Vitesse actuelle (1 = température de référence). */
  rate: number
  /** Début et fin de la fenêtre « prêt » (ms). */
  from: number
  to: number
  state: 'avant' | 'fenetre' | 'depassee'
  refTempC: number
  currentTempC: number
}

/** Facteur de vitesse à la température T. */
export const factor = (tempC: number, refTempC: number, q10: number) => Math.pow(q10, (tempC - refTempC) / 10)

export const refTemp = (lot: Lot) => lot.profile.refTempC ?? CULTURES[lot.culture].defaultTempC

/** Température au fil du temps : prévue jusqu'à la première mesure, puis la dernière mesurée. */
export function temperatureSteps(lot: Lot, events: LotEvent[]): { at: number; tempC: number }[] {
  const measured = events.filter(e => e.type === 'mesure' && e.tempC != null).sort((a, b) => a.at - b.at).map(e => ({ at: e.at, tempC: e.tempC! }))
  return [{ at: -Infinity, tempC: lot.tempC }, ...measured]
}

/** Heures cinétiques accumulées entre `start` et `end`. */
export function kineticHours(steps: { at: number; tempC: number }[], start: number, end: number, refTempC: number, q10: number): number {
  let total = 0
  for (let i = 0; i < steps.length; i++) {
    const a = Math.max(start, steps[i].at)
    const b = Math.min(end, i + 1 < steps.length ? steps[i + 1].at : Infinity)
    if (b > a) total += ((b - a) / H) * factor(steps[i].tempC, refTempC, q10)
  }
  return total
}

/** Estimation pour un lot en première étape ; `null` sinon (étape suivante, fermentation continue). */
export function estimateEnd(lot: Lot, events: LotEvent[], now: number, q10 = DEFAULT_Q10): Estimate | null {
  if (lot.stage !== 'f1' || lot.archived || lot.continuous) return null
  const refTempC = refTemp(lot)
  const steps = temperatureSteps(lot, events)
  const kineticH = kineticHours(steps, lot.stageStartedAt, now, refTempC, q10)
  const currentTempC = [...steps].reverse().find(s => s.at <= now)?.tempC ?? lot.tempC
  const rate = factor(currentTempC, refTempC, q10)
  const { minHours, maxHours } = lot.profile
  const from = now + (Math.max(0, minHours - kineticH) / rate) * H
  const to = now + (Math.max(0, maxHours - kineticH) / rate) * H
  const state = kineticH >= maxHours ? 'depassee' : kineticH >= minHours ? 'fenetre' : 'avant'
  return { kineticH, rate, from, to, state, refTempC, currentTempC }
}

const dur = (ms: number) => {
  const h = ms / H
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`
  if (h < 48) return `${Math.round(h)} h`
  return `${Math.round(h / 24)} j`
}

/** Texte de la fourchette, par exemple « dans 3 j à 6 j ». */
export function formatEstimate(e: Estimate, now: number): string {
  if (e.state === 'depassee') return 'durée cible dépassée'
  if (e.state === 'fenetre') return `maintenant, jusqu’à ${dur(e.to - now)}`
  const a = dur(e.from - now), b = dur(e.to - now)
  return a === b ? `dans ${a}` : `dans ${a} à ${b}`
}
