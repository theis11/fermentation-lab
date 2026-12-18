import { useState } from 'react'
import { alignByDay, alignSeries, type Metric } from '../compare.ts'
import { dayAxisMax, domain, niceTicks, path, scaleX, scaleY, type Frame } from '../chart.ts'
import { CULTURES } from '../profiles.ts'
import { Back } from '../ui.tsx'
import type { Lot, LotEvent } from '../types.ts'

const fr = (n: number) => String(n).replace('.', ',')
const DASH = ['', '6 3', '2 3', '8 3 2 3', '1 4', '10 4']
export const seriesColor = (i: number) => `var(--series-${(i % 6) + 1})`

/** Écran 6 : 2 à 6 lots alignés par jour, courbes superposées. */
export function Compare({ lots, events, back }: { lots: Lot[]; events: Map<string, LotEvent[]>; back: () => void }) {
  const [metric, setMetric] = useState<Metric>('ph')
  const series = alignSeries(lots, events, metric)
  const rows = alignByDay(series)
  const all = series.flatMap(s => s.points)
  const f: Frame = { width: 340, height: 190, left: 30, right: 10, top: 10, bottom: 22 }
  const xMax = dayAxisMax(all.map(p => p.x), 3)
  const sx = scaleX(f, xMax)
  const dom = domain(all.map(p => p.y), [], 0.08, metric === 'ph' ? 1 : 4)
  const sy = scaleY(f, dom)
  const unit = metric === 'ph' ? '' : ' °C'

  return (
    <>
      <Back onClick={back} />
      <div className="head"><h1 style={{ fontSize: '1.5rem' }}>Comparer</h1></div>
      <div className="seg" role="radiogroup" aria-label="Mesure comparée" style={{ marginBottom: 12 }}>
        {([['ph', 'pH'], ['tempC', 'Température']] as const).map(([k, l]) => <button key={k} role="radio" aria-checked={metric === k} className={metric === k ? 'on' : ''} onClick={() => setMetric(k)}>{l}</button>)}
      </div>
      <div className="card">
        <h2>{metric === 'ph' ? 'pH' : 'Température'} par jour depuis le démarrage</h2>
        {all.length === 0 ? <p>Aucune mesure de {metric === 'ph' ? 'pH' : 'température'} dans ces lots.</p> : (
          <svg viewBox={`0 0 ${f.width} ${f.height}`} width="100%" role="img" aria-label="Courbes superposées">
            {niceTicks(dom[0], dom[1], 4).map(v => (
              <g key={v}>
                <line x1={f.left} x2={f.width - f.right} y1={sy(v)} y2={sy(v)} stroke="var(--border)" strokeWidth=".6" />
                <text x={f.left - 4} y={sy(v) + 3} textAnchor="end" className="axis">{fr(v)}</text>
              </g>
            ))}
            {niceTicks(0, xMax, 5).filter(Number.isInteger).map(v => <text key={'x' + v} x={sx(v)} y={f.height - 6} textAnchor="middle" className="axis">J{v}</text>)}
            {series.map((s, i) => (
              <g key={s.lot.id}>
                {s.points.length > 1 && <path d={path(s.points, sx, sy)} fill="none" stroke={seriesColor(i)} strokeWidth="2.2" strokeDasharray={DASH[i]} strokeLinejoin="round" />}
                {s.points.map(p => <circle key={p.at} cx={sx(p.x)} cy={sy(p.y)} r="3" fill={seriesColor(i)} />)}
              </g>
            ))}
          </svg>
        )}
        <div className="legend">
          {series.map((s, i) => <span key={s.lot.id}><i className={DASH[i] ? 'dash' : ''} style={DASH[i] ? { borderColor: seriesColor(i) } : { background: seriesColor(i) }} />{s.lot.name} · {CULTURES[s.lot.culture].label}</span>)}
        </div>
      </div>
      {rows.length > 0 && (
        <div className="card">
          <h2>Tableau par jour</h2>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Jour</th>{series.map((s, i) => <th key={s.lot.id} style={{ color: seriesColor(i) }}>{s.lot.name}</th>)}</tr></thead>
              <tbody>{rows.map(r => <tr key={r.day}><td>J{r.day}</td>{r.values.map((v, i) => <td key={i}>{v == null ? '—' : fr(v) + unit}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <p className="meta">Dernière mesure de chaque jour (J0 = 24 premières heures).</p>
        </div>
      )}
    </>
  )
}
