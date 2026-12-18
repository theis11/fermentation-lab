import { useState } from 'react'
import { Plus, Sprout } from 'lucide-react'
import { DEFAULT_FEED_DAYS, feedStatus, lastWeight, sortStocks, STOCK_LABEL } from '../hotel.ts'
import { parseNumber } from '../lots.ts'
import { fmtNum } from '../format.ts'
import { formatDuration } from '../status.ts'
import { Back, Empty } from '../ui.tsx'
import type { CultureEvent, CultureStock, StockType } from '../types.ts'

const TYPE_COLOR: Record<StockType, string> = { scoby: 'var(--kombucha)', 'grains-kefir': 'var(--kefir)', 'grains-kefir-eau': 'var(--water-kefir)', 'starter-yaourt': 'var(--yogurt)' }

export function feedText(c: CultureStock, events: CultureEvent[], now: number): { text: string; late: boolean } {
  const st = feedStatus(c, events, now)
  if (c.retired) return { text: 'Retirée de l’hôtel', late: false }
  if (st.nextAt == null) return { text: 'Pas de rappel de nourrissage', late: false }
  if (st.late) return { text: `À nourrir (depuis ${formatDuration((now - st.nextAt) / 3_600_000)})`, late: true }
  return { text: `Nourrir dans ${formatDuration((st.nextAt - now) / 3_600_000)}`, late: false }
}

export function StockCard({ c, events, now, onOpen }: { c: CultureStock; events: CultureEvent[]; now: number; onOpen: () => void }) {
  const f = feedText(c, events, now)
  const w = lastWeight(c, events)
  return (
    <button className="card lot" onClick={onOpen} style={c.retired ? { opacity: 0.6 } : undefined}>
      <div className="row">
        <span className="dot" style={{ background: TYPE_COLOR[c.type] }} />
        <div className="grow"><div className="t">{c.name}</div><div className="s">{STOCK_LABEL[c.type]}{w != null ? ` · ${fmtNum(w)} g` : ''}{c.origin ? ` · ${c.origin}` : ''}</div></div>
        <span className={`pill ${f.late ? 'danger' : 'info'}`}>{f.late ? 'À nourrir' : c.retired ? 'Retirée' : 'OK'}</span>
      </div>
      <div className="meta" style={{ marginTop: 8 }}>{f.text}</div>
    </button>
  )
}

/** Écran 7 : hôtel de cultures. */
export function Hotel({ stocks, events, now, back, open, onCreate }: {
  stocks: CultureStock[]; events: CultureEvent[]; now: number; back: () => void; open: (id: string) => void
  onCreate: (c: CultureStock, weightG?: number) => Promise<void>
}) {
  const [adding, setAdding] = useState(false)
  const [type, setType] = useState<StockType>('scoby')
  const [name, setName] = useState('')
  const [origin, setOrigin] = useState('')
  const [every, setEvery] = useState('')
  const [weight, setWeight] = useState('')
  const [err, setErr] = useState('')
  const sorted = sortStocks(stocks, events, now)

  async function create() {
    const days = parseNumber(every)
    const w = parseNumber(weight)
    if (days !== undefined && (Number.isNaN(days) || days < 1 || days > 365)) return setErr('Intervalle de nourrissage : entre 1 et 365 jours.')
    if (w !== undefined && (Number.isNaN(w) || w < 0 || w > 10_000)) return setErr('Poids invalide.')
    setErr('')
    const n = stocks.filter(s => s.type === type).length + 1
    await onCreate({
      id: crypto.randomUUID(), type, name: name.trim() || `${STOCK_LABEL[type]} n° ${n}`, createdAt: Date.now(),
      ...(origin.trim() ? { origin: origin.trim() } : {}),
      feedEveryDays: days ?? DEFAULT_FEED_DAYS[type],
    }, w)
    setAdding(false); setName(''); setOrigin(''); setEvery(''); setWeight('')
  }

  return (
    <>
      <Back onClick={back} />
      <div className="head">
        <h1 style={{ fontSize: '1.5rem' }}>Hôtel de cultures</h1>
        {!adding && <button className="fab" aria-label="Ajouter une culture" onClick={() => setAdding(true)}><Plus size={24} /></button>}
      </div>
      {adding && (
        <div className="card">
          <h2>Nouvelle culture</h2>
          <div className="seg wrap" role="radiogroup" aria-label="Type" style={{ marginBottom: 12 }}>
            {(Object.keys(STOCK_LABEL) as StockType[]).map(k => <button key={k} role="radio" aria-checked={type === k} className={type === k ? 'on' : ''} onClick={() => setType(k)}>{STOCK_LABEL[k]}</button>)}
          </div>
          <label className="field">Nom<input value={name} onChange={e => setName(e.target.value)} placeholder={`${STOCK_LABEL[type]} n° ${stocks.filter(s => s.type === type).length + 1}`} /></label>
          <label className="field">Origine<input value={origin} onChange={e => setOrigin(e.target.value)} placeholder="don, achat, lot précédent…" /></label>
          <div className="two">
            <label className="field">Nourrir tous les (jours)<input inputMode="numeric" value={every} onChange={e => setEvery(e.target.value)} placeholder={String(DEFAULT_FEED_DAYS[type])} /></label>
            <label className="field">Poids (g)<input inputMode="decimal" value={weight} onChange={e => setWeight(e.target.value)} placeholder="facultatif" /></label>
          </div>
          {err && <p className="warn" role="alert">{err}</p>}
          <p className="meta" style={{ marginBottom: 8 }}>Intervalle indicatif, à adapter à ta pratique.</p>
          <div className="btns"><button onClick={create}>Ajouter à l’hôtel</button><button onClick={() => setAdding(false)}>Annuler</button></div>
        </div>
      )}
      {sorted.length === 0 && !adding
        ? <Empty icon={<Sprout size={40} />} action={<button onClick={() => setAdding(true)}>Ajouter une culture</button>}>L’hôtel est vide.<br />Enregistre tes SCOBY, grains de kéfir et ferments pour suivre leur nourrissage.</Empty>
        : sorted.map(c => <StockCard key={c.id} c={c} events={events} now={now} onOpen={() => open(c.id)} />)}
    </>
  )
}
