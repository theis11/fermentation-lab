import { Plus, Sprout } from 'lucide-react'
import { computeStatus, sortByUrgency } from '../status.ts'
import { Empty, LotCard } from '../ui.tsx'
import type { Lot, LotEvent } from '../types.ts'

export function Today({ lots, events, now, open, onNew }: { lots: Lot[]; events: Map<string, LotEvent[]>; now: number; open: (id: string) => void; onNew: () => void }) {
  const active = sortByUrgency(lots.filter(l => !l.archived).map(l => ({ lot: l, status: computeStatus(l, events.get(l.id) ?? [], now) })))
  const toCheck = active.filter(a => a.status.key === 'late' || a.status.key === 'ready').length
  return (
    <>
      <div className="head">
        <div><p className="date">{new Date(now).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>Aujourd’hui</h1></div>
        <button className="fab" aria-label="Nouveau lot" onClick={onNew}><Plus size={24} /></button>
      </div>
      {active.length === 0 ? (
        <Empty icon={<Sprout size={40} />} action={<button onClick={onNew}>Démarrer un lot</button>}>
          Aucun lot en cours.<br />Kombucha, kéfir de lait ou yaourt : démarre ton premier lot.
        </Empty>
      ) : (
        <>
          <p className="meta">{active.length} lot{active.length > 1 ? 's' : ''} actif{active.length > 1 ? 's' : ''}{toCheck ? ` · ${toCheck} à contrôler` : ''}</p>
          <div className="section">À faire maintenant</div>
          {active.map(a => <LotCard key={a.lot.id} lot={a.lot} events={events.get(a.lot.id) ?? []} now={now} onOpen={() => open(a.lot.id)} />)}
        </>
      )}
    </>
  )
}
