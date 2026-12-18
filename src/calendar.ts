import { describeContinuous } from './continuous.ts'
import type { CultureEvent, CultureStock, Lot, LotEvent } from './types.ts'

/** Calendrier d'historique : grille mensuelle (lundi en premier) et activité par jour, en heure locale. Fonctions pures. */

export type Kind = 'demarrage' | 'mesure' | 'etape' | 'echec' | 'nourrissage' | 'photo' | 'note'

export interface CalItem { at: number; kind: Kind; label: string; lotId?: string; cultureId?: string }

export const KIND_LABEL: Record<Kind, string> = {
  demarrage: 'Démarrage', mesure: 'Mesure', etape: 'Étape', echec: 'Lot raté', nourrissage: 'Nourrissage', photo: 'Photo', note: 'Note',
}

const pad = (n: number) => String(n).padStart(2, '0')
/** Clé de jour locale « AAAA-MM-JJ ». */
export const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }

/** Tout ce qui s'est passé : journal des lots et historique de l'hôtel. */
export function collectItems(lots: Lot[], events: LotEvent[], stocks: CultureStock[], stockEvents: CultureEvent[]): CalItem[] {
  const lotName = new Map(lots.map(l => [l.id, l.name]))
  const stockName = new Map(stocks.map(s => [s.id, s.name]))
  const items: CalItem[] = []
  for (const e of events) {
    const name = lotName.get(e.lotId)
    if (!name) continue
    const kind: Kind = e.type === 'recolte' ? 'etape' : e.type === 'nourrissage' ? 'nourrissage' : e.type
    items.push({ at: e.at, kind, label: `${name} : ${e.type === 'mesure' ? describeMeasure(e) : describeContinuous(e) ?? e.text ?? KIND_LABEL[kind]}`, lotId: e.lotId })
  }
  for (const e of stockEvents) {
    const name = stockName.get(e.cultureId)
    if (!name || (e.type !== 'nourrissage' && e.type !== 'creation')) continue
    items.push({ at: e.at, kind: e.type === 'nourrissage' ? 'nourrissage' : 'demarrage', label: `${name} : ${e.type === 'nourrissage' ? 'nourrie' : 'ajoutée à l’hôtel'}`, cultureId: e.cultureId })
  }
  return items.sort((a, b) => a.at - b.at)
}

function describeMeasure(e: LotEvent): string {
  const fr = (n: number) => String(n).replace('.', ',')
  return [e.ph != null ? `pH ${fr(e.ph)}` : null, e.tempC != null ? `${fr(e.tempC)} °C` : null, e.scobyG != null ? `SCOBY ${fr(e.scobyG)} g` : null, e.pellicle ? 'pellicule' : null].filter(Boolean).join(' · ') || 'mesure'
}

export interface DayCell { key: string; day: number; inMonth: boolean; kinds: Kind[]; count: number }

/** Grille du mois `month` (0 à 11) : semaines complètes du lundi au dimanche. */
export function monthGrid(year: number, month: number, items: CalItem[]): DayCell[][] {
  const byDay = new Map<string, CalItem[]>()
  for (const it of items) { const k = dayKey(it.at); byDay.set(k, [...(byDay.get(k) ?? []), it]) }
  const first = new Date(year, month, 1)
  const offset = (first.getDay() + 6) % 7 // lundi = 0
  const weeks: DayCell[][] = []
  let d = new Date(year, month, 1 - offset)
  do {
    const week: DayCell[] = []
    for (let i = 0; i < 7; i++) {
      const k = dayKey(d.getTime())
      const its = byDay.get(k) ?? []
      week.push({ key: k, day: d.getDate(), inMonth: d.getMonth() === month, kinds: [...new Set(its.map(x => x.kind))], count: its.length })
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
    }
    weeks.push(week)
  } while (d.getMonth() === month)
  return weeks
}

export const itemsOfDay = (items: CalItem[], key: string) => items.filter(i => dayKey(i.at) === key)

/** Mois précédent ou suivant. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month + delta, 1)
  return { year: d.getFullYear(), month: d.getMonth() }
}
