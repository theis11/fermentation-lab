import { useId, useState } from 'react'
import { AlertTriangle, Zap } from 'lucide-react'
import { checkMeasure, type MeasureCheck } from '../lots.ts'
import { parseQuickEntry, quickToMeasureInput } from '../quick.ts'
import type { Lot, LotEvent } from '../types.ts'

/** Saisie rapide en une ligne (« pH 3,4 temp 24 ») : mesure datée de maintenant, mêmes contrôles que l'écran 4. */
export function QuickEntry({ lot, onSave }: { lot: Lot; onSave: (e: Omit<LotEvent, 'id'>) => Promise<boolean> }) {
  const id = useId()
  const [text, setText] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [pending, setPending] = useState<MeasureCheck | null>(null)

  async function submit(force = false) {
    const parsed = parseQuickEntry(text)
    if (parsed.errors.length) { setErrors(parsed.errors); setPending(null); return }
    const now = Date.now()
    const r = checkMeasure(lot, quickToMeasureInput(parsed.values, now), now)
    if (r.errors.length || !r.event) { setErrors(r.errors); setPending(null); return }
    if (r.warnings.length && !force) { setErrors([]); setPending(r); return }
    if (await onSave(r.event)) { setText(''); setErrors([]); setPending(null) }
  }

  return (
    <form className="quick" onSubmit={e => { e.preventDefault(); submit() }}>
      <label className="field" style={{ marginBottom: 0 }} htmlFor={id}>Saisie rapide</label>
      <div className="quick-row">
          <input id={id} value={text} onChange={e => { setText(e.target.value); setPending(null); setErrors([]) }} placeholder={lot.culture === 'kombucha' ? 'pH 3,4 temp 24 scoby 180 g' : lot.culture === 'waterKefir' ? 'pH 3,8 temp 22' : 'pH 4,4 temp 22'} enterKeyHint="send" autoCapitalize="off" autoCorrect="off" />
          <button type="submit" aria-label="Enregistrer la saisie rapide"><Zap size={18} /></button>
      </div>
      {errors.length > 0 && <ul className="errors" role="alert" style={{ marginTop: 8 }}>{errors.map(e => <li key={e}>{e}</li>)}</ul>}
      {pending && (
        <div className="confirm" role="alert" style={{ marginTop: 8 }}>
          {pending.warnings.map(w => <p key={w}><AlertTriangle size={16} style={{ verticalAlign: '-3px', marginRight: 6, color: 'var(--danger)' }} />{w}</p>)}
          <div className="btns"><button type="button" onClick={() => submit(true)}>Enregistrer quand même</button><button type="button" onClick={() => setPending(null)}>Corriger</button></div>
        </div>
      )}
    </form>
  )
}
