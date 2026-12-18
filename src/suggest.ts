import type { Culture, Lot, LotEvent, Profile } from './types.ts'

/** Durée idéale suggérée d'après les lots passés. Fonctions pures. */

export const MIN_SAMPLE = 3

/**
 * Durée réelle de la première étape d'un lot (heures), ou null si inconnue.
 * `f1EndedAt` est enregistré depuis la phase 2 ; pour les lots plus anciens, on prend le premier
 * changement d'étape inscrit au journal.
 */
export function firstStageHours(lot: Lot, events: LotEvent[]): number | null {
  const end = lot.f1EndedAt ?? events.filter(e => e.type === 'etape' && e.at > lot.startedAt).sort((a, b) => a.at - b.at)[0]?.at
  if (end == null || end <= lot.startedAt) return null
  return (end - lot.startedAt) / 3_600_000
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export interface Suggestion { culture: Culture; count: number; medianH: number; minH: number; maxH: number }

/**
 * Suggestion à partir des lots terminés (non ratés, hors kéfir continu) de la même culture.
 * Moins de 3 lots exploitables : aucune suggestion.
 */
export function suggestDuration(lots: Lot[], eventsByLot: Map<string, LotEvent[]>, culture: Culture): Suggestion | null {
  const hours = lots
    .filter(l => l.culture === culture && l.archived && !l.failed && !l.continuous)
    .map(l => firstStageHours(l, eventsByLot.get(l.id) ?? []))
    .filter((h): h is number => h != null)
  if (hours.length < MIN_SAMPLE) return null
  return { culture, count: hours.length, medianH: median(hours), minH: Math.min(...hours), maxH: Math.max(...hours) }
}

/** Profil ajusté : la durée minimale devient la médiane, l'écart min → max du profil est conservé en proportion. */
export function applySuggestion(profile: Profile, s: Suggestion): Profile {
  const ratio = profile.maxHours / profile.minHours
  const minHours = Math.round(s.medianH * 10) / 10
  return { ...profile, minHours, maxHours: Math.round(minHours * ratio * 10) / 10 }
}
