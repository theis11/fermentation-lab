import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { buildReminders, reminderId, REMINDER_KEYS } from './reminders.ts'
import type { Lot } from './types.ts'

export type PermState = 'granted' | 'prompt' | 'denied' | 'web'

const native = () => Capacitor.isNativePlatform()

export async function permissionState(): Promise<PermState> {
  if (!native()) return 'web'
  const { display } = await LocalNotifications.checkPermissions()
  return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt'
}

export async function requestPermission(): Promise<PermState> {
  if (!native()) return 'web'
  const { display } = await LocalNotifications.requestPermissions()
  return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt'
}

export const TEST_ID = 1001

export async function scheduleTest(seconds: number): Promise<Date> {
  const at = new Date(Date.now() + seconds * 1000)
  await LocalNotifications.schedule({
    notifications: [{ id: TEST_ID, title: 'Fermentation Lab', body: 'Test réussi : les rappels fonctionnent, même application fermée.', schedule: { at, allowWhileIdle: true } }],
  })
  return at
}

/** Remplace les rappels d'un lot : annule les identifiants connus, puis programme les futurs. */
export async function syncLotReminders(lot: Lot, advanceH = 2): Promise<number> {
  if (!native()) return 0
  await LocalNotifications.cancel({ notifications: REMINDER_KEYS.map(k => ({ id: reminderId(lot.id, k) })) })
  const list = buildReminders(lot, Date.now(), advanceH)
  if (!list.length) return 0
  const perm = await permissionState()
  if (perm !== 'granted') return 0
  await LocalNotifications.schedule({
    notifications: list.map(r => ({
      id: r.id,
      title: r.title,
      body: r.body,
      actionTypeId: 'LOT',
      extra: { lotId: r.lotId },
      schedule: { at: new Date(r.at), allowWhileIdle: true },
    })),
  })
  return list.length
}

export async function cancelLotReminders(lotId: string): Promise<void> {
  if (!native()) return
  await LocalNotifications.cancel({ notifications: REMINDER_KEYS.map(k => ({ id: reminderId(lotId, k) })) })
}

/** Boutons « Fait » et « Reporter 1 h » dans la notification. */
export async function setupActions(): Promise<void> {
  if (!native()) return
  await LocalNotifications.registerActionTypes({
    types: [{ id: 'LOT', actions: [{ id: 'done', title: 'Fait' }, { id: 'snooze', title: 'Reporter 1 h' }] }],
  })
  await LocalNotifications.addListener('localNotificationActionPerformed', async ev => {
    if (ev.actionId !== 'snooze') return
    const lotId = (ev.notification.extra as { lotId?: string } | undefined)?.lotId
    if (!lotId) return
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
