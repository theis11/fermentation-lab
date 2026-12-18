import type { MeasureInput } from './lots.ts'

/**
 * Saisie rapide en une ligne, par exemple « pH 3,4 temp 24 », « ph3.4 24°C », « scoby 180 g pellicule fine note goût doux ».
 * Analyseur pur : il ne valide pas les plages (c'est le rôle de `checkMeasure`), il reconnaît les champs.
 */

export interface QuickValues { ph?: number; tempC?: number; scobyG?: number; pellicle?: string; note?: string }
export interface QuickResult { values: QuickValues; errors: string[] }

const NUM = String.raw`(-?\d+(?:[.,]\d+)?)`
type NumField = 'ph' | 'tempC' | 'scobyG'
const KEYWORDS: [RegExp, NumField][] = [
  [/^(ph)$/i, 'ph'],
  [/^(t|temp|tempe|temperature|température|°c?)$/i, 'tempC'],
  [/^(scoby|poids|p)$/i, 'scobyG'],
]
const LABEL: Record<NumField, string> = { ph: 'pH', tempC: 'température', scobyG: 'poids du SCOBY' }
const TEXT_KEYS = /^(note|pellicule|pell)$/i

const toNum = (s: string) => Number(s.replace(',', '.'))

export function parseQuickEntry(input: string): QuickResult {
  const values: QuickValues = {}
  const errors: string[] = []
  // Séparer un mot-clé collé à son nombre (« ph3,4 », « t24 ») et un nombre collé à son unité (« 24°C », « 180g »).
  const text = input
    .replace(/[=:]/g, ' ')
    .replace(new RegExp(String.raw`\b(ph|temp|t|scoby)${NUM}`, 'gi'), '$1 $2')
    .replace(new RegExp(String.raw`${NUM}\s*(°\s*c?|g)\b`, 'gi'), (_, n, u) => `${n} ${u.replace(/\s/g, '')}`)
    .replace(new RegExp(String.raw`${NUM}\s*°`, 'g'), '$1 °')
    .trim()
  if (!text) return { values, errors: ['Saisie vide. Exemple : « pH 3,4 temp 24 ».'] }

  const tokens = text.split(/\s+/)
  const set = (field: NumField, raw: string) => {
    if (values[field] != null) errors.push(`Valeur en double : ${LABEL[field]}.`)
    else values[field] = toNum(raw)
  }
  const isNum = (t: string | undefined) => t != null && new RegExp(`^${NUM}$`).test(t)

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    const textKey = TEXT_KEYS.exec(t)
    if (textKey) {
      // Texte libre jusqu'au prochain mot-clé de texte (note / pellicule) ou la fin.
      let j = i + 1
      while (j < tokens.length && !TEXT_KEYS.test(tokens[j])) j++
      const value = tokens.slice(i + 1, j).join(' ').trim()
      if (!value) errors.push(`« ${t} » sans texte.`)
      else if (/^note$/i.test(t)) values.note = values.note ? `${values.note} ${value}` : value
      else values.pellicle = value
      i = j - 1
      continue
    }
    const kw = KEYWORDS.find(([re]) => re.test(t))
    if (kw) {
      const n = tokens[i + 1]
      if (!isNum(n)) { errors.push(`« ${t} » doit être suivi d’un nombre.`); continue }
      set(kw[1], n!)
      i++
      // unité facultative après le nombre
      if (kw[1] === 'tempC' && /^°c?$/i.test(tokens[i + 1] ?? '')) i++
      if (kw[1] === 'scobyG' && /^g$/i.test(tokens[i + 1] ?? '')) i++
      continue
    }
    if (isNum(t)) {
      const unit = tokens[i + 1] ?? ''
      if (/^°c?$/i.test(unit)) { set('tempC', t); i++; continue }
      if (/^g$/i.test(unit)) { set('scobyG', t); i++; continue }
      errors.push(`Nombre « ${t} » sans indication : précise « pH ${t} » ou « temp ${t} ».`)
      continue
    }
    errors.push(`Je ne comprends pas « ${t} ». Mots reconnus : pH, temp, scoby, pellicule, note.`)
  }
  if (!errors.length && Object.keys(values).length === 0) errors.push('Aucune valeur reconnue.')
  return { values, errors }
}

/** Passage vers la validation commune de l'écran « Ajouter une mesure ». */
export function quickToMeasureInput(v: QuickValues, at: number): MeasureInput {
  const s = (n?: number) => (n == null ? '' : String(n))
  return { ph: s(v.ph), tempC: s(v.tempC), scobyG: s(v.scobyG), pellicle: v.pellicle ?? '', note: v.note ?? '', at }
}
