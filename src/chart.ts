import type { LotEvent } from './types.ts'

/** Géométrie des graphiques SVG maison (fonctions pures, sans dépendance). */

const D = 86_400_000

export interface Point { x: number; y: number; at: number }

/** Série d'une valeur de mesure, en unités (jours par défaut) depuis le démarrage, triée par date. */
export function measureSeries(events: LotEvent[], startedAt: number, key: 'ph' | 'tempC', unitMs = D): Point[] {
  return events
    .filter(e => e.type === 'mesure' && e[key] != null)
    .sort((a, b) => a.at - b.at)
    .map(e => ({ x: (e.at - startedAt) / unitMs, y: e[key] as number, at: e.at }))
}

/** Graduations « rondes » (pas de 1, 2 ou 5 × 10^n, jamais « -0 ») couvrant [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!(max > min)) { max = min + 1 }
  const raw = (max - min) / Math.max(1, count)
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw) ?? 10 * mag
  const out: number[] = []
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6 + 0)
  return out
}

/** Domaine avec marge, élargi pour contenir des valeurs de référence (seuils). */
export function domain(values: number[], extra: (number | null | undefined)[] = [], pad = 0.1, minSpan = 1): [number, number] {
  const all = [...values, ...extra.filter((v): v is number => v != null)]
  if (!all.length) return [0, minSpan]
  let lo = Math.min(...all), hi = Math.max(...all)
  if (hi - lo < minSpan) { const mid = (lo + hi) / 2; lo = mid - minSpan / 2; hi = mid + minSpan / 2 }
  const p = (hi - lo) * pad
  return [lo - p, hi + p]
}

export interface Frame { width: number; height: number; left: number; right: number; top: number; bottom: number }

export const scaleX = (f: Frame, xMax: number) => (x: number) => f.left + (x / (xMax || 1)) * (f.width - f.left - f.right)
export const scaleY = (f: Frame, [lo, hi]: [number, number]) => (y: number) => f.top + ((hi - y) / (hi - lo || 1)) * (f.height - f.top - f.bottom)

/** Chemin SVG d'une polyligne. */
export function path(points: Point[], sx: (x: number) => number, sy: (y: number) => number): string {
  return points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ')
}

/** Fin de l'axe des jours : au moins `minDays`, arrondie au jour supérieur. */
export const dayAxisMax = (xs: number[], minDays = 1) => Math.max(minDays, Math.ceil(Math.max(0, ...xs) + 1e-9))

const frNum = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')

function serieText(label: string, pts: Point[], unit: string): string | null {
  if (!pts.length) return null
  const ys = pts.map((p) => p.y)
  const last = pts.reduce((a, b) => (b.at >= a.at ? b : a)).y
  const first = pts.reduce((a, b) => (b.at < a.at ? b : a)).y
  const n = `${pts.length} mesure${pts.length > 1 ? 's' : ''}`
  if (pts.length === 1) return `${label} : ${n}, ${frNum(last)}${unit}.`
  const range = Math.min(...ys) === Math.max(...ys) ? `stable à ${frNum(last)}${unit}` : `de ${frNum(first)}${unit} au début à ${frNum(last)}${unit} en dernier (min ${frNum(Math.min(...ys))}, max ${frNum(Math.max(...ys))})`
  return `${label} : ${n}, ${range}.`
}

/** Description parlée de la courbe pour TalkBack (le SVG seul n'est pas lisible). */
export function chartSummary(ph: Point[], temp: Point[]): string {
  const parts = [serieText('pH', ph, ''), serieText('Température', temp, ' °C')].filter(Boolean)
  return parts.length ? `Courbe. ${parts.join(' ')}` : 'Courbe vide : aucune mesure.'
}
