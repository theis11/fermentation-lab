import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

export type PermState = 'granted' | 'prompt' | 'denied' | 'web'

export async function permissionState(): Promise<PermState> {
  if (!Capacitor.isNativePlatform()) return 'web'
  const { display } = await LocalNotifications.checkPermissions()
  if (display === 'granted') return 'granted'
  if (display === 'denied') return 'denied'
  return 'prompt'
}

export async function requestPermission(): Promise<PermState> {
  if (!Capacitor.isNativePlatform()) return 'web'
  const { display } = await LocalNotifications.requestPermissions()
  return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt'
}

// Identifiant déterministe : reprogrammer remplace l'ancienne notification (pas de doublon).
export const TEST_ID = 1001

export async function scheduleTest(seconds: number): Promise<Date> {
  const at = new Date(Date.now() + seconds * 1000)
  await LocalNotifications.schedule({
    notifications: [
      {
        id: TEST_ID,
        title: 'Fermentation Lab',
        body: 'Test réussi : les rappels fonctionnent, même application fermée.',
        schedule: { at, allowWhileIdle: true },
      },
    ],
  })
  return at
}
