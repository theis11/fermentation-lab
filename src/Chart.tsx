import type { LotEvent } from './types.ts'

/** Courbe de pH simple : points mesurés, ligne de seuil pointillée, zone cible. */
export function PhChart({ events, startedAt, threshold, target }: { events: LotEvent[]; startedAt: number; threshold: number | null; target: number | null }) {
  const pts = events.filter(e => e.type === 'mesure' && e.ph != null).sort((a, b) => a.at - b.at)
  if (pts.length < 2) return <p className="meta">Ajoute au moins deux mesures de pH pour voir la courbe.</p>
  const W = 290, Hh = 120
  const days = pts.map(p => (p.at - startedAt) / 86_400_000)
  const maxD = Math.max(1, ...days)
  const phs = pts.map(p => p.ph as number)
  const lo = Math.min(2.5, ...phs) - 0.1
  const hi = Math.max(5.5, ...phs, threshold ?? 0) + 0.1
  const x = (d: number) => 10 + (d / maxD) * (W - 20)
  const y = (ph: number) => 8 + ((hi - ph) / (hi - lo)) * (Hh - 16)
  const line = pts.map((p, i) => `${x(days[i]).toFixed(1)},${y(p.ph as number).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${Hh}`} width="100%" role="img" aria-label="Courbe du pH">
      {target != null && <rect x="0" y={y(target)} width={W} height={Math.max(0, y(lo + 0.1) - y(target))} fill="var(--kombucha)" opacity=".15" />}
      {threshold != null && <line x1="0" x2={W} y1={y(threshold)} y2={y(threshold)} stroke="var(--danger)" strokeWidth="1.5" strokeDasharray="5 4" />}
      <polyline points={line} fill="none" stroke="var(--kombucha)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((p, i) => <circle key={p.id} cx={x(days[i])} cy={y(p.ph as number)} r="3.5" fill="var(--kombucha)" />)}
    </svg>
  )
}
