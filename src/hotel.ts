import type { Culture, CultureEvent, CultureStock, Lot, StockType } from './types.ts'

/** Hôtel de cultures : nourrissage, historique. Fonctions pures. */

const D = 86_400_000

export const STOCK_LABEL: Record<StockType, string> = { scoby: 'SCOBY', 'grains-kefir': 'Grains de kéfir', 'grains-kefir-eau': 'Grains de kéfir d’eau', 'starter-yaourt': 'Ferment à yaourt' }
/** Culture d'hôtel attendue pour chaque type de lot. */
export const STOCK_FOR: Record<Culture, StockType> = { kombucha: 'scoby', kefir: 'grains-kefir', waterKefir: 'grains-kefir-eau', yogurt: 'starter-yaourt' }
/** Intervalle de nourrissage proposé par défaut (jours), modifiable par culture. */
export const DEFAULT_FEED_DAYS: Record<StockType, number> = { scoby: 30, 'grains-kefir': 7, 'grains-kefir-eau': 7, 'starter-yaourt': 7 }

/** Dernier nourrissage, ou la création de la culture à défaut. */
export function lastFedAt(c: CultureStock, events: CultureEvent[]): number {
  return events.filter(e => e.cultureId === c.id && e.type === 'nourrissage').reduce((m, e) => Math.max(m, e.at), c.createdAt)
}

export interface FeedStatus { lastAt: number; nextAt: number | null; late: boolean; dueInDays: number | null }

export function feedStatus(c: CultureStock, events: CultureEvent[], now: number): FeedStatus {
  const lastAt = lastFedAt(c, events)
  if (c.retired || !c.feedEveryDays) return { lastAt, nextAt: null, late: false, dueInDays: null }
  const nextAt = lastAt + c.feedEveryDays * D
  return { lastAt, nextAt, late: now >= nextAt, dueInDays: (nextAt - now) / D }
}

/** Dernier poids connu (pesée). */
export function lastWeight(c: CultureStock, events: CultureEvent[]): number | undefined {
  return events.filter(e => e.cultureId === c.id && e.weightG != null).sort((a, b) => b.at - a.at)[0]?.weightG
}

export type HistoryItem =
  | { kind: 'event'; at: number; event: CultureEvent }
  | { kind: 'lot'; at: number; lot: Lot }

/** Historique d'une culture : ses événements et les lots qui l'ont utilisée, du plus récent au plus ancien. */
export function cultureHistory(c: CultureStock, events: CultureEvent[], lots: Lot[]): HistoryItem[] {
  return [
    ...events.filter(e => e.cultureId === c.id).map(event => ({ kind: 'event' as const, at: event.at, event })),
    ...lots.filter(l => l.cultureId === c.id).map(lot => ({ kind: 'lot' as const, at: lot.startedAt, lot })),
  ].sort((a, b) => b.at - a.at)
}

/** Hôtel : cultures actives d'abord, les plus urgentes à nourrir en tête ; retirées à la fin. */
export function sortStocks(stocks: CultureStock[], events: CultureEvent[], now: number): CultureStock[] {
  const key = (c: CultureStock) => (c.retired ? Infinity : feedStatus(c, events, now).nextAt ?? Number.MAX_SAFE_INTEGER)
  return [...stocks].sort((a, b) => key(a) - key(b) || a.name.localeCompare(b.name))
}
