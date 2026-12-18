import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { CULTURES } from '../profiles.ts'
import { checkMeasure, type MeasureCheck } from '../lots.ts'
import { fromLocalInput, toLocalInput } from '../format.ts'
import { Back } from '../ui.tsx'
import type { Lot, LotEvent } from '../types.ts'

/** Écran 4 : saisie d'une mesure, clavier numérique, avertissement à confirmer si le pH sort des seuils du lot. */
export function AddMeasure({ lot, back, onSave }: { lot: Lot; back: () => void; onSave: (e: Omit<LotEvent, 'id'>) => Promise<void> }) {
  const c = CULTURES[lot.culture]
  const [ph, setPh] = useState('')
  const [temp, setTemp] = useState('')
  const [scoby, setScoby] = useState('')
  const [pellicle, setPellicle] = useState('')
  const [note, setNote] = useState('')
  const [at, setAt] = useState(() => toLocalInput(Date.now()))
  const [check, setCheck] = useState<MeasureCheck | null>(null)
  const [busy, setBusy] = useState(false)

  const input = () => ({ ph, tempC: temp, scobyG: scoby, pellicle, note, at: fromLocalInput(at) })
  // Toute modification annule une confirmation en attente.
  const edit = (fn: (v: string) => void) => (e: { target: { value: string } }) => { fn(e.target.value); setCheck(null) }

  async function save(force: boolean) {
    const r = checkMeasure(lot, input(), Date.now())
    setCheck(r)
    if (r.errors.length || !r.event) return
    if (r.warnings.length && !force) return
    setBusy(true)
    try { await onSave(r.event) } finally { setBusy(false) }
  }

  const pending = check && !check.errors.length && check.warnings.length > 0
  return (
    <>
      <Back onClick={back} />
      <div className="head"><div><h1 style={{ fontSize: '1.5rem' }}>Ajouter une mesure</h1><p className="date">{lot.name} · {c.label}</p></div></div>
      <div className="two">
        <label className="field">pH<input inputMode="decimal" enterKeyHint="next" autoFocus value={ph} onChange={edit(setPh)} placeholder="3,4" /></label>
        <label className="field">Température (°C)<input inputMode="decimal" enterKeyHint="next" value={temp} onChange={edit(setTemp)} placeholder={String(lot.tempC).replace('.', ',')} /></label>
      </div>
      {lot.culture === 'kombucha' && (
        <>
          <label className="field">Poids du SCOBY (g)<input inputMode="decimal" value={scoby} onChange={edit(setScoby)} placeholder={lot.params.scobyG != null ? String(lot.params.scobyG) : 'facultatif'} /></label>
          <label className="field">Note de pellicule<input value={pellicle} onChange={edit(setPellicle)} placeholder="nouvelle pellicule, épaisseur, taches…" /></label>
        </>
      )}
      <label className="field">Note<input value={note} onChange={edit(setNote)} placeholder="goût, odeur…" /></label>
      <label className="field">Date et heure<input type="datetime-local" value={at} max={toLocalInput(Date.now())} onChange={edit(setAt)} /></label>

      {check?.errors.length ? <ul className="errors" role="alert">{check.errors.map(e => <li key={e}>{e}</li>)}</ul> : null}
      {pending && (
        <div className="confirm" role="alert">
          {check.warnings.map(w => <p key={w}><AlertTriangle size={16} style={{ verticalAlign: '-3px', marginRight: 6, color: 'var(--danger)' }} />{w}</p>)}
          <p className="meta">Seuils indicatifs, réglés dans le profil du lot. Ce n’est pas un avis médical.</p>
          <div className="btns">
            <button onClick={() => save(true)} disabled={busy}>Enregistrer quand même</button>
            <button onClick={() => setCheck(null)}>Corriger</button>
          </div>
        </div>
      )}
      {!pending && <div className="btns"><button onClick={() => save(false)} disabled={busy}>Enregistrer</button></div>}
    </>
  )
}
