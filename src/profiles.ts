import type { Culture, Profile } from './types.ts'

const H = 24

/** Valeurs par défaut issues du document d'audit. Modifiables par lot (copiées au démarrage). */
export const PROFILES: Record<Culture, Profile> = {
  kombucha: { minHours: 7 * H, maxHours: 10 * H, phMaxReady: 4.2, phTooAcid: 3.0, refTempC: 24 },
  kefir: { minHours: 18, maxHours: 30, phMaxReady: 4.6, phTooAcid: null, refTempC: 22 },
  // Kéfir d'eau (phase 5) : 24 à 72 h vers 20-25 °C d'après une revue (pmc11259891) ; aucun seuil de pH
  // de sécurité trouvé dans les sources, donc aucun seuil par défaut.
  waterKefir: { minHours: 24, maxHours: 72, phMaxReady: null, phTooAcid: null, refTempC: 22 },
  yogurt: { minHours: 4, maxHours: 8, phMaxReady: 4.6, phTooAcid: null, refTempC: 42 },
}

export const CULTURES: Record<Culture, { label: string; defaultTempC: number; hint: string; color: string }> = {
  kombucha: { label: 'Kombucha', defaultTempC: 24, hint: 'Première fermentation : 7 à 10 jours', color: 'var(--kombucha)' },
  kefir: { label: 'Kéfir de lait', defaultTempC: 22, hint: 'Environ 24 h à température ambiante', color: 'var(--kefir)' },
  waterKefir: { label: 'Kéfir d’eau', defaultTempC: 22, hint: '24 à 72 h vers 20-25 °C', color: 'var(--water-kefir)' },
  yogurt: { label: 'Yaourt', defaultTempC: 42, hint: '4 à 6 h autour de 42 °C', color: 'var(--yogurt)' },
}
