import type { Lot, LotEvent } from './types.ts'

export type Tone = 'ok' | 'info' | 'danger' | 'muted'

export interface Status {
  key: 'running' | 'ready' | 'late' | 'f2' | 'fridge' | 'done'
  label: string
  tone: Tone
  /** 0 à 1 */
  progress: number
  elapsedH: number
  flags: Array<'ph-high' | 'too-acid'>
  /** Prochain changement d'état (ms), ou null. */
  nextAt: number | null
}

const H = 3_600_000

const READY_LABEL = { kombucha: 'Prêt à goûter', kefir: 'À filtrer', yogurt: 'Prêt à refroidir' } as const
const RUNNING_LABEL = { kombucha: 'Première fermentation', kefir: 'En fermentation', yogurt: 'Incubation' } as const

export function lastMeasure(events: LotEvent[]): LotEvent | undefined {
  return events.filter(e => e.type === 'mesure').sort((a, b) => b.at - a.at)[0]
}

/** Fonction pure : l'état d'un lot dépend uniquement du lot, de ses événements et de l'heure. */
export function computeStatus(lot: Lot, events: LotEvent[], now: number): Status {
  const elapsedH = Math.max(0, (now - lot.stageStartedAt) / H)
  const p = lot.profile
  const flags: Status['flags'] = []
  const ph = events.filter(e => e.type === 'mesure' && e.ph != null).sort((a, b) => b.at - a.at)[0]?.ph
  if (ph != null && elapsedH >= p.minHours && p.phMaxReady != null && ph > p.phMaxReady) flags.push('ph-high')
  if (ph != null && p.phTooAcid != null && ph < p.phTooAcid) flags.push('too-acid')

  if (lot.stage === 'done') return { key: 'done', label: lot.failed ? 'Raté' : 'Terminé', tone: 'muted', progress: 1, elapsedH, flags, nextAt: null }
  if (lot.stage === 'fridge') return { key: 'fridge', label: 'Au frais', tone: 'info', progress: 1, elapsedH, flags, nextAt: null }
  if (lot.stage === 'f2') return { key: 'f2', label: 'Seconde fermentation', tone: 'info', progress: Math.min(1, elapsedH / 48), elapsedH, flags, nextAt: null }

  const readyAt = lot.stageStartedAt + p.minHours * H
  const lateAt = lot.stageStartedAt + p.maxHours * H
  if (now < readyAt) return { key: 'running', label: RUNNING_LABEL[lot.culture], tone: 'info', progress: Math.min(1, elapsedH / p.minHours), elapsedH, flags, nextAt: readyAt }
  if (now < lateAt) return { key: 'ready', label: READY_LABEL[lot.culture], tone: 'ok', progress: 1, elapsedH, flags, nextAt: lateAt }
  return { key: 'late', label: 'Contrôle en retard', tone: 'danger', progress: 1, elapsedH, flags, nextAt: null }
}

const RANK: Record<Status['key'], number> = { late: 0, ready: 1, running: 2, f2: 3, fridge: 4, done: 5 }

/** Ordre de l'écran Aujourd'hui : le plus urgent d'abord. */
export function sortByUrgency<T extends { status: Status }>(items: T[]): T[] {
  return [...items].sort((a, b) => RANK[a.status.key] - RANK[b.status.key] || (a.status.nextAt ?? Infinity) - (b.status.nextAt ?? Infinity))
}

export function formatDuration(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`
  if (hours < 48) return `${Math.round(hours)} h`
  return `${Math.round(hours / 24)} j`
}
