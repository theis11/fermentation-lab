import { useId, useState } from 'react'
import {
  RECIPES, VOLUME_PRESETS, ingredients, parseDecimal, checkVolume, KITCHEN_NOTE,
  secondFermentation, checkF2, F2_DEFAULTS, F2_NOTES, BOTTLE_PRESETS, type F2Input, type Ingredient,
} from '../calc.ts'
import { fmtNum } from '../format.ts'
import type { Culture } from '../types.ts'
import { CulturePicker, Sources } from './PhGuide.tsx'

export function Calculators() {
  const [tool, setTool] = useState<'ing' | 'f2'>('ing')
  return (
    <>
      <div className="chips" role="group" aria-label="Calculateur">
        <button className={tool === 'ing' ? 'on' : ''} aria-pressed={tool === 'ing'} onClick={() => setTool('ing')}>Ingrédients par volume</button>
        <button className={tool === 'f2' ? 'on' : ''} aria-pressed={tool === 'f2'} onClick={() => setTool('f2')}>Seconde fermentation</button>
      </div>
      {tool === 'ing' ? <IngredientsCalc /> : <F2Calc />}
    </>
  )
}

/** Champ décimal (virgule acceptée) ; garde la saisie brute pour ne pas gêner la frappe. */
function Num({ label, value, onChange, suffix, error }: { label: string; value: string; onChange: (s: string) => void; suffix?: string; error?: boolean }) {
  const id = useId()
  return (
    <div className="field num">
      <label htmlFor={id}>{label}</label>
      <div className="num-row">
        <input id={id} inputMode="decimal" value={value} aria-invalid={error || undefined} onChange={e => onChange(e.target.value)} />
        {suffix && <span>{suffix}</span>}
      </div>
    </div>
  )
}

const n = (x: number) => fmtNum(Math.round(x * 10) / 10)
const str = (x: number) => fmtNum(x)
/** 3600 mL → « 3,6 L » ; en dessous d'un litre, en mL ou en g. */
const qty = (x: number, unit: string) => (unit === 'mL' && x >= 1000 ? `${n(x / 1000)} L` : `${n(x)} ${unit}`)

function IngredientsCalc() {
  const [culture, setCulture] = useState<Culture>('kombucha')
  const [preset, setPreset] = useState<number | 'free'>(1)
  const [free, setFree] = useState('1,5')
  const [ratios, setRatios] = useState<Partial<Record<Ingredient, string>>>({})
  const volume = preset === 'free' ? parseDecimal(free) : preset
  const volErr = checkVolume(volume)
  const recipe = RECIPES[culture]
  const overrides: Partial<Record<Ingredient, number>> = {}
  const ratioErr: string[] = []
  for (const r of recipe) {
    const raw = ratios[r.key]
    if (raw == null) continue
    const v = parseDecimal(raw)
    if (Number.isNaN(v) || v < r.min || v > r.max) ratioErr.push(`${r.label} : entre ${str(r.min)} et ${str(r.max)} ${r.percent ? '%' : `${r.unit}/L`}.`)
    else overrides[r.key] = v
  }
  const lines = volErr ? [] : ingredients(culture, volume, overrides)
  const changed = Object.keys(ratios).length > 0
  return (
    <>
      <CulturePicker value={culture} onChange={c => { setCulture(c); setRatios({}) }} />
      <div className="card">
        <h2>Volume de produit fini</h2>
        <div className="seg" role="group" aria-label="Volume">
          {VOLUME_PRESETS.map(v => <button key={v} className={preset === v ? 'on' : ''} aria-pressed={preset === v} onClick={() => setPreset(v)}>{v} L</button>)}
          <button className={preset === 'free' ? 'on' : ''} aria-pressed={preset === 'free'} onClick={() => setPreset('free')}>Autre</button>
        </div>
        {preset === 'free' && <Num label="Volume libre" value={free} onChange={setFree} suffix="L" error={!!volErr} />}
        {volErr && <p className="warn" role="alert">{volErr}</p>}
      </div>
      {!volErr && (
        <div className="card">
          <h2>Pour {n(volume)} L</h2>
          <table className="table calc">
            <thead><tr><th>Ingrédient</th><th>Quantité</th></tr></thead>
            <tbody>
              {lines.map(l => <tr key={l.key}><td>{l.label}</td><td><strong className="q">{qty(l.amount, l.unit)}</strong>{l.kitchen !== '—' && <span className="kit">{l.kitchen}</span>}</td></tr>)}
            </tbody>
          </table>
          <p className="meta">{KITCHEN_NOTE}</p>
        </div>
      )}
      <div className="card">
        <h2>Proportions</h2>
        {recipe.map(r => (
          <div key={r.key} className="ratio">
            <Num label={`${r.label} (${r.percent ? '% du volume' : `${r.unit} par litre`})`} value={ratios[r.key] ?? str(r.perL)}
              onChange={s => setRatios({ ...ratios, [r.key]: s })} suffix={r.percent ? '%' : `${r.unit}/L`} />
            <p className="meta">{r.note}</p>
            {r.sources && <Sources ids={r.sources} />}
          </div>
        ))}
        {ratioErr.length > 0 && <ul className="errors" role="alert">{ratioErr.map(e => <li key={e}>{e}</li>)}</ul>}
        {changed && <button className="ghost" onClick={() => setRatios({})}>Revenir aux valeurs par défaut</button>}
      </div>
    </>
  )
}

