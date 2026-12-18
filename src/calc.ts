import type { SourceId } from './sources.ts'
import type { Culture } from './types.ts'

/**
 * Calculateurs (fonctions pures). Les ratios par défaut sont modifiables à l'écran ;
 * chacun porte sa source, ou la mention « non sourcé » quand il vient de la pratique courante.
 */

export type Ingredient = 'water' | 'milk' | 'tea' | 'sugar' | 'starter' | 'grains' | 'yogurt'
export type Unit = 'g' | 'mL'

export interface Ratio {
  key: Ingredient
  label: string
  /** Quantité par litre de produit fini (g/L ou mL/L), ou pourcentage du volume si `percent`. */
  perL: number
  unit: Unit
  percent?: boolean
  min: number
  max: number
  note: string
  sources?: SourceId[]
}

export const RECIPES: Record<Culture, Ratio[]> = {
  kombucha: [
    { key: 'tea', label: 'Thé', perL: 10, unit: 'g', min: 0, max: 50, note: 'Thé noir 10 g/L : conditions d’une étude, pas une recette officielle.', sources: ['foods2026'] },
    { key: 'sugar', label: 'Sucre', perL: 70, unit: 'g', min: 0, max: 200, note: 'Sucre 70 g/L : mêmes conditions d’étude.', sources: ['foods2026'] },
    { key: 'starter', label: 'Kombucha de départ', perL: 10, unit: 'mL', percent: true, min: 0, max: 50, note: 'Part de kombucha précédent : l’audit ne la chiffre pas ; 10 % est une valeur de départ non sourcée.' },
  ],
  kefir: [
    { key: 'grains', label: 'Grains de kéfir', perL: 50, unit: 'g', min: 1, max: 200, note: 'Pas de norme : de 1 à 200 g/L selon les auteurs, 9 % (90 g/L) optimal en laboratoire à 28 °C. 50 g/L est une valeur de départ non sourcée.', sources: ['cambridge', 'aveiro'] },
  ],
  waterKefir: [
    { key: 'grains', label: 'Grains de kéfir d’eau', perL: 100, unit: 'g', min: 0, max: 300, note: 'Grains : 6 à 20 % selon une revue ; 100 g/L (10 %) est une valeur de départ dans cette fourchette.', sources: ['pmc11259891'] },
    { key: 'sugar', label: 'Sucre', perL: 60, unit: 'g', min: 0, max: 200, note: 'Sucre : 6 à 10 % selon la même revue ; 60 g/L est le bas de la fourchette.', sources: ['pmc11259891'] },
  ],
  yogurt: [
    { key: 'yogurt', label: 'Yaourt nature vivant (ferment)', perL: 125, unit: 'g', min: 0, max: 300, note: 'Ensemencement avec un yaourt vivant (S. thermophilus et L. bulgaricus) ; un pot de 125 g par litre est une valeur de départ non sourcée. Pour un ferment en sachet, suivre sa notice.', sources: ['smccd'] },
  ],
}

/** Liquide principal : eau pour le kombucha (moins la part de kombucha de départ) et le kéfir d'eau, lait sinon. */
export const BASE: Record<Culture, { key: Ingredient; label: string }> = {
  kombucha: { key: 'water', label: 'Eau' },
  kefir: { key: 'milk', label: 'Lait' },
  waterKefir: { key: 'water', label: 'Eau' },
  yogurt: { key: 'milk', label: 'Lait' },
}

export const VOLUME_PRESETS = [1, 2, 3, 4] as const
export const MAX_VOLUME_L = 50

export interface Line { key: Ingredient; label: string; amount: number; unit: Unit; kitchen: string }

/** Valeur décimale saisie au clavier français (« 1,5 ») ; NaN si invalide. */
export function parseDecimal(s: string): number {
  const t = s.trim().replace(',', '.')
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN
}

export function checkVolume(v: number): string | null {
  if (!Number.isFinite(v) || v <= 0) return 'Volume : un nombre positif, en litres.'
  if (v > MAX_VOLUME_L) return `Volume : ${MAX_VOLUME_L} L au plus.`
  return null
}

