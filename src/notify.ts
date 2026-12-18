import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { planFullSync, planLotSync, reminderId, TEST_ID, type SyncPlan } from './reminders.ts'
import type { Lot } from './types.ts'

/**
 * granted : autorisées.
 * prompt : pas encore demandées (ou redemandables) → on peut afficher la fenêtre système.
 * denied : bloquées → seul l'utilisateur peut les réactiver dans les réglages Android.
 * web : navigateur (développement), pas de notifications.
 */
export type PermState = 'granted' | 'prompt' | 'denied' | 'web'

const native = () => Capacitor.isNativePlatform()
const toState = (display: string): PermState => (display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt')

export async function permissionState(): Promise<PermState> {
  if (!native()) return 'web'
  return toState((await LocalNotifications.checkPermissions()).display)
}

export async function requestPermission(): Promise<PermState> {
  if (!native()) return 'web'
  return toState((await LocalNotifications.requestPermissions()).display)
}

/** Android 12+ : alarmes exactes autorisées ? (sinon les rappels peuvent arriver en retard). */
export async function exactAlarmState(): Promise<'granted' | 'denied' | 'unknown'> {
  if (!native()) return 'unknown'
  try {
    const { exact_alarm } = await LocalNotifications.checkExactNotificationSetting()
    return exact_alarm === 'granted' ? 'granted' : 'denied'
  } catch { return 'unknown' }
}

export async function openExactAlarmSetting(): Promise<void> {
  if (native()) await LocalNotifications.changeExactNotificationSetting()
}

export async function scheduleTest(seconds: number): Promise<Date> {
  const at = new Date(Date.now() + seconds * 1000)
  await LocalNotifications.schedule({
    notifications: [{ id: TEST_ID, title: 'Fermentation Lab', body: 'Test réussi : les rappels fonctionnent, même application fermée.', schedule: { at, allowWhileIdle: true } }],
  })
  return at
}

/** Exécute un plan : annule, puis programme si la permission est accordée. Renvoie le nombre programmé. */
async function apply(plan: SyncPlan): Promise<number> {
  if (plan.cancel.length) await LocalNotifications.cancel({ notifications: plan.cancel.map(id => ({ id })) })
  if (!plan.schedule.length || (await permissionState()) !== 'granted') return 0
  await LocalNotifications.schedule({
    notifications: plan.schedule.map(r => ({
      id: r.id,
      title: r.title,
      body: r.body,
      actionTypeId: 'LOT',
      extra: { lotId: r.lotId },
      schedule: { at: new Date(r.at), allowWhileIdle: true },
    })),
  })
  return plan.schedule.length
}

/** Remplace les rappels d'un lot (création, date de démarrage modifiée, changement d'étape). */
export async function syncLotReminders(lot: Lot, advanceH: number): Promise<number> {
  if (!native()) return 0
  return apply(planLotSync(lot, Date.now(), advanceH))
}

/** Reprogramme tout : au lancement (filet de sécurité après redémarrage du téléphone) et après un réglage. */
export async function syncAllReminders(lots: Lot[], advanceH: number): Promise<number> {
  if (!native()) return 0
  const { notifications } = await LocalNotifications.getPending()
  return apply(planFullSync(lots, notifications.map(n => n.id), Date.now(), advanceH))
}

/**
 * Boutons « Fait » et « Reporter 1 h » dans la notification.
 * « Fait » appelle `onDone` (l'application l'inscrit au journal du lot).
 */
export async function setupActions(onDone: (lotId: string, at: number) => void | Promise<void>): Promise<void> {
  if (!native()) return
  await LocalNotifications.registerActionTypes({
    types: [{ id: 'LOT', actions: [{ id: 'done', title: 'Fait' }, { id: 'snooze', title: 'Reporter 1 h' }] }],
  })
  await LocalNotifications.removeAllListeners()
  await LocalNotifications.addListener('localNotificationActionPerformed', async ev => {
    const lotId = (ev.notification.extra as { lotId?: string } | undefined)?.lotId
    if (!lotId) return
    if (ev.actionId === 'done') return onDone(lotId, Date.now())
    if (ev.actionId !== 'snooze') return
    await LocalNotifications.schedule({
      notifications: [{
        id: reminderId(lotId, 'snooze'),
        title: ev.notification.title ?? 'Fermentation Lab',
        body: ev.notification.body ?? 'Rappel reporté.',
        actionTypeId: 'LOT',
        extra: { lotId },
        schedule: { at: new Date(Date.now() + 3_600_000), allowWhileIdle: true },
      }],
    })
  })
}
