/**
 * Sons de l'application : tous synthétisés (oscillateurs Web Audio), aucun fichier audio, aucune licence.
 * Ce module ne contient que des fonctions pures (testées dans tests/sound.test.mjs) ; la lecture est dans audio.ts.
 */

export type SoundName = 'tap' | 'tab' | 'toggle' | 'confirm' | 'danger' | 'success' | 'error' | 'bubble' | 'splash'

export interface SoundSettings {
  /** Sons des boutons et des confirmations. */
  enabled: boolean
  /** Volume général, de 0 à 1. */
  volume: number
  /** Bulles de fermentation en fond pendant que l'application est ouverte. */
  ambience: boolean
}

export const DEFAULT_SOUND: SoundSettings = { enabled: true, volume: 0.6, ambience: false }

/** Complète et borne des réglages de son lus en base (absents, anciens ou abîmés). */
export function normalizeSound(raw: unknown): SoundSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof SoundSettings, unknown>>
  const volume = typeof r.volume === 'number' && Number.isFinite(r.volume) ? Math.min(1, Math.max(0, Math.round(r.volume * 20) / 20)) : DEFAULT_SOUND.volume
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : DEFAULT_SOUND.enabled,
    volume,
    ambience: typeof r.ambience === 'boolean' ? r.ambience : DEFAULT_SOUND.ambience,
  }
}

/** Une note : début (s), fréquence de départ et d'arrivée (Hz), durée (s), niveau (0 à 1), forme d'onde. */
export interface Tone { t: number; f: number; f2: number; d: number; g: number; type: 'sine' | 'triangle' | 'square' }

/** Niveau maximal d'une note avant le volume général : volontairement bas, jamais de saturation. */
export const MAX_GAIN = 0.5

/** Gain général pour un volume de réglage de 0 à 1 (courbe douce : le volume bas reste très discret). */
export function masterGain(volume: number): number {
  const v = Math.min(1, Math.max(0, volume))
  return v ** 1.5
}

/** Une bulle : un « bloup » (sinus dont la hauteur monte vite puis s'éteint). */
export function bubble(t: number, rng: () => number, level = 1): Tone {
  const f = 260 + rng() * 520
  return { t, f, f2: f * (1.6 + rng() * 0.8), d: 0.04 + rng() * 0.07, g: (0.5 + rng() * 0.5) * level, type: 'sine' }
}

/** `count` bulles réparties au hasard sur `spanS` secondes, triées par instant de départ. */
export function bubbleTones(rng: () => number, count: number, spanS: number, level = 1): Tone[] {
  const out: Tone[] = []
  for (let i = 0; i < count; i++) out.push(bubble(rng() * spanS, rng, level))
  return out.sort((a, b) => a.t - b.t)
}

const note = (t: number, f: number, d: number, g: number, type: Tone['type'] = 'square', f2 = f): Tone => ({ t, f, f2, d, g, type })

/** Notes d'un son. `rng` ne sert qu'aux sons à bulles (injectable pour les tests). */
export function soundTones(name: SoundName, rng: () => number = Math.random): Tone[] {
  switch (name) {
    case 'tap': return [note(0, 660, 0.045, 0.5, 'triangle', 440)]
    case 'tab': return [note(0, 440, 0.04, 0.45, 'triangle'), note(0.045, 660, 0.06, 0.45, 'triangle')]
    case 'toggle': return [note(0, 1000, 0.02, 0.3), note(0.03, 1500, 0.03, 0.3)]
    case 'confirm': return [note(0, 523, 0.06, 0.35), note(0.07, 659, 0.06, 0.35), note(0.14, 784, 0.1, 0.35)]
    case 'danger': return [note(0, 300, 0.09, 0.5, 'triangle', 180)]
    case 'error': return [note(0, 220, 0.12, 0.4, 'square', 150), note(0.15, 196, 0.16, 0.4, 'square', 130)]
    case 'bubble': return [bubble(0, rng)]
    case 'success': return [...bubbleTones(rng, 4, 0.3), note(0.34, 784, 0.07, 0.3, 'triangle'), note(0.42, 1047, 0.14, 0.3, 'triangle')]
    case 'splash': return [...bubbleTones(rng, 7, 0.7), note(0.78, 880, 0.18, 0.3, 'triangle')]
  }
}

/** Durée totale d'un son (s). */
export function soundDuration(tones: readonly Tone[]): number {
  return tones.reduce((m, n) => Math.max(m, n.t + n.d), 0)
}

/** Ce que l'on sait d'un élément touché, sans dépendre du DOM (pour être testable). */
export interface TouchTarget { tag: string; classes: readonly string[]; role?: string | null; inputType?: string | null; disabled?: boolean }

/** Quel son pour un appui sur cet élément ? `null` : aucun. */
export function soundForTarget(t: TouchTarget): SoundName | null {
  if (t.disabled) return null
  const has = (c: string) => t.classes.includes(c)
  if (has('tab') || has('back')) return 'tab'
  if (t.role === 'radio' || t.role === 'checkbox' || t.role === 'switch' || t.role === 'tab' || t.role === 'option' || t.inputType === 'checkbox' || t.inputType === 'radio') return 'toggle'
  if (has('danger')) return 'danger'
  if (has('fab')) return 'confirm'
  return 'tap'
}
