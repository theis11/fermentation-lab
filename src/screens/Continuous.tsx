import { useState } from 'react'
import { Droplets, GlassWater } from 'lucide-react'
import { fmtNum } from '../format.ts'
import { continuousState, drawShare, readDraw, readinessText, readRefill, READINESS_LABEL, type DrawForm, type RefillForm } from '../continuous.ts'
import type { Lot, LotEvent } from '../types.ts'

const pill = { first: 'info', measure: 'info', wait: 'danger', ok: 'ok' } as const

/** Kombucha continu : état du fût, prélèvement, réapprovisionnement. */
export function ContinuousPanel({ lot, events, now, color, onSave }: {
  lot: Lot; events: LotEvent[]; now: number; color: string
  onSave: (e: Omit<LotEvent, 'id' | 'lotId' | 'at'>) => Promise<boolean>
}) {
  const s = continuousState(lot, events, now)
  const [mode, setMode] = useState<'draw' | 'refill' | null>(null)
  const [draw, setDraw] = useState<DrawForm>({ volume: '', note: '' })
  const [refill, setRefill] = useState<RefillForm>({ volume: '', sugar: '', tea: '', note: '' })
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const open = (m: 'draw' | 'refill') => { setMode(mode === m ? null : m); setErrors([]) }

  async function submit() {
    const r = mode === 'draw' ? readDraw(draw, s) : readRefill(refill)
    setErrors(r.errors)
    if (!r.value) return
    setBusy(true)
    try {
      if (await onSave(r.value)) {
        setMode(null)
        setDraw({ volume: '', note: '' }); setRefill({ volume: '', sugar: '', tea: '', note: '' })
      }
    } finally { setBusy(false) }
  }

  const share = mode === 'draw' ? drawShare(Number(draw.volume.replace(',', '.')), s) : null
  return (
    <div className="card continuous" style={{ borderLeftColor: color }}>
      <div className="continuous-head">
        <h2>Fermentation continue</h2>
        <span className={`pill ${pill[s.readiness]}`}>{READINESS_LABEL[s.readiness]}</span>
      </div>
      <p>{readinessText(s, lot)}</p>
      <div className="params">
        {s.volumeL != null && <><span>Dans le fût</span><span>{fmtNum(s.volumeL)} L</span></>}
        <span>Prélevé</span><span>{s.draws ? `${fmtNum(s.drawnL)} L en ${s.draws} fois` : 'rien pour l’instant'}</span>
        <span>Ajouté</span><span>{s.refills ? `${fmtNum(s.refillL)} L en ${s.refills} fois` : 'rien pour l’instant'}</span>
      </div>
      {s.volumeL == null && <p className="meta">Volume de départ inconnu : le volume du fût n’est pas suivi.</p>}
      <div className="btns"><div className="two">
        <button className="ghost" aria-expanded={mode === 'draw'} onClick={() => open('draw')}><GlassWater size={16} aria-hidden="true" /> Prélever</button>
        <button className="ghost" aria-expanded={mode === 'refill'} onClick={() => open('refill')}><Droplets size={16} aria-hidden="true" /> Réapprovisionner</button>
      </div></div>
      {mode === 'draw' && (
        <div className="continuous-form">
          {s.readiness !== 'ok' && <p className="warn">{readinessText(s, lot)}</p>}
          <label className="field">Volume prélevé (L)<input inputMode="decimal" value={draw.volume} onChange={e => setDraw({ ...draw, volume: e.target.value })} /></label>
          {share != null && share > 0 && share <= 1 && <p className="meta">Soit {Math.round(share * 100)} % du fût.</p>}
          <label className="field">Note<input value={draw.note} onChange={e => setDraw({ ...draw, note: e.target.value })} placeholder="facultatif : bouteilles, goût…" /></label>
          {errors.length > 0 && <div role="alert"><ul className="errors">{errors.map(e => <li key={e}>{e}</li>)}</ul></div>}
          <div className="btns"><button onClick={submit} disabled={busy}>Enregistrer le prélèvement</button></div>
        </div>
      )}
      {mode === 'refill' && (
        <div className="continuous-form">
          <label className="field">Volume de thé sucré ajouté (L)<input inputMode="decimal" value={refill.volume} onChange={e => setRefill({ ...refill, volume: e.target.value })} /></label>
          <div className="two">
            <label className="field">Sucre (g)<input inputMode="decimal" value={refill.sugar} onChange={e => setRefill({ ...refill, sugar: e.target.value })} placeholder="facultatif" /></label>
            <label className="field">Thé (g)<input inputMode="decimal" value={refill.tea} onChange={e => setRefill({ ...refill, tea: e.target.value })} placeholder="facultatif" /></label>
          </div>
          <label className="field">Note<input value={refill.note} onChange={e => setRefill({ ...refill, note: e.target.value })} placeholder="facultatif" /></label>
          <p className="meta">Le thé sucré ajouté fait remonter le pH : mesure-le de nouveau avant le prochain prélèvement. Sucre et thé sont décomptés du stock s’ils y sont reliés.</p>
          {errors.length > 0 && <div role="alert"><ul className="errors">{errors.map(e => <li key={e}>{e}</li>)}</ul></div>}
          <div className="btns"><button onClick={submit} disabled={busy}>Enregistrer l’ajout</button></div>
        </div>
      )}
    </div>
  )
}
