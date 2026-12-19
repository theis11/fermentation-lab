import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { collectItems, dayKey, itemsOfDay, KIND_LABEL, monthGrid, shiftMonth, type Kind } from '../calendar.ts'
import { Back } from '../ui.tsx'
import type { CultureEvent, CultureStock, Lot, LotEvent } from '../types.ts'

const KIND_COLOR: Record<Kind, string> = {
  demarrage: 'var(--ok)', mesure: 'var(--kefir)', etape: 'var(--kombucha)', echec: 'var(--danger)', nourrissage: 'var(--yogurt)', photo: 'var(--muted)', note: 'var(--muted)',
}
const WEEK = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

/** Calendrier d'historique : un point coloré par type d'activité, le détail du jour en dessous. */
export function Calendar({ lots, events, stocks, stockEvents, now, back, openLot, openStock }: {
  lots: Lot[]; events: LotEvent[]; stocks: CultureStock[]; stockEvents: CultureEvent[]; now: number
  back: () => void; openLot: (id: string) => void; openStock: (id: string) => void
}) {
  const today = new Date(now)
  const [ym, setYm] = useState({ year: today.getFullYear(), month: today.getMonth() })
  const [selected, setSelected] = useState(dayKey(now))
  const items = useMemo(() => collectItems(lots, events, stocks, stockEvents), [lots, events, stocks, stockEvents])
  const grid = monthGrid(ym.year, ym.month, items)
  const dayItems = itemsOfDay(items, selected)
  const title = new Date(ym.year, ym.month, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  const todayKey = dayKey(now)
  const go = (d: number) => setYm(shiftMonth(ym.year, ym.month, d))

  return (
    <>
      <Back onClick={back} />
      <div className="head">
        <h1 style={{ fontSize: '1.5rem' }}>Historique</h1>
        <div className="head-actions">
          <button className="icon-btn" aria-label="Mois précédent" onClick={() => go(-1)}><ChevronLeft size={20} /></button>
          <button className="icon-btn" aria-label="Mois suivant" onClick={() => go(1)}><ChevronRight size={20} /></button>
        </div>
      </div>
      <div className="card">
        <h2 style={{ textTransform: 'capitalize' }}>{title}</h2>
        <div className="cal" role="group" aria-label={title}>
          {WEEK.map((d, i) => <div key={i} className="cal-h" aria-hidden="true">{d}</div>)}
          {grid.flat().map(c => (
            <button key={c.key} aria-pressed={c.key === selected} aria-label={`${new Date(c.key + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}${c.count ? `, ${c.count} activité${c.count > 1 ? 's' : ''}` : ''}`}
              className={`cal-d${c.inMonth ? '' : ' out'}${c.key === selected ? ' on' : ''}${c.key === todayKey ? ' today' : ''}`} onClick={() => setSelected(c.key)}>
              <span>{c.day}</span>
              <span className="dots">{c.kinds.slice(0, 4).map(k => <i key={k} style={{ background: KIND_COLOR[k] }} />)}</span>
            </button>
          ))}
        </div>
        <div className="legend">{(['demarrage', 'mesure', 'etape', 'echec', 'nourrissage', 'photo'] as Kind[]).map(k => <span key={k}><i style={{ background: KIND_COLOR[k], width: 8, height: 8, borderRadius: 99 }} />{KIND_LABEL[k]}</span>)}</div>
      </div>
      <div className="card">
        <h2>{new Date(selected + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        {dayItems.length === 0 ? <p>Rien ce jour-là.</p> : dayItems.map((it, i) => (
          <button key={i} className="ev link" onClick={() => (it.lotId ? openLot(it.lotId) : it.cultureId ? openStock(it.cultureId) : undefined)}>
            <span><i className="kind" style={{ background: KIND_COLOR[it.kind] }} />{it.label}</span>
            <span>{new Date(it.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
          </button>
        ))}
      </div>
    </>
  )
}
