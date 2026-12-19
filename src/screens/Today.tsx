import { ChevronRight, Plus, Sprout } from 'lucide-react'
import { feedStatus, sortStocks } from '../hotel.ts'
import { StockCard } from './Hotel.tsx'
import { computeStatus, sortByUrgency } from '../status.ts'
import { Empty, LotCard } from '../ui.tsx'
import type { CultureEvent, CultureStock, Lot, LotEvent, Photo } from '../types.ts'

export function Today({ lots, events, now, open, onNew, covers, stocks, stockEvents, openHotel, openStock, restock = 0, openShopping }: {
  lots: Lot[]; events: Map<string, LotEvent[]>; now: number; open: (id: string) => void; onNew: () => void; covers: Map<string, Photo>
  stocks: CultureStock[]; stockEvents: CultureEvent[]; openHotel: () => void; openStock: (id: string) => void
  restock?: number; openShopping?: () => void
}) {
  const activeStocks = stocks.filter(s => !s.retired)
  const hungry = sortStocks(activeStocks, stockEvents, now).filter(s => feedStatus(s, stockEvents, now).late)
  const active = sortByUrgency(lots.filter(l => !l.archived).map(l => ({ lot: l, status: computeStatus(l, events.get(l.id) ?? [], now) })))
  const toCheck = active.filter(a => a.status.key === 'late' || a.status.key === 'ready' || a.status.key === 'over').length
  const over = active.filter(a => a.status.key === 'over')
  return (
    <>
      <div className="head">
        <div><p className="date">{new Date(now).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>Aujourd’hui</h1></div>
        <button className="fab" aria-label="Nouveau lot" onClick={onNew}><Plus size={24} /></button>
      </div>
      {active.length === 0 ? (
        <Empty icon={<Sprout size={40} />} action={<button onClick={onNew}>Démarrer un lot</button>}>
          Aucun lot en cours.<br />Kombucha, kéfir ou yaourt : démarre ton premier lot.
        </Empty>
      ) : (
        <>
          <p className="meta">{active.length} lot{active.length > 1 ? 's' : ''} actif{active.length > 1 ? 's' : ''}{toCheck ? ` · ${toCheck} à contrôler` : ''}</p>
          {over.map(a => (
            <div key={'over' + a.lot.id} role="alert">
              <button className="banner" onClick={() => open(a.lot.id)} style={{ width: '100%', textAlign: 'left', fontWeight: 400 }}>
                <span className="grow"><b>{a.lot.name} : trop fermenté.</b> Dernier pH sous {String(a.lot.profile.phTooAcid).replace('.', ',')}. Produit très acide : à arrêter ou à goûter avec prudence.</span>
              </button>
            </div>
          ))}
          <h2 className="section">{toCheck ? 'À faire maintenant' : 'En cours'}</h2>
          {active.map(a => <LotCard key={a.lot.id} lot={a.lot} events={events.get(a.lot.id) ?? []} now={now} cover={covers.get(a.lot.id)} onOpen={() => open(a.lot.id)} />)}
        </>
      )}
      <h2 className="section section-h"><button className="section section-link" onClick={openHotel}>
        <span>Hôtel de cultures{activeStocks.length ? ` · ${activeStocks.length}` : ''}{hungry.length ? ` · ${hungry.length} à nourrir` : ''}</span><ChevronRight size={16} aria-hidden="true" />
      </button></h2>
      {hungry.map(s => <StockCard key={s.id} c={s} events={stockEvents} now={now} onOpen={() => openStock(s.id)} />)}
      {activeStocks.length === 0 && <p className="meta">Aucune culture enregistrée. Ajoute ton SCOBY ou tes grains pour un rappel de nourrissage.</p>}
      {restock > 0 && openShopping && <h2 className="section section-h"><button className="section section-link" onClick={openShopping}>
        <span>Courses · {restock} ingrédient{restock > 1 ? 's' : ''} à racheter</span><ChevronRight size={16} aria-hidden="true" />
      </button></h2>}
    </>
  )
}