/** Quantités pour un volume de produit fini, avec ratios éventuellement modifiés. */
export function ingredients(culture: Culture, volumeL: number, overrides: Partial<Record<Ingredient, number>> = {}): Line[] {
  const lines: Line[] = []
  let baseMl = volumeL * 1000
  for (const r of RECIPES[culture]) {
    const perL = overrides[r.key] ?? r.perL
    const amount = r.percent ? (perL / 100) * volumeL * 1000 : perL * volumeL
    if (r.percent) baseMl -= amount
    lines.push({ key: r.key, label: r.label, amount: round(amount), unit: r.unit, kitchen: kitchen(r.key, amount) })
  }
  const base = BASE[culture]
  lines.unshift({ key: base.key, label: base.label, amount: round(Math.max(0, baseMl)), unit: 'mL', kitchen: kitchen(base.key, Math.max(0, baseMl)) })
  return lines
}

/* ---- mesures de cuisine ---- */

/** Volumes de référence (définitions usuelles) et équivalences en masse, cuillères rases : approximatives, non sourcées. */
export const SPOON_ML = { tasse: 250, cs: 15, cc: 5 } as const
export const GRAMS_PER: Partial<Record<Ingredient, { cs?: number; cc?: number; tasse?: number; sachet?: number; pot?: number }>> = {
  sugar: { tasse: 200, cs: 12, cc: 4 },
  tea: { cc: 2, sachet: 2 },
  grains: { cs: 15, cc: 5 },
  yogurt: { pot: 125, cs: 15 },
}
export const KITCHEN_NOTE = 'Équivalences approximatives (cuillères rases) : la balance reste plus juste.'

const FRAC: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' }

/** 1,5 → « 1 ½ », 0,25 → « ¼ » ; arrondi au quart. */
export function fraction(x: number): string {
  const q = Math.round(x * 4) / 4
  const whole = Math.floor(q)
  const rest = q - whole
  if (rest === 0) return String(whole)
  return whole === 0 ? FRAC[rest] : `${whole} ${FRAC[rest]}`
}

/** Pluriel à la française : à partir de 2. */
const plural = (n: number, one: string, many: string) => (n >= 2 ? many : one)

/** Mesure de cuisine la plus lisible pour une quantité (mL pour les liquides, g sinon). */
export function kitchen(key: Ingredient, amount: number): string {
  if (amount <= 0) return '—'
  if (key === 'water' || key === 'milk' || key === 'starter') {
    const t = amount / SPOON_ML.tasse
    if (t >= 0.5) return `≈ ${fraction(t)} ${plural(Math.round(t * 4) / 4, 'tasse', 'tasses')} de 250 mL`
    const cs = amount / SPOON_ML.cs
    return cs >= 1 ? `≈ ${fraction(Math.round(cs * 2) / 2)} c. à soupe` : `≈ ${fraction(Math.max(0.25, amount / SPOON_ML.cc))} c. à café`
  }
  const g = GRAMS_PER[key]
  if (!g) return '—'
  const parts: string[] = []
  if (g.pot) { const n = amount / g.pot; if (n >= 0.75) parts.push(`≈ ${fraction(n)} ${plural(Math.round(n * 4) / 4, 'pot', 'pots')} de ${g.pot} g`) }
  if (g.tasse && amount / g.tasse >= 0.5) {
    const n = amount / g.tasse
    parts.push(`≈ ${fraction(n)} ${plural(Math.round(n * 4) / 4, 'tasse', 'tasses')}`)
  } else if (g.cs && amount / g.cs >= 1 && !parts.length) {
    parts.push(`≈ ${fraction(Math.round((amount / g.cs) * 2) / 2)} c. à soupe`)
  } else if (g.cc && !parts.length) {
    parts.push(`≈ ${fraction(Math.max(0.25, Math.round((amount / g.cc) * 2) / 2))} c. à café`)
  }
  if (g.sachet) { const n = Math.round(amount / g.sachet); if (n >= 1) parts.push(`${n} ${plural(n, 'sachet', 'sachets')} de ${g.sachet} g`) }
  return parts.join(' ou ') || '—'
}

/* ---- seconde fermentation (kombucha) ---- */