type F2Text = Record<keyof F2Input, string>
const toText = (i: F2Input): F2Text => Object.fromEntries(Object.entries(i).map(([k, v]) => [k, str(v)])) as F2Text

function F2Calc() {
  const [t, setT] = useState<F2Text>(toText(F2_DEFAULTS))
  const input = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, parseDecimal(v)])) as unknown as F2Input
  const errors = checkF2(input)
  const r = errors.length ? null : secondFermentation(input)
  const set = (k: keyof F2Input) => (s: string) => setT({ ...t, [k]: s })
  const bottle = parseDecimal(t.bottleMl)
  return (
    <>
      <p className="sub" style={{ marginBottom: 12 }}>Kombucha seulement : répartition en bouteilles fermées, avec jus et sucre ajoutés.</p>
      <div className="card">
        <h2>Bouteilles</h2>
        <Num label="Kombucha disponible" value={t.volumeL} onChange={set('volumeL')} suffix="L" />
        <p className="meta" id="bottle-presets" style={{ marginTop: 10 }}>Contenances courantes (mL)</p>
        <div className="seg" role="group" aria-labelledby="bottle-presets">
          {BOTTLE_PRESETS.map(b => <button key={b} className={bottle === b ? 'on' : ''} aria-pressed={bottle === b} onClick={() => set('bottleMl')(String(b))}>{b === 1000 ? '1 000' : b}</button>)}
        </div>
        <Num label="Contenance d’une bouteille" value={t.bottleMl} onChange={set('bottleMl')} suffix="mL" />
        <Num label="Remplissage" value={t.fillPct} onChange={set('fillPct')} suffix="%" />
      </div>
      <div className="card">
        <h2>Arômes et sucre</h2>
        <Num label="Jus de fruit" value={t.juicePct} onChange={set('juicePct')} suffix="% du liquide" />
        <Num label="Sucres du jus (étiquette)" value={t.juiceSugarPer100} onChange={set('juiceSugarPer100')} suffix="g/100 mL" />
        <Num label="Sucre ajouté" value={t.sugarPerL} onChange={set('sugarPerL')} suffix="g/L" />
        <p className="meta">{F2_NOTES.defaults}</p>
      </div>
      {errors.length > 0 ? <ul className="errors" role="alert">{errors.map(e => <li key={e}>{e}</li>)}</ul> : r && (
        <div className="card result">
          <h2>{r.full} {r.full >= 2 ? 'bouteilles' : 'bouteille'} de {n(input.bottleMl)} mL</h2>
          {r.partialKombuchaMl > 0 && <p>Reste {n(r.partialKombuchaMl)} mL de kombucha : une bouteille incomplète, ou à garder comme kombucha de départ.</p>}
          {r.full > 0 && (
            <table className="table calc">
              <thead><tr><th>Par bouteille</th><th>Quantité</th></tr></thead>
              <tbody>
                <tr><td>Kombucha</td><td className="q">{n(r.perBottle.kombuchaMl)} mL</td></tr>
                <tr><td>Jus de fruit</td><td className="q">{n(r.perBottle.juiceMl)} mL</td></tr>
                <tr><td>Sucre ajouté</td><td className="q">{n(r.perBottle.sugarG)} g <span className="meta">{r.perBottle.sugarG > 0 ? r.perBottle.sugarKitchen : ''}</span></td></tr>
                <tr><td>Sucres en tout (sucre + jus)</td><td className="q">{n(r.perBottle.totalSugarG)} g</td></tr>
              </tbody>
            </table>
          )}
          <p>Total : {n(r.juiceTotalMl)} mL de jus et {n(r.sugarTotalG)} g de sucre ; {n(r.totalSugarPerL)} g de sucres (sucre et jus) par litre en bouteille.</p>
          <p className="warn">{F2_NOTES.pressure}</p>
        </div>
      )}
    </>
  )
}
