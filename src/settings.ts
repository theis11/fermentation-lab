import type { Settings, ThemeChoice } from './types.ts'

export const DEFAULT_SETTINGS: Settings = { theme: 'system', reminderAdvanceH: 2 }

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
  return { theme, reminderAdvanceH: adv }
}

/** Thème effectivement appliqué. */
export function resolveTheme(choice: ThemeChoice, systemPrefersLight: boolean): 'light' | 'dark' {
  return choice === 'system' ? (systemPrefersLight ? 'light' : 'dark') : choice
}
