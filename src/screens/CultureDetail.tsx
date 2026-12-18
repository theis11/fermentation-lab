import { useState } from 'react'
import { cultureHistory, feedStatus, lastWeight, STOCK_LABEL } from '../hotel.ts'
import { parseNumber } from '../lots.ts'
import { CULTURES } from '../profiles.ts'
import { fmtDate, fmtNum } from '../format.ts'
import { Back } from '../ui.tsx'
import { feedText } from './Hotel.tsx'
import type { CultureEvent, CultureEventType, CultureStock, Lot } from '../types.ts'

const EVENT_LABEL: Record<CultureEventType, string> = { creation: 'Ajoutée à l’hôtel', nourrissage: 'Nourrie', pesee: 'Pesée', note: 'Note', retrait: 'Retirée de l’hôtel' }

export function CultureDetail({ c, events, lots, now, back, openLot, onEvent, onUpdate }: {
  c: CultureStock; events: CultureEvent[]; lots: Lot[]; now: number; back: () => void; openLot: (id: string) => void
  onEvent: (e: Omit<CultureEvent, 'id' | 'cultureId'>) => Promise<void>
  onUpdate: (c: CultureStock) => Promise<void>
}) {
  const [weight, setWeight] = useState('')
  const [note, setNote] = useState('')
  const [every, setEvery] = useState(c.feedEveryDays ? String(c.feedEveryDays) : '')
  const [err, setErr] = useState('')
  const st = feedStatus(c, events, now)
  const f = feedText(c, events, now)
  const w = lastWeight(c, events)
  const history = cultureHistory(c, events, lots)

  async function feed() {
    const g = parseNumber(weight)
    if (g !== undefined && (Number.isNaN(g) || g < 0 || g > 10_000)) return setErr('Poids invalide.')
    setErr('')
    await onEvent({ at: Date.now(), type: 'nourrissage', ...(g != null ? { weightG: g } : {}), ...(note.trim() ? { text: note.trim() } : {}) })
    setWeight(''); setNote('')
  }
  async function record(type: 'pesee' | 'note') {
    const g = parseNumber(weight)
    if (type === 'pesee' && (g === undefined || Number.isNaN(g) || g < 0 || g > 10_000)) return setErr('Saisis un poids valide.')
    if (type === 'note' && !note.trim()) return setErr('Saisis une note.')
    setErr('')
    await onEvent({ at: Date.now(), type, ...(type === 'pesee' ? { weightG: g } : { text: note.trim() }) })
    setWeight(''); setNote('')
  }
  async function saveEvery() {
    const d = parseNumber(every)
    if (d !== undefined && (Number.isNaN(d) || d < 1 || d > 365)) return setErr('Intervalle : entre 1 et 365 jours (vide : pas de rappel).')
    setErr('')
    const { feedEveryDays: _old, ...rest } = c
    await onUpdate(d === undefined ? rest : { ...rest, feedEveryDays: d })
  }

  return (
    <>
      <Back onClick={back} />
      <div className="head"><div><h1 style={{ fontSize: '1.5rem' }}>{c.name}</h1><p className="date">{STOCK_LABEL[c.type]} · depuis le {fmtDate(c.createdAt)}{c.origin ? ` · ${c.origin}` : ''}</p></div><span className={`pill ${f.late ? 'danger' : 'info'}`}>{f.late ? 'À nourrir' : c.retired ? 'Retirée' : 'OK'}</span></div>
      <div className="tiles">
        <div className="tile"><small>Dernier repas</small><b style={{ fontSize: '1rem' }}>{fmtDate(st.lastAt)}</b></div>
        <div className="tile"><small>Prochain</small><b style={{ fontSize: '1rem', color: f.late ? 'var(--danger)' : undefined }}>{st.nextAt ? fmtDate(st.nextAt) : '—'}</b></div>
        <div className="tile"><small>Poids</small><b>{w != null ? `${fmtNum(w)} g` : '—'}</b></div>
      </div>
      {!c.retired && (
        <div className="card">
          <h2>Nourrir, peser, noter</h2>
          <div className="two" style={{ marginTop: 8 }}>
            <label className="field">Poids (g)<input inputMode="decimal" value={weight} onChange={e => setWeight(e.target.value)} placeholder={w != null ? String(w) : 'facultatif'} /></label>
            <label className="field">Note<input value={note} onChange={e => setNote(e.target.value)} placeholder="sucre, lait, aspect…" /></label>
          </div>
          {err && <p className="warn" role="alert">{err}</p>}
          <div className="btns">
            <button onClick={feed}>Nourrie maintenant</button>
            <div className="two"><button className="ghost" onClick={() => record('pesee')}>Enregistrer le poids</button><button className="ghost" onClick={() => record('note')}>Ajouter la note</button></div>
          </div>
        </div>
      )}
      {!c.retired && (
        <div className="card">
          <h2>Rappel de nourrissage</h2>
          <label className="field" style={{ marginTop: 8 }}>Tous les (jours, vide : aucun rappel)<input inputMode="numeric" value={every} onChange={e => setEvery(e.target.value)} placeholder="aucun" /></label>
          <button onClick={saveEvery}>Enregistrer l’intervalle</button>
        </div>
      )}
      <div className="card">
        <h2>Historique</h2>
        {history.length === 0 ? <p>Rien pour l’instant.</p> : history.map(h => h.kind === 'lot' ? (
          <button key={'l' + h.lot.id} className="ev link" onClick={() => openLot(h.lot.id)}><span>Lot « {h.lot.name} » ({CULTURES[h.lot.culture].label})</span><span>{fmtDate(h.at)}</span></button>
        ) : (
          <div className="ev" key={h.event.id}><span>{EVENT_LABEL[h.event.type]}{h.event.weightG != null ? ` · ${fmtNum(h.event.weightG)} g` : ''}{h.event.text ? ` · ${h.event.text}` : ''}</span><span>{fmtDate(h.at)}</span></div>
        ))}
      </div>
      {!c.retired && <div className="btns"><button className="danger" onClick={() => { if (confirm('Retirer cette culture de l’hôtel ? Son historique est conservé.')) onUpdate({ ...c, retired: true }).then(() => onEvent({ at: Date.now(), type: 'retrait' })) }}>Retirer de l’hôtel</button></div>}
    </>
  )
}
