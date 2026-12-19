import { useState, type ReactNode } from 'react'
import { CULTURES } from '../profiles.ts'
import { newLot, parseNumber } from '../lots.ts'
import { fromLocalInput, toLocalInput } from '../format.ts'
import { Back, CultureIcon } from '../ui.tsx'
import { applySuggestion, type Suggestion } from '../suggest.ts'
import { formatDuration } from '../status.ts'
import type { Culture, CultureStock, Lot, LotParams } from '../types.ts'
import { STOCK_FOR, STOCK_LABEL } from '../hotel.ts'

type Fields = 'temp' | 'vol' | 'scoby' | 'tea' | 'sugar' | 'grains' | 'milk' | 'hours'
const LABELS: Record<Fields, string> = { temp: 'Température prévue', vol: 'Volume', scoby: 'Poids du SCOBY', tea: 'Thé', sugar: 'Sucre', grains: 'Grains', milk: 'Lait', hours: 'Durée d’incubation' }

export function NewLot({ count, suggest, stocks, onCreate, onCancel, quick }: { quick?: ReactNode; count: number; suggest: (c: Culture) => Suggestion | null; stocks: CultureStock[]; onCreate: (l: Lot) => Promise<void>; onCancel: () => void }) {
  const [culture, setCulture] = useState<Culture>('kombucha')
  const [name, setName] = useState('')
  const [start, setStart] = useState(() => toLocalInput(Date.now()))
  const [f, setF] = useState<Record<Fields, string>>({ temp: '', vol: '', scoby: '', tea: '', sugar: '', grains: '', milk: '', hours: '' })
  const [pellicle, setPellicle] = useState('')
  const [useSuggestion, setUseSuggestion] = useState(false)
  const [continuous, setContinuous] = useState(false)
  const [stockId, setStockId] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const c = CULTURES[culture]
  const sug = (culture === 'kefir' || culture === 'kombucha') && continuous ? null : suggest(culture)
  const set = (k: Fields) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }))

  function num(k: Fields, errs: string[]): number | undefined {
    const v = parseNumber(f[k])
    if (v === undefined) return undefined
    if (Number.isNaN(v) || v < 0) { errs.push(`${LABELS[k]} : nombre invalide.`); return undefined }
    return v
  }

  async function submit() {
    const errs: string[] = []
    const now = Date.now()
    const startedAt = fromLocalInput(start)
    if (Number.isNaN(startedAt)) errs.push('Date de démarrage invalide.')
    else if (startedAt > now + 60_000) errs.push('La date de démarrage ne peut pas être dans le futur.')
    const tempC = num('temp', errs) ?? c.defaultTempC
    const params: LotParams = {}
    const vol = num('vol', errs); if (vol != null) params.volumeL = vol
    if (culture === 'kombucha') {
      const s = num('scoby', errs); if (s != null) params.scobyG = s
      const t = num('tea', errs); if (t != null) params.teaG = t
      const su = num('sugar', errs); if (su != null) params.sugarG = su
      if (pellicle.trim()) params.pellicleNote = pellicle.trim()
    }
    if (culture === 'kefir') {
      const g = num('grains', errs); if (g != null) params.grainsG = g
      const m = num('milk', errs); if (m != null) params.milkMl = m
    }
    if (culture === 'waterKefir') {
      const g = num('grains', errs); if (g != null) params.grainsG = g
      const su = num('sugar', errs); if (su != null) params.sugarG = su
    }
    const hours = culture === 'yogurt' ? num('hours', errs) : undefined
    if (hours != null && (hours < 1 || hours > 24)) errs.push('Durée d’incubation : entre 1 et 24 h.')
    setErrors(errs)
    if (errs.length) return
    const lot = newLot({ id: crypto.randomUUID(), culture, name: name.trim() || `${c.label} n° ${count + 1}`, startedAt: Math.min(startedAt, now), tempC, params })
    // Yaourt : la durée saisie remplace la durée minimale du profil copié (valeur par défaut modifiable).
    if (hours != null) lot.profile = { ...lot.profile, minHours: hours, maxHours: Math.max(hours + 2, lot.profile.maxHours) }
    else if (sug && useSuggestion) lot.profile = applySuggestion(lot.profile, sug)
    if ((culture === 'kefir' || culture === 'kombucha') && continuous) lot.continuous = true
    const stock = stocks.find(s => s.id === stockId && s.type === STOCK_FOR[culture] && !s.retired)
    if (stock) lot.cultureId = stock.id
    setBusy(true)
    try { await onCreate(lot) } finally { setBusy(false) }
  }

  return (
    <>
      <Back onClick={onCancel} />
      <div className="head"><h1>Nouveau lot</h1></div>
      {quick}
      <div className="pick" role="radiogroup" aria-label="Culture">
        {(Object.keys(CULTURES) as Culture[]).map(k => (
          <button key={k} role="radio" aria-checked={culture === k} className={culture === k ? 'on' : ''} style={{ ['--c' as string]: CULTURES[k].color }} onClick={() => setCulture(k)}>
            <CultureIcon culture={k} /><span className="pk-t">{CULTURES[k].label}</span><small>{CULTURES[k].hint}</small>
          </button>
        ))}
      </div>
      {sug && (
        <div className="suggest">
          <p>D’après tes {sug.count} derniers lots terminés : <b>{formatDuration(sug.medianH)}</b> en médiane{sug.minH !== sug.maxH ? ` (de ${formatDuration(sug.minH)} à ${formatDuration(sug.maxH)})` : ''}.</p>
          <label className="check-row"><input type="checkbox" checked={useSuggestion} onChange={e => setUseSuggestion(e.target.checked)} />Utiliser comme durée cible de ce lot</label>
        </div>
      )}
      <label className="field">Nom<input value={name} onChange={e => setName(e.target.value)} placeholder={`${c.label} n° ${count + 1}`} /></label>
      {stocks.some(s => s.type === STOCK_FOR[culture] && !s.retired) && (
        <label className="field">{STOCK_LABEL[STOCK_FOR[culture]]} utilisé (hôtel)
          <select value={stockId} onChange={e => setStockId(e.target.value)}>
            <option value="">Aucun</option>
            {stocks.filter(s => s.type === STOCK_FOR[culture] && !s.retired).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      )}
      <label className="field">Démarrage<input type="datetime-local" value={start} max={toLocalInput(Date.now())} onChange={e => setStart(e.target.value)} /></label>
      <div className="two">
        <label className="field">Température prévue (°C)<input inputMode="decimal" value={f.temp} onChange={set('temp')} placeholder={String(c.defaultTempC)} /></label>
        <label className="field">Volume (L)<input inputMode="decimal" value={f.vol} onChange={set('vol')} placeholder="facultatif" /></label>
      </div>
      {culture === 'kombucha' && (
        <>
          <div className="two">
            <label className="field">Poids du SCOBY (g)<input inputMode="decimal" value={f.scoby} onChange={set('scoby')} placeholder="facultatif" /></label>
            <label className="field">Thé (g)<input inputMode="decimal" value={f.tea} onChange={set('tea')} placeholder="facultatif" /></label>
          </div>
          <label className="field">Sucre (g)<input inputMode="decimal" value={f.sugar} onChange={set('sugar')} placeholder="facultatif" /></label>
          <label className="field">Note de pellicule<input value={pellicle} onChange={e => setPellicle(e.target.value)} placeholder="épaisseur, couleur, aspect…" /></label>
          <label className="check-row" style={{ marginBottom: 12 }}><input type="checkbox" checked={continuous} onChange={e => setContinuous(e.target.checked)} />Fermentation continue (fût à robinet : prélèvements et réapprovisionnements, sans seconde fermentation du fût)</label>
          {continuous && <p className="meta" style={{ marginTop: -4 }}>La première fermentation garde sa durée ; ensuite, le pH mesuré depuis le dernier ajout indique quand prélever. Note le volume de départ pour suivre le fût.</p>}
        </>
      )}
      {culture === 'kefir' && (
        <label className="check-row" style={{ marginBottom: 12 }}><input type="checkbox" checked={continuous} onChange={e => setContinuous(e.target.checked)} />Fermentation continue (sans limite de durée ni rappel de fin)</label>
      )}
      {culture === 'kefir' && (
        <div className="two">
          <label className="field">Grains (g)<input inputMode="decimal" value={f.grains} onChange={set('grains')} placeholder="facultatif" /></label>
          <label className="field">Lait (mL)<input inputMode="decimal" value={f.milk} onChange={set('milk')} placeholder="facultatif" /></label>
        </div>
      )}
      {culture === 'waterKefir' && (
        <div className="two">
          <label className="field">Grains (g)<input inputMode="decimal" value={f.grains} onChange={set('grains')} placeholder="facultatif" /></label>
          <label className="field">Sucre (g)<input inputMode="decimal" value={f.sugar} onChange={set('sugar')} placeholder="facultatif" /></label>
        </div>
      )}
      {culture === 'yogurt' && (
        <label className="field">Durée d’incubation (h)<input inputMode="decimal" value={f.hours} onChange={set('hours')} placeholder="4" /></label>
      )}
      {errors.length > 0 && <div role="alert"><ul className="errors">{errors.map(e => <li key={e}>{e}</li>)}</ul></div>}
      <p className="meta">Durées et seuils de pH : valeurs par défaut indicatives, copiées dans le lot. Ce n’est pas un avis médical.</p>
      <div className="btns"><button onClick={submit} disabled={busy}>Démarrer le lot</button></div>
    </>
  )
}
