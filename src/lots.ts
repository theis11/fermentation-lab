import { PROFILES } from './profiles.ts'
import type { Culture, Lot, LotEvent, LotParams, Stage } from './types.ts'

const H = 3_600_000

/** Nouveau lot : le profil par défaut de la culture est copié dans le lot. */
export function newLot(input: { id: string; culture: Culture; name: string; startedAt: number; tempC: number; params: LotParams }): Lot {
  return { ...input, stage: 'f1', stageStartedAt: input.startedAt, profile: { ...PROFILES[input.culture] }, archived: false }
}

/**
 * Modifie la date de démarrage. Tant que le lot est en première étape, l'étape démarre aussi à cette date
 * (les rappels en dépendent). Une date dans le futur est refusée.
 */
export function changeStartDate(lot: Lot, startedAt: number, now: number): Lot {
  if (!Number.isFinite(startedAt)) throw new Error('Date invalide.')
  if (startedAt > now) throw new Error('La date de démarrage ne peut pas être dans le futur.')
  return { ...lot, startedAt, stageStartedAt: lot.stage === 'f1' ? startedAt : lot.stageStartedAt }
}

/** Passage à l'étape suivante ; « terminé » archive le lot. */
export function moveToStage(lot: Lot, stage: Stage, now: number, failed = false): Lot {
  const done = stage === 'done'
  const leavingF1 = lot.stage === 'f1' && stage !== 'f1' && !failed
  return {
    ...lot, stage, stageStartedAt: now, archived: done,
    ...(done ? { endedAt: now } : {}),
    ...(failed ? { failed: true } : {}),
    ...(leavingF1 ? { f1EndedAt: now } : {}),
  }
}

export type CultureFilter = Culture | 'all'

/** Écran Lots : actifs (plus récents d'abord) puis archivés (terminés le plus récemment d'abord). */
export function filterLots(lots: Lot[], culture: CultureFilter): { active: Lot[]; archived: Lot[] } {
  const keep = lots.filter(l => culture === 'all' || l.culture === culture)
  return {
    active: keep.filter(l => !l.archived).sort((a, b) => b.startedAt - a.startedAt),
    archived: keep.filter(l => l.archived).sort((a, b) => (b.endedAt ?? b.startedAt) - (a.endedAt ?? a.startedAt)),
  }
}

/** Plages acceptées à la saisie : en dehors, la valeur est refusée (faute de frappe probable). */
export const RANGES = {
  ph: { min: 1, max: 9, label: 'Le pH' },
  tempC: { min: -5, max: 100, label: 'La température' },
  scobyG: { min: 0, max: 10_000, label: 'Le poids du SCOBY' },
} as const

/** Lit un nombre saisi au clavier (virgule ou point). Vide → undefined ; illisible → NaN. */
export function parseNumber(s: string): number | undefined {
  const t = s.trim().replace(',', '.')
  if (t === '') return undefined
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN
}

export interface MeasureInput { ph: string; tempC: string; scobyG: string; pellicle: string; note: string; at: number }

export interface MeasureCheck {
  errors: string[]
  /** Avertissements à confirmer avant l'enregistrement. */
  warnings: string[]
  event?: Omit<LotEvent, 'id'>
}

const fr = (n: number) => String(n).replace('.', ',')

/** Validation de l'écran « Ajouter une mesure ». Fonction pure. */
export function checkMeasure(lot: Lot, input: MeasureInput, now: number): MeasureCheck {
  const errors: string[] = []
  const warnings: string[] = []
  const values: Partial<Record<keyof typeof RANGES, number>> = {}
  for (const key of Object.keys(RANGES) as (keyof typeof RANGES)[]) {
    const v = parseNumber(input[key])
    if (v === undefined) continue
    const r = RANGES[key]
    if (Number.isNaN(v)) errors.push(`${r.label} n’est pas un nombre.`)
    else if (v < r.min || v > r.max) errors.push(`${r.label} est hors plage (${fr(r.min)} à ${fr(r.max)}).`)
    else values[key] = v
  }
  if (lot.culture !== 'kombucha') delete values.scobyG
  const pellicle = lot.culture === 'kombucha' ? input.pellicle.trim() || undefined : undefined
  const text = input.note.trim() || undefined
  if (!Number.isFinite(input.at)) errors.push('Date de mesure invalide.')
  else if (input.at > now + 5 * 60_000) errors.push('La date de mesure est dans le futur.')
  else if (input.at < lot.startedAt) errors.push('La mesure est antérieure au démarrage du lot.')
  const hasMeasure = values.ph != null || values.tempC != null || values.scobyG != null || pellicle != null
  if (!hasMeasure && !text && errors.length === 0) errors.push('Rien à enregistrer : saisis au moins une valeur ou une note.')
  if (errors.length) return { errors, warnings }

  const p = lot.profile
  if (values.ph != null && p.phMaxReady != null && values.ph > p.phMaxReady) {
    const early = (input.at - lot.startedAt) / H < p.minHours
    warnings.push(early
      ? `pH ${fr(values.ph)} au-dessus du seuil de ${fr(p.phMaxReady)} : habituel en début de fermentation, à recontrôler plus tard.`
      : `pH ${fr(values.ph)} au-dessus du seuil de ${fr(p.phMaxReady)} : produit peut-être pas assez acide. Dans le doute, ne pas consommer.`)
  }
  if (values.ph != null && p.phTooAcid != null && values.ph < p.phTooAcid) {
    warnings.push(`pH ${fr(values.ph)} sous ${fr(p.phTooAcid)} : produit très acide.`)
  }
  return {
    errors,
    warnings,
    event: {
      lotId: lot.id, at: input.at, type: hasMeasure ? 'mesure' : 'note',
      ...(values.ph != null ? { ph: values.ph } : {}),
      ...(values.tempC != null ? { tempC: values.tempC } : {}),
      ...(values.scobyG != null ? { scobyG: values.scobyG } : {}),
      ...(pellicle ? { pellicle } : {}),
      ...(text ? { text } : {}),
    },
  }
}

/** Raisons proposées pour un lot raté (la dernière laisse la note expliquer). */
export const FAIL_REASONS = [
  'Moisissure',
  'Odeur anormale',
  'pH pas assez acide',
  'Trop fermenté',
  'Contamination (levures, insectes…)',
  'Oubli, durée dépassée',
  'Autre',
] as const

/** Lot raté : archivé avec sa raison et sa note. La raison est obligatoire, la note facultative. */
export function markFailed(lot: Lot, now: number, reason: string, note = ''): Lot {
  const r = reason.trim()
  if (!r) throw new Error('Choisis une raison.')
  const n = note.trim()
  const done = moveToStage(lot, 'done', now, true)
  return { ...done, failReason: r, ...(n ? { failNote: n } : {}) }
}

/** Archive des ratés : les plus récents d'abord, avec le décompte par raison (la plus fréquente en tête). */
export function failedArchive(lots: Lot[], culture: CultureFilter = 'all'): { lots: Lot[]; byReason: { reason: string; count: number }[] } {
  const failed = lots.filter(l => l.failed && (culture === 'all' || l.culture === culture)).sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))
  const counts = new Map<string, number>()
  for (const l of failed) { const r = l.failReason ?? 'Non précisée'; counts.set(r, (counts.get(r) ?? 0) + 1) }
  const byReason = [...counts.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason))
  return { lots: failed, byReason }
}
