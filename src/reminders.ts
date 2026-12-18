import type { Lot } from './types.ts'

export interface Reminder {
  id: number
  at: number
  title: string
  body: string
  lotId: string
}

export const REMINDER_KEYS = ['soon', 'ready', 'late', 'snooze'] as const
export type ReminderKey = (typeof REMINDER_KEYS)[number]

const H = 3_600_000

/** Identifiant de la notification de test (phase 0) : jamais annulé par la reprogrammation. */
export const TEST_ID = 1001

/** Identifiant stable (FNV-1a) : reprogrammer remplace l'ancienne notification au lieu de la doubler. */
export function reminderId(lotId: string, key: ReminderKey): number {
  let h = 0x811c9dc5
  const s = `${lotId}:${key}`
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  const id = (h & 0x7fffffff) || 1
  return id === TEST_ID ? id + 1 : id
}

/** Tous les identifiants qu'un lot peut occuper. */
export const lotReminderIds = (lotId: string) => REMINDER_KEYS.map(k => reminderId(lotId, k))

const fmtH = (h: number) => (h < 1 ? `${Math.round(h * 60)} min` : `${h} h`)

/** Rappels futurs d'un lot en première étape : bientôt prêt, prêt, contrôle en retard. */
export function buildReminders(lot: Lot, now: number, advanceH = 2): Reminder[] {
  if (lot.stage !== 'f1' || lot.archived || lot.continuous) return []
  const p = lot.profile
  const readyAt = lot.stageStartedAt + p.minHours * H
  const lateAt = lot.stageStartedAt + p.maxHours * H
  const out: Reminder[] = []
  if (advanceH > 0 && advanceH < p.minHours) out.push({ id: reminderId(lot.id, 'soon'), at: readyAt - advanceH * H, lotId: lot.id, title: lot.name, body: `Bientôt prêt (dans ${fmtH(advanceH)}).` })
  out.push({ id: reminderId(lot.id, 'ready'), at: readyAt, lotId: lot.id, title: lot.name, body: 'C’est le moment de contrôler : goût, odeur, pH.' })
  out.push({ id: reminderId(lot.id, 'late'), at: lateAt, lotId: lot.id, title: lot.name, body: 'Contrôle en retard : vérifie ce lot.' })
  return out.filter(r => r.at > now)
}

export interface SyncPlan {
  /** Identifiants à annuler avant de programmer. */
  cancel: number[]
  schedule: Reminder[]
}

/**
 * Plan pour un lot modifié (création, date de démarrage, étape) : on annule tous ses identifiants,
 * report compris, puis on programme les rappels futurs. Même identifiant = remplacement, jamais de doublon.
 */
export function planLotSync(lot: Lot, now: number, advanceH: number): SyncPlan {
  return { cancel: lotReminderIds(lot.id), schedule: buildReminders(lot, now, advanceH) }
}

/**
 * Plan au lancement de l'application (et après un changement de réglage) : reprogramme les rappels de
 * tous les lots et annule les notifications en attente qui ne correspondent plus à rien (lot supprimé,
 * terminé…). Un report (« Reporter ») d'un lot encore en cours est conservé.
 */
export function planFullSync(lots: Lot[], pendingIds: number[], now: number, advanceH: number): SyncPlan {
  const schedule = lots.flatMap(l => buildReminders(l, now, advanceH))
  const keep = new Set<number>([TEST_ID])
  for (const l of lots) if (l.stage === 'f1' && !l.archived) keep.add(reminderId(l.id, 'snooze'))
  const all = new Set([...lots.flatMap(l => lotReminderIds(l.id)), ...pendingIds])
  return { cancel: [...all].filter(id => !keep.has(id)), schedule }
}
