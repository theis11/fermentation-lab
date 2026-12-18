import { useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { PH_GUIDE, DIVERGENCE, SCALE, scalePct, appThresholds, divergences, ph1, type Tone } from '../phguide.ts'
import { SOURCES, type SourceId } from '../sources.ts'
import { CULTURES } from '../profiles.ts'
import type { Culture } from '../types.ts'
import { ExtLink } from '../ui.tsx'

const TONE: Record<Tone, string> = { ok: 'var(--ok)', danger: 'var(--danger)', neutral: 'var(--surface-2)' }

export function Sources({ ids }: { ids: readonly SourceId[] }) {
  return <span className="srcs">{ids.map(id => <ExtLink key={id} href={SOURCES[id].url}>{SOURCES[id].label}</ExtLink>)}</span>
}

export function CulturePicker({ value, onChange }: { value: Culture; onChange: (c: Culture) => void }) {
  return (
    <div className="chips" role="group" aria-label="Culture">
      {(Object.keys(CULTURES) as Culture[]).map(c => (
        <button key={c} className={value === c ? 'on' : ''} aria-pressed={value === c} onClick={() => onChange(c)} style={{ ['--c' as string]: CULTURES[c].color }}>{CULTURES[c].label}</button>
      ))}
    </div>
  )
}

export function PhGuide() {
  const [culture, setCulture] = useState<Culture>('kombucha')
  const g = PH_GUIDE[culture]
  const marks = appThresholds(culture)
  const ticks = Array.from({ length: SCALE.max - SCALE.min + 1 }, (_, i) => SCALE.min + i)
  return (
    <>
      <div className="banner info"><TriangleAlert size={18} aria-hidden="true" /><div className="grow"><p>{DIVERGENCE}</p></div></div>
      <CulturePicker value={culture} onChange={setCulture} />
      <div className="card">
        <h2>Zones de pH</h2>
        <div className="phbar" role="img" aria-label={g.bands.map(b => b.label).join(' ; ')}>
          {g.bands.map(b => <i key={b.min} style={{ left: `${scalePct(b.min)}%`, width: `${scalePct(b.max) - scalePct(b.min)}%`, background: TONE[b.tone] }} />)}
          {marks.map(m => <b key={m.ph} style={{ left: `${scalePct(m.ph)}%` }} />)}
        </div>
        <div className="phticks" aria-hidden="true">{ticks.map(t => <span key={t} style={{ left: `${scalePct(t)}%` }}>{t}</span>)}</div>
        <ul className="phlegend">
          {g.bands.map(b => <li key={b.min}><i style={{ background: TONE[b.tone] }} />{b.label}</li>)}
          {marks.length > 0 && <li><b />Seuils par défaut de l’application</li>}
        </ul>
      </div>
      <div className="card">
        <h2>Réglages de l’application</h2>
        {marks.length === 0 ? <p>Aucun seuil de pH par défaut.</p> : marks.map(m => <p key={m.ph}><strong>{ph1(m.ph)}</strong> : {m.label}.</p>)}
        {divergences(culture).map(d => <p key={d} className="warn">{d}</p>)}
        <p className="meta">Valeurs par défaut, copiées dans chaque lot à sa création.</p>
      </div>
      <div className="card">
        <h2>Repères et sources</h2>
        <ul className="points">
          {g.points.map(p => <li key={p.text}><span>{p.text}</span><Sources ids={p.sources} /></li>)}
        </ul>
        <p className="meta">Repères tirés du document d’audit, établi d’après des extraits des sources et non leur lecture complète. Les liens nécessitent une connexion.</p>
      </div>
    </>
  )
}
