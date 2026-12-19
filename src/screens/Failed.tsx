import { useState } from 'react'
import { OctagonX } from 'lucide-react'
import { failedArchive, type CultureFilter } from '../lots.ts'
import { CULTURES } from '../profiles.ts'
import { fmtDate } from '../format.ts'
import { Back, CultureIcon, Empty } from '../ui.tsx'
import type { Culture, Lot } from '../types.ts'

/** Archive des lots ratés : raison, note, décompte par raison pour repérer ce qui revient. */
export function Failed({ lots, back, open }: { lots: Lot[]; back: () => void; open: (id: string) => void }) {
  const [filter, setFilter] = useState<CultureFilter>('all')
  const { lots: failed, byReason } = failedArchive(lots, filter)
  return (
    <>
      <Back onClick={back} />
      <div className="head"><h1 style={{ fontSize: '1.5rem' }}>Lots ratés</h1></div>
      <div className="chips" role="group" aria-label="Filtrer par culture">
        {(['all', ...Object.keys(CULTURES)] as CultureFilter[]).map(k => (
          <button key={k} className={filter === k ? 'on' : ''} aria-pressed={filter === k} onClick={() => setFilter(k)}>{k !== 'all' && <CultureIcon culture={k as Culture} small />}{k === 'all' ? 'Tous' : CULTURES[k as Culture].label}</button>
        ))}
      </div>
      {failed.length === 0 ? <Empty icon={<OctagonX size={40} />}>Aucun lot raté{filter !== 'all' ? ' pour cette culture' : ''}. Tant mieux.</Empty> : (
        <>
          <div className="card" style={{ borderLeftColor: 'var(--danger)' }}>
            <h2>Raisons</h2>
            {byReason.map(r => <div className="ev" key={r.reason}><span>{r.reason}</span><span>{r.count}</span></div>)}
          </div>
          {failed.map(l => (
            <button key={l.id} className="card lot" onClick={() => open(l.id)}>
              <div className="row">
                <CultureIcon culture={l.culture} />
                <div className="grow"><div className="t">{l.name}</div><div className="s">{CULTURES[l.culture].label} · {fmtDate(l.endedAt ?? l.startedAt)}</div></div>
                <span className="pill danger">{l.failReason ?? 'Raté'}</span>
              </div>
              {l.failNote && <div className="meta" style={{ marginTop: 8 }}>{l.failNote}</div>}
            </button>
          ))}
        </>
      )}
    </>
  )
}
