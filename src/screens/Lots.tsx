import { useState } from 'react'
import { BookMarked, CalendarDays, Check, ChartLine, FlaskConical, OctagonX, X } from 'lucide-react'
import { canCompare, MAX_COMPARE, toggleSelection } from '../compare.ts'
import { CULTURES } from '../profiles.ts'
import { filterLots, type CultureFilter } from '../lots.ts'
import { CultureIcon, Empty, LotCard } from '../ui.tsx'
import type { Culture, Lot, LotEvent, Photo } from '../types.ts'

export function Lots({ lots, events, now, open, onNew, onCompare, onFailed, onCalendar, onRecipes, covers }: { onRecipes: () => void; covers: Map<string, Photo>; lots: Lot[]; events: Map<string, LotEvent[]>; now: number; open: (id: string) => void; onNew: () => void; onCompare: (ids: string[]) => void; onFailed: () => void; onCalendar: () => void }) {
  const [filter, setFilter] = useState<CultureFilter>('all')
  const [selecting, setSelecting] = useState(false)
  const [sel, setSel] = useState<string[]>([])
  const { active, archived } = filterLots(lots, filter)
  const chips: [CultureFilter, string, string | undefined][] = [['all', 'Tous', undefined], ...(Object.keys(CULTURES) as Culture[]).map(k => [k, CULTURES[k].label, CULTURES[k].color] as [CultureFilter, string, string])]
  const card = (l: Lot) => {
    const c = <LotCard key={l.id} pressed={selecting ? sel.includes(l.id) : undefined} lot={l} events={events.get(l.id) ?? []} now={now} cover={covers.get(l.id)} onOpen={() => (selecting ? setSel(s => toggleSelection(s, l.id)) : open(l.id))} />
    if (!selecting) return c
    const on = sel.includes(l.id)
    return <div key={l.id} className={`selectable ${on ? 'on' : ''}`}>{c}<span className="check">{on && <Check size={14} />}</span></div>
  }

  if (lots.length === 0) {
    return (
      <>
        <div className="head"><h1>Lots</h1></div>
        <div className="shortcuts"><button onClick={onRecipes}><BookMarked size={16} aria-hidden="true" />Recettes</button></div>
        <Empty icon={<FlaskConical size={40} />} action={<button onClick={onNew}>Démarrer un lot</button>}>Aucun lot pour l’instant.<br />Tous tes lots, en cours et archivés, seront listés ici.</Empty>
      </>
    )
  }
  return (
    <>
      <div className="head">
        <h1>Lots</h1>
      </div>
      <div className="shortcuts">
        {selecting
          ? <button onClick={() => { setSelecting(false); setSel([]) }}><X size={16} aria-hidden="true" />Annuler la sélection</button>
          : <>
            <button onClick={onRecipes}><BookMarked size={16} aria-hidden="true" />Recettes</button>
            <button onClick={onCalendar}><CalendarDays size={16} aria-hidden="true" />Calendrier</button>
            <button onClick={onFailed}><OctagonX size={16} aria-hidden="true" />Lots ratés</button>
            <button onClick={() => setSelecting(true)}><ChartLine size={16} aria-hidden="true" />Comparer</button>
          </>}
      </div>
      {selecting && <p className="meta" style={{ marginTop: -8 }}>Choisis de 2 à {MAX_COMPARE} lots à comparer ({sel.length} sélectionné{sel.length > 1 ? 's' : ''}).</p>}
      <div className="chips" role="group" aria-label="Filtrer par culture">
        {chips.map(([k, label, color]) => (
          <button key={k} className={filter === k ? 'on' : ''} aria-pressed={filter === k} style={color ? { ['--c' as string]: color } : undefined} onClick={() => setFilter(k)}>{k !== 'all' && <CultureIcon culture={k as Culture} small />}{label}</button>
        ))}
      </div>
      <div className="section">En cours ({active.length})</div>
      {active.length ? active.map(card) : <p className="meta">Aucun lot en cours{filter !== 'all' ? ' pour cette culture' : ''}.</p>}
      <div className="section">Archivés ({archived.length})</div>
      {archived.length ? archived.map(card) : <p className="meta">Les lots terminés ou ratés apparaîtront ici.</p>}
      {selecting && <div className="sticky-bar"><button disabled={!canCompare(sel)} onClick={() => onCompare(sel)}>Comparer {sel.length >= 2 ? `ces ${sel.length} lots` : ''}</button></div>}
    </>
  )
}
