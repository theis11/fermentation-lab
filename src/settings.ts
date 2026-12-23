import type { Settings, ThemeChoice } from './types.ts'
import { DEFAULT_SOUND, normalizeSound } from './sound.ts'

export const DEFAULT_SETTINGS: Settings = { theme: 'system', reminderAdvanceH: 2, q10: 2.5, sound: DEFAULT_SOUND }

/** Choix du facteur Q10 (sensibilité à la température de l'estimation). */
export const Q10_CHOICES = [1.5, 2, 2.5, 3, 3.5] as const

/** Choix proposés dans les réglages (heures). 0 : pas de rappel « bientôt prêt ». */
export const ADVANCE_CHOICES = [0, 1, 2, 3, 6, 12] as const

const THEMES: ThemeChoice[] = ['system', 'light', 'dark']

/** Complète et borne des réglages lus en base (absents, anciens ou abîmés). */
export function normalizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Settings, unknown>>
  const theme = THEMES.includes(r.theme as ThemeChoice) ? (r.theme as ThemeChoice) : DEFAULT_SETTINGS.theme
  const adv = typeof r.reminderAdvanceH === 'number' && Number.isFinite(r.reminderAdvanceH)
    ? Math.min(48, Math.max(0, r.reminderAdvanceH))
    : DEFAULT_SETTINGS.reminderAdvanceH
  const q10 = typeof r.q10 === 'number' && Number.isFinite(r.q10) ? Math.min(4, Math.max(1, r.q10)) : DEFAULT_SETTINGS.q10
  return { theme, reminderAdvanceH: adv, q10, sound: normalizeSound(r.sound) }
}

/** Thème effectivement appliqué. */
export function resolveTheme(choice: ThemeChoice, systemPrefersLight: boolean): 'light' | 'dark' {
  return choice === 'system' ? (systemPrefersLight ? 'light' : 'dark') : choice
}
