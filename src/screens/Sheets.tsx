import { useState } from 'react'
import { ChevronRight, CircleCheck, OctagonAlert } from 'lucide-react'
import { SHEETS, partsFor, sourcedShare, type Item } from '../sheets.ts'
import { UNSOURCED } from '../sources.ts'
import { CULTURES } from '../profiles.ts'
import type { Culture } from '../types.ts'
import { Back, Disclaimer } from '../ui.tsx'
import { Sources } from './PhGuide.tsx'

export function SheetList({ onOpen }: { onOpen: (id: string) => void }) {
  return (
    <>
      <p className="sub" style={{ marginBottom: 12 }}>Fiches enregistrées dans l’application : lisibles sans connexion.</p>
      {SHEETS.map(s => (
        <button key={s.id} className="card lot" onClick={() => onOpen(s.id)}>
          <div className="row">
            <div className="grow"><div className="t">{s.title}</div><div className="s">{s.intro}</div></div>
            <ChevronRight size={20} aria-hidden="true" />
          </div>
        </button>
      ))}
    </>
  )
}

function ItemLine({ it }: { it: Item }) {
  const Icon = it.tone === 'danger' ? OctagonAlert : it.tone === 'ok' ? CircleCheck : null
  return (
    <li className={it.tone ?? ''}>
      {Icon && <Icon size={16} aria-hidden="true" />}
      <div>
        {it.tone === 'danger' && <span className="sr-only">À jeter ou risque : </span>}
        {it.tone === 'ok' && <span className="sr-only">Normal : </span>}
        <span>{it.text}</span>
        {it.sources?.length ? <Sources ids={it.sources} /> : it.unsourced ? <span className="nosrc">{UNSOURCED}</span> : null}
      </div>
    </li>
  )
}

export function SheetView({ id, back }: { id: string; back: () => void }) {
  const [culture, setCulture] = useState<Culture | 'all'>('all')
  const sheet = SHEETS.find(s => s.id === id)
  if (!sheet) return <><Back onClick={back} /><p>Fiche introuvable.</p></>
  const share = sourcedShare(sheet)
  return (
    <>
      <Back onClick={back} />
      <div className="head"><h1 style={{ fontSize: '1.5rem' }}>{sheet.title}</h1></div>
      <Disclaimer />
      <p className="sub" style={{ marginBottom: 12 }}>{sheet.intro}</p>
      <div className="chips" role="group" aria-label="Culture">
        {(['all', ...Object.keys(CULTURES)] as (Culture | 'all')[]).map(c => (
          <button key={c} className={culture === c ? 'on' : ''} aria-pressed={culture === c} onClick={() => setCulture(c)}
            style={c !== 'all' ? { ['--c' as string]: CULTURES[c].color } : undefined}>{c === 'all' ? 'Toutes' : CULTURES[c].label}</button>
        ))}
      </div>
      {partsFor(sheet, culture).map(p => (
        <div key={p.heading} className="card" style={p.culture !== 'all' ? { borderLeftColor: CULTURES[p.culture].color } : undefined}>
          <h2>{p.heading}</h2>
          <ul className="sheet-items">{p.items.map(it => <ItemLine key={it.text} it={it} />)}</ul>
        </div>
      ))}
      <p className="meta">
        {share.sourced} point{share.sourced >= 2 ? 's' : ''} sourcé{share.sourced >= 2 ? 's' : ''} (document d’audit), {share.unsourced} de pratique courante non sourcée.
        Les liens vers les sources nécessitent une connexion.
      </p>
    </>
  )
}
