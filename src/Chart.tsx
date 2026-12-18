import { dayAxisMax, domain, measureSeries, niceTicks, path, scaleX, scaleY, type Frame } from './chart.ts'
import { CULTURES } from './profiles.ts'
import type { Lot, LotEvent } from './types.ts'

const H = 3_600_000
const fr = (n: number) => String(n).replace('.', ',')

/**
 * Écran Détail : pH (axe gauche) et température (axe droit) au fil du lot,
 * zone cible ombrée (pH sous le seuil, au-dessus du seuil « très acide » s'il existe), seuil en pointillé, légende.
 */
export function LotChart({ lot, events, now }: { lot: Lot; events: LotEvent[]; now: number }) {
  // Lots courts (kéfir, yaourt) : axe en heures ; sinon en jours.
  const short = lot.profile.maxHours <= 48
  const unit = short ? H : 24 * H
  const ph = measureSeries(events, lot.startedAt, 'ph', unit)
  const temp = measureSeries(events, lot.startedAt, 'tempC', unit)
  if (ph.length + temp.length === 0) return <p className="meta">Pas encore de mesure : la courbe apparaîtra avec la première.</p>

  const f: Frame = { width: 340, height: 170, left: 30, right: 34, top: 10, bottom: 22 }
  const end = lot.endedAt ?? now
  const xMax = short ? Math.max(4, Math.ceil(Math.max((end - lot.startedAt) / unit, ...ph.map(p => p.x), ...temp.map(p => p.x)))) : dayAxisMax([(end - lot.startedAt) / unit, ...ph.map(p => p.x), ...temp.map(p => p.x)], 2)
  const sx = scaleX(f, xMax)
  const { phMaxReady, phTooAcid } = lot.profile
  const phDom = domain(ph.map(p => p.y), [phMaxReady, phTooAcid], 0.08, 1)
  const tDom = domain(temp.map(p => p.y), [lot.tempC], 0.15, 4)
  const sy = scaleY(f, phDom)
  const st = scaleY(f, tDom)
  const color = CULTURES[lot.culture].color
  const zoneTop = phMaxReady != null ? Math.min(phMaxReady, phDom[1]) : null
  const zoneBottom = phTooAcid != null ? Math.max(phTooAcid, phDom[0]) : phDom[0]
  const xTicks = niceTicks(0, xMax, 4).filter(v => Number.isInteger(v))
  const right = f.width - f.right

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${f.width} ${f.height}`} width="100%" role="img" aria-label={`Courbe du pH${temp.length ? ' et de la température' : ''}`}>
        {zoneTop != null && zoneTop > zoneBottom && <rect x={f.left} y={sy(zoneTop)} width={right - f.left} height={sy(zoneBottom) - sy(zoneTop)} fill="var(--ok)" opacity=".13" />}
        {niceTicks(phDom[0], phDom[1], 4).map(v => (
          <g key={'p' + v}>
            <line x1={f.left} x2={right} y1={sy(v)} y2={sy(v)} stroke="var(--border)" strokeWidth=".6" />
            <text x={f.left - 4} y={sy(v) + 3} textAnchor="end" className="axis">{fr(v)}</text>
          </g>
        ))}
        {temp.length > 0 && niceTicks(tDom[0], tDom[1], 4).map(v => <text key={'t' + v} x={right + 4} y={st(v) + 3} className="axis">{fr(v)}°</text>)}
        {xTicks.map(v => <text key={'x' + v} x={sx(v)} y={f.height - 6} textAnchor="middle" className="axis">{short ? `${v} h` : `J${v}`}</text>)}
        {phMaxReady != null && <line x1={f.left} x2={right} y1={sy(phMaxReady)} y2={sy(phMaxReady)} stroke="var(--danger)" strokeWidth="1.4" strokeDasharray="5 4" />}
        {temp.length > 1 && <path d={path(temp, sx, st)} fill="none" stroke="var(--muted)" strokeWidth="1.8" strokeDasharray="2 3" strokeLinecap="round" />}
        {temp.map(p => <rect key={'tp' + p.at} x={sx(p.x) - 2.5} y={st(p.y) - 2.5} width="5" height="5" fill="var(--muted)" />)}
        {ph.length > 1 && <path d={path(ph, sx, sy)} fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />}
        {ph.map(p => <circle key={'pp' + p.at} cx={sx(p.x)} cy={sy(p.y)} r="3.4" fill={color} />)}
      </svg>
      <figcaption className="legend">
        <span><i style={{ background: color }} />pH</span>
        {temp.length > 0 && <span><i className="dash" style={{ borderColor: 'var(--muted)' }} />Température</span>}
        {phMaxReady != null && <span><i className="dash" style={{ borderColor: 'var(--danger)' }} />Seuil {fr(phMaxReady)}</span>}
        {zoneTop != null && <span><i className="zone" />Zone cible (indicative)</span>}
      </figcaption>
    </figure>
  )
}
