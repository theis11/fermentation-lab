import { continuousState, isContinuousKombucha, READINESS_LABEL } from './continuous.ts'
import type { Lot, LotEvent } from './types.ts'

export type Tone = 'ok' | 'info' | 'danger' | 'muted'

export interface Status {
  key: 'over' | 'running' | 'ready' | 'late' | 'f2' | 'fridge' | 'done'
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

const READY_LABEL = { kombucha: 'Prêt à goûter', kefir: 'À filtrer', waterKefir: 'À filtrer', yogurt: 'Prêt à refroidir' } as const
const RUNNING_LABEL = { kombucha: 'Première fermentation', kefir: 'En fermentation', waterKefir: 'Première fermentation', yogurt: 'Incubation' } as const

/** Dernière mesure par date de mesure (et non par ordre de saisie). */
export function lastMeasure(events: LotEvent[]): LotEvent | undefined {
  return events.filter(e => e.type === 'mesure').sort((a, b) => b.at - a.at)[0]
}

/** Dernière mesure qui comporte un pH. */
export function lastPh(events: LotEvent[]): LotEvent | undefined {
  return events.filter(e => e.type === 'mesure' && e.ph != null).sort((a, b) => b.at - a.at)[0]
}

/** Dernière valeur connue d'un champ de mesure (pH, température, SCOBY…). */
export function lastValue<K extends 'ph' | 'tempC' | 'scobyG' | 'pellicle'>(events: LotEvent[], key: K): LotEvent[K] | undefined {
  return events.filter(e => e.type === 'mesure' && e[key] != null).sort((a, b) => b.at - a.at)[0]?.[key]
}

/** Fonction pure : l'état d'un lot dépend uniquement du lot, de ses événements et de l'heure. */
export function computeStatus(lot: Lot, events: LotEvent[], now: number): Status {
  const elapsedH = Math.max(0, (now - lot.stageStartedAt) / H)
  const p = lot.profile
  const flags: Status['flags'] = []
  const m = lastPh(events)
  // « Pas assez acide » se juge sur une mesure prise après la durée minimale, comptée depuis le démarrage du lot
  // (et non depuis l'étape en cours) : une mesure ancienne ou précoce ne déclenche rien.
  const measuredAfterMin = m != null && (m.at - lot.startedAt) / H >= p.minHours
  if (m && measuredAfterMin && p.phMaxReady != null && m.ph! > p.phMaxReady) flags.push('ph-high')
  if (m && p.phTooAcid != null && m.ph! < p.phTooAcid) flags.push('too-acid')

  if (lot.stage === 'done') return { key: 'done', label: lot.failed ? 'Raté' : 'Terminé', tone: 'muted', progress: 1, elapsedH, flags, nextAt: null }
  if (lot.stage === 'fridge') return { key: 'fridge', label: 'Au frais', tone: 'info', progress: 1, elapsedH, flags, nextAt: null }
  // Alerte « trop fermenté » : la dernière mesure passe sous le seuil du produit pendant une fermentation.
  if (flags.includes('too-acid')) return { key: 'over', label: 'Trop fermenté', tone: 'danger', progress: 1, elapsedH, flags, nextAt: null }
  if (lot.stage === 'f2') return { key: 'f2', label: 'Seconde fermentation', tone: 'info', progress: Math.min(1, elapsedH / 48), elapsedH, flags, nextAt: null }

  // Kombucha continu : l'état suit le pH mesuré depuis le dernier réapprovisionnement (un ajout fait remonter le pH,
  // l'alerte « pas assez acide » n'a donc pas de sens ici : « pH encore haut » la remplace).
  if (isContinuousKombucha(lot)) {
    const s = continuousState(lot, events, now)
    const kept = flags.filter(f => f !== 'ph-high')
    const label = READINESS_LABEL[s.readiness]
    if (s.readiness === 'first') return { key: 'running', label, tone: 'info', progress: Math.min(1, (now - lot.startedAt) / (s.firstReadyAt - lot.startedAt || 1)), elapsedH, flags: kept, nextAt: s.firstReadyAt }
    if (s.readiness === 'ok') return { key: 'ready', label, tone: 'ok', progress: 1, elapsedH, flags: kept, nextAt: null }
    if (s.readiness === 'measure') return { key: 'ready', label, tone: 'info', progress: 0, elapsedH, flags: kept, nextAt: null }
    return { key: 'running', label, tone: 'info', progress: 0, elapsedH, flags: kept, nextAt: null }
  }
  if (lot.continuous) return { key: 'running', label: 'En continu', tone: 'info', progress: 0, elapsedH, flags, nextAt: null }

  const readyAt = lot.stageStartedAt + p.minHours * H
  const lateAt = lot.stageStartedAt + p.maxHours * H
  if (now < readyAt) return { key: 'running', label: RUNNING_LABEL[lot.culture], tone: 'info', progress: Math.min(1, elapsedH / p.minHours), elapsedH, flags, nextAt: readyAt }
  if (now < lateAt) return { key: 'ready', label: READY_LABEL[lot.culture], tone: 'ok', progress: 1, elapsedH, flags, nextAt: lateAt }
  return { key: 'late', label: 'Contrôle en retard', tone: 'danger', progress: 1, elapsedH, flags, nextAt: null }
}

const RANK: Record<Status['key'], number> = { over: 0, late: 1, ready: 2, running: 3, f2: 4, fridge: 5, done: 6 }

/** Ordre de l'écran Aujourd'hui : le plus urgent d'abord. */
export function sortByUrgency<T extends { status: Status }>(items: T[]): T[] {
  return [...items].sort((a, b) => RANK[a.status.key] - RANK[b.status.key] || (a.status.nextAt ?? Infinity) - (b.status.nextAt ?? Infinity))
}

export function formatDuration(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`
  if (hours < 48) return `${Math.round(hours)} h`
  return `${Math.round(hours / 24)} j`
}
