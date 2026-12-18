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

/** Identifiant stable (FNV-1a) : reprogrammer remplace l'ancienne notification au lieu de la doubler. */
export function reminderId(lotId: string, key: ReminderKey): number {
  let h = 0x811c9dc5
  const s = `${lotId}:${key}`
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h & 0x7fffffff) || 1
}

/** Rappels futurs d'un lot en première étape : bientôt prêt, prêt, contrôle en retard. */
export function buildReminders(lot: Lot, now: number, advanceH = 2): Reminder[] {
  if (lot.stage !== 'f1') return []
  const p = lot.profile
  const readyAt = lot.stageStartedAt + p.minHours * H
  const lateAt = lot.stageStartedAt + p.maxHours * H
  const out: Reminder[] = []
  if (advanceH < p.minHours) out.push({ id: reminderId(lot.id, 'soon'), at: readyAt - advanceH * H, lotId: lot.id, title: lot.name, body: `Bientôt prêt (dans ${advanceH} h).` })
  out.push({ id: reminderId(lot.id, 'ready'), at: readyAt, lotId: lot.id, title: lot.name, body: 'C’est le moment de contrôler : goût, odeur, pH.' })
  out.push({ id: reminderId(lot.id, 'late'), at: lateAt, lotId: lot.id, title: lot.name, body: 'Contrôle en retard : vérifie ce lot.' })
  return out.filter(r => r.at > now)
}
