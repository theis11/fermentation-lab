import { useState } from 'react'
import { FlaskConical } from 'lucide-react'
import { CULTURES } from '../profiles.ts'
import { filterLots, type CultureFilter } from '../lots.ts'
import { Empty, LotCard } from '../ui.tsx'
import type { Culture, Lot, LotEvent } from '../types.ts'

export function Lots({ lots, events, now, open, onNew }: { lots: Lot[]; events: Map<string, LotEvent[]>; now: number; open: (id: string) => void; onNew: () => void }) {
  const [filter, setFilter] = useState<CultureFilter>('all')
  const { active, archived } = filterLots(lots, filter)
  const chips: [CultureFilter, string, string | undefined][] = [['all', 'Tous', undefined], ...(Object.keys(CULTURES) as Culture[]).map(k => [k, CULTURES[k].label, CULTURES[k].color] as [CultureFilter, string, string])]
  const card = (l: Lot) => <LotCard key={l.id} lot={l} events={events.get(l.id) ?? []} now={now} onOpen={() => open(l.id)} />

  if (lots.length === 0) {
    return (
      <>
        <div className="head"><h1>Lots</h1></div>
        <Empty icon={<FlaskConical size={40} />} action={<button onClick={onNew}>Démarrer un lot</button>}>Aucun lot pour l’instant.<br />Tous tes lots, en cours et archivés, seront listés ici.</Empty>
      </>
    )
  }
  return (
    <>
      <div className="head"><h1>Lots</h1></div>
      <div className="chips" role="group" aria-label="Filtrer par culture">
        {chips.map(([k, label, color]) => (
          <button key={k} className={filter === k ? 'on' : ''} aria-pressed={filter === k} style={color ? { ['--c' as string]: color } : undefined} onClick={() => setFilter(k)}>{label}</button>
        ))}
      </div>
      <div className="section">En cours ({active.length})</div>
      {active.length ? active.map(card) : <p className="meta">Aucun lot en cours{filter !== 'all' ? ' pour cette culture' : ''}.</p>}
      <div className="section">Archivés ({archived.length})</div>
      {archived.length ? archived.map(card) : <p className="meta">Les lots terminés ou ratés apparaîtront ici.</p>}
    </>
  )
}