export interface F2Input {
  /** Kombucha disponible après la première fermentation, en litres. */
  volumeL: number
  /** Contenance d'une bouteille, en mL. */
  bottleMl: number
  /** Remplissage de la bouteille, en % de sa contenance. */
  fillPct: number
  /** Jus de fruit, en % du liquide de chaque bouteille. */
  juicePct: number
  /** Sucres du jus, en g pour 100 mL (étiquette). */
  juiceSugarPer100: number
  /** Sucre ajouté, en g par litre de liquide en bouteille. */
  sugarPerL: number
}

export const F2_DEFAULTS: F2Input = { volumeL: 1, bottleMl: 500, fillPct: 90, juicePct: 10, juiceSugarPer100: 10, sugarPerL: 8 }
export const BOTTLE_PRESETS = [250, 330, 500, 750, 1000] as const

export interface F2Result {
  /** Bouteilles remplies au niveau voulu. */
  full: number
  /** Liquide restant (mL de kombucha) pour une bouteille incomplète, 0 si rien. */
  partialKombuchaMl: number
  perBottle: { liquidMl: number; kombuchaMl: number; juiceMl: number; sugarG: number; sugarKitchen: string; juiceSugarG: number; totalSugarG: number }
  /** Sucres ajoutés au total (sucre + sucres du jus), en g par litre en bouteille. */
  totalSugarPerL: number
  juiceTotalMl: number
  sugarTotalG: number
}

export function checkF2(i: F2Input): string[] {
  const e: string[] = []
  const v = checkVolume(i.volumeL); if (v) e.push(v)
  if (!(i.bottleMl >= 100 && i.bottleMl <= 5000)) e.push('Bouteille : entre 100 et 5 000 mL.')
  if (!(i.fillPct >= 50 && i.fillPct <= 100)) e.push('Remplissage : entre 50 et 100 %.')
  if (!(i.juicePct >= 0 && i.juicePct <= 50)) e.push('Jus : entre 0 et 50 % du liquide.')
  if (!(i.juiceSugarPer100 >= 0 && i.juiceSugarPer100 <= 30)) e.push('Sucres du jus : entre 0 et 30 g pour 100 mL.')
  if (!(i.sugarPerL >= 0 && i.sugarPerL <= 50)) e.push('Sucre ajouté : entre 0 et 50 g/L.')
  return e
}

/** Répartition en bouteilles : le jus s'ajoute au kombucha, dans la limite du remplissage. */
export function secondFermentation(i: F2Input): F2Result {
  const liquidMl = (i.bottleMl * i.fillPct) / 100
  const juiceMl = (liquidMl * i.juicePct) / 100
  const kombuchaMl = liquidMl - juiceMl
  const totalK = i.volumeL * 1000
  const full = kombuchaMl > 0 ? Math.floor(totalK / kombuchaMl + 1e-9) : 0
  const left = totalK - full * kombuchaMl
  const sugarG = (i.sugarPerL * liquidMl) / 1000
  const juiceSugarG = (i.juiceSugarPer100 * juiceMl) / 100
  return {
    full,
    partialKombuchaMl: round(left < 1 ? 0 : left),
    perBottle: {
      liquidMl: round(liquidMl), kombuchaMl: round(kombuchaMl), juiceMl: round(juiceMl),
      sugarG: round(sugarG), sugarKitchen: kitchen('sugar', sugarG), juiceSugarG: round(juiceSugarG), totalSugarG: round(sugarG + juiceSugarG),
    },
    totalSugarPerL: round(i.sugarPerL + (i.juiceSugarPer100 * 10 * i.juicePct) / 100),
    juiceTotalMl: round(full * juiceMl),
    sugarTotalG: round(full * sugarG),
  }
}

export const F2_NOTES = {
  defaults: 'Sucre ajouté, part de jus et remplissage : valeurs de départ non sourcées, à ajuster. L’audit ne chiffre ni la durée ni la pression de la seconde fermentation.',
  pressure: 'Plus il y a de sucre, plus il se forme de gaz : la surpression des bouteilles est un risque physique. Ouvre les bouteilles ou mets-les au frais à temps.',
}

function round(n: number): number { return Math.round(n * 10) / 10 }
