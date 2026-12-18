import { measureSeries, type Point } from './chart.ts'
import type { Lot, LotEvent } from './types.ts'

/** Comparaison de lots alignés par jour depuis leur démarrage. Fonctions pures. */

export const MIN_COMPARE = 2
export const MAX_COMPARE = 6

export type Metric = 'ph' | 'tempC'

/** Sélection : ajoute ou retire un lot, sans dépasser 6. */
export function toggleSelection(ids: string[], id: string): string[] {
  if (ids.includes(id)) return ids.filter(x => x !== id)
  return ids.length >= MAX_COMPARE ? ids : [...ids, id]
}

export const canCompare = (ids: string[]) => ids.length >= MIN_COMPARE && ids.length <= MAX_COMPARE

export interface AlignedSeries { lot: Lot; points: Point[] }

/** Chaque lot devient une série dont l'abscisse est le nombre de jours depuis son propre démarrage. */
export function alignSeries(lots: Lot[], eventsByLot: Map<string, LotEvent[]>, metric: Metric): AlignedSeries[] {
  return lots.map(lot => ({ lot, points: measureSeries(eventsByLot.get(lot.id) ?? [], lot.startedAt, metric) }))
}

export interface DayRow { day: number; values: (number | null)[] }

/**
 * Tableau jour par jour (J0, J1…) : pour chaque lot, la dernière mesure prise ce jour-là
 * (jour n = de n × 24 h à (n + 1) × 24 h après le démarrage). Les jours sans aucune mesure sont omis.
 */
export function alignByDay(series: AlignedSeries[]): DayRow[] {
  const days = new Map<number, (number | null)[]>()
  series.forEach((s, i) => {
    for (const p of s.points) {
      if (p.x < 0) continue
      const d = Math.floor(p.x)
      const row = days.get(d) ?? series.map(() => null)
      row[i] = p.y // points triés : la dernière mesure du jour l'emporte
      days.set(d, row)
    }
  })
  return [...days.entries()].sort((a, b) => a[0] - b[0]).map(([day, values]) => ({ day, values }))
}
