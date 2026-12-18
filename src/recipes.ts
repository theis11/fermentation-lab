// Recettes avec versions : fonctions pures. Une version n'est jamais modifiée ; un lot garde la version exacte utilisée.
import { PROFILES, CULTURES } from './profiles.ts'
import { newLot, parseNumber } from './lots.ts'
import { firstStageHours } from './suggest.ts'
import type { Culture, Lot, LotEvent, Recipe, RecipeVersion } from './types.ts'

export type ParamKey = keyof RecipeVersion['params']

/** Champs de quantité par culture, dans l'ordre d'affichage. */
export const PARAM_FIELDS: Record<Culture, ParamKey[]> = {
  kombucha: ['volumeL', 'teaG', 'sugarG', 'scobyG'],
  kefir: ['volumeL', 'grainsG', 'milkMl'],
  waterKefir: ['volumeL', 'grainsG', 'sugarG'],
  yogurt: ['volumeL'],
}

export const PARAM_LABEL: Record<ParamKey, { label: string; unit: string; max: number }> = {
  volumeL: { label: 'Volume', unit: 'L', max: 100 },
  teaG: { label: 'Thé', unit: 'g', max: 5_000 },
  sugarG: { label: 'Sucre', unit: 'g', max: 50_000 },
  scobyG: { label: 'SCOBY', unit: 'g', max: 10_000 },
  grainsG: { label: 'Grains', unit: 'g', max: 5_000 },
  milkMl: { label: 'Lait', unit: 'mL', max: 100_000 },
}

/** Cultures qui peuvent fermenter en continu : kéfir de lait (phase 3), kombucha en fût à robinet (phase 5). */
export const CONTINUOUS_CULTURES: Culture[] = ['kefir', 'kombucha']

/** Unité de la durée cible à la saisie : jours pour le kombucha, heures sinon. */
export const DURATION_UNIT: Record<Culture, { label: string; hours: number }> = {
  kombucha: { label: 'jours', hours: 24 },
  kefir: { label: 'heures', hours: 1 },
  waterKefir: { label: 'heures', hours: 1 },
  yogurt: { label: 'heures', hours: 1 },
}

const fr = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')

/** Formulaire d'une version : texte saisi tel quel. */
export interface VersionForm {
  tempC: string
  minDur: string
  maxDur: string
  params: Partial<Record<ParamKey, string>>
  continuous: boolean
  steps: string
  change: string
}

/** Formulaire prérempli : depuis une version existante, sinon les valeurs par défaut de la culture. */
export function formFrom(culture: Culture, v?: Pick<RecipeVersion, 'tempC' | 'params' | 'minHours' | 'maxHours' | 'continuous' | 'steps'>): VersionForm {
  const u = DURATION_UNIT[culture].hours
  const p = PROFILES[culture]
  const params: Partial<Record<ParamKey, string>> = {}
  for (const k of PARAM_FIELDS[culture]) { const x = v?.params[k]; if (x != null) params[k] = fr(x) }
  return {
    tempC: fr(v?.tempC ?? CULTURES[culture].defaultTempC),
    minDur: fr((v?.minHours ?? p.minHours) / u),
    maxDur: fr((v?.maxHours ?? p.maxHours) / u),
    params,
    continuous: CONTINUOUS_CULTURES.includes(culture) && !!v?.continuous,
    steps: v?.steps ?? '',
    change: '',
  }
}

/** Paramètres d'un lot repris dans une recette (« Enregistrer comme recette »). */
export function formFromLot(lot: Lot): VersionForm {
  const { pellicleNote: _drop, ...params } = lot.params
  return formFrom(lot.culture, { tempC: lot.tempC, params, minHours: lot.profile.minHours, maxHours: lot.profile.maxHours, continuous: lot.continuous })
}

export type VersionContent = Pick<RecipeVersion, 'tempC' | 'params' | 'minHours' | 'maxHours' | 'continuous' | 'steps' | 'change'>

/** Valide un formulaire. Erreurs en français ; aucune version n'est créée tant qu'il en reste. */
export function readForm(culture: Culture, f: VersionForm): { content?: VersionContent; errors: string[] } {
  const errors: string[] = []
  const num = (s: string, label: string, min: number, max: number, required: boolean): number | undefined => {
    const v = parseNumber(s)
    if (v === undefined) { if (required) errors.push(`${label} : obligatoire.`); return undefined }
    if (Number.isNaN(v)) { errors.push(`${label} : nombre invalide.`); return undefined }
    if (v < min || v > max) { errors.push(`${label} : entre ${fr(min)} et ${fr(max)}.`); return undefined }
    return v
  }
  const unit = DURATION_UNIT[culture]
  const tempC = num(f.tempC, 'Température', 0, 100, true)
  const minD = num(f.minDur, `Durée minimale (${unit.label})`, unit.hours === 24 ? 0.5 : 1, unit.hours === 24 ? 60 : 240, true)
  const maxD = num(f.maxDur, `Durée maximale (${unit.label})`, unit.hours === 24 ? 0.5 : 1, unit.hours === 24 ? 60 : 240, true)
  if (minD != null && maxD != null && maxD < minD) errors.push('La durée maximale doit être supérieure ou égale à la durée minimale.')
  const params: RecipeVersion['params'] = {}
  for (const k of PARAM_FIELDS[culture]) {
    const d = PARAM_LABEL[k]
    const v = num(f.params[k] ?? '', `${d.label} (${d.unit})`, 0, d.max, false)
    if (v != null) params[k] = v
  }
  if (errors.length) return { errors }
  const content: VersionContent = { tempC: tempC!, params, minHours: Math.round(minD! * unit.hours * 100) / 100, maxHours: Math.round(maxD! * unit.hours * 100) / 100 }
  if (CONTINUOUS_CULTURES.includes(culture) && f.continuous) content.continuous = true
  if (f.steps.trim()) content.steps = f.steps.trim()
  if (f.change.trim()) content.change = f.change.trim()
  return { content, errors }
}

export function versionsOf(versions: RecipeVersion[], recipeId: string): RecipeVersion[] {
  return versions.filter(v => v.recipeId === recipeId).sort((a, b) => a.n - b.n)
}

export function latestVersion(versions: RecipeVersion[], recipeId: string): RecipeVersion | undefined {
  const vs = versionsOf(versions, recipeId)
  return vs[vs.length - 1]
}

/** Nouvelle recette et sa version 1. */
export function createRecipe(input: { id: string; versionId: string; culture: Culture; name: string; now: number; content: VersionContent; fromLotId?: string }): { recipe: Recipe; version: RecipeVersion } {
  const name = input.name.trim()
  if (!name) throw new Error('Donne un nom à la recette.')
  return {
    recipe: { id: input.id, culture: input.culture, name, createdAt: input.now },
    version: { id: input.versionId, recipeId: input.id, n: 1, createdAt: input.now, ...pick(input.content), ...(input.fromLotId ? { fromLotId: input.fromLotId } : {}) },
  }
}

/** Ne garde que le contenu d'une version (jamais id, numéro ni recette, même si l'objet reçu en porte). */
function pick(c: VersionContent): VersionContent {
  const out: VersionContent = { tempC: c.tempC, params: { ...c.params }, minHours: c.minHours, maxHours: c.maxHours }
  if (c.continuous) out.continuous = true
  if (c.steps) out.steps = c.steps
  if (c.change) out.change = c.change
  return out
}

const sameContent = (a: VersionContent, b: VersionContent) => diffVersions(a, b).length === 0 && (a.steps ?? '') === (b.steps ?? '')

/** Version suivante. Refusée si rien ne change (ni quantités, ni durées, ni déroulé). */
export function nextVersion(existing: RecipeVersion[], recipeId: string, input: { id: string; now: number; content: VersionContent; fromLotId?: string }): RecipeVersion {
  const prev = latestVersion(existing, recipeId)
  if (prev && sameContent(prev, input.content)) throw new Error(`Rien ne change par rapport à la version ${prev.n} : aucune nouvelle version créée.`)
  return { id: input.id, recipeId, n: (prev?.n ?? 0) + 1, createdAt: input.now, ...pick(input.content), ...(input.fromLotId ? { fromLotId: input.fromLotId } : {}) }
}

const durText = (h: number) => (h >= 48 ? `${fr(h / 24)} j` : `${fr(h)} h`)

/** Différences lisibles entre deux versions (quantités, température, durées, mode continu). */
export function diffVersions(a: VersionContent, b: VersionContent): string[] {
  const out: string[] = []
  const show = (v: number | undefined, unit: string) => (v == null ? '—' : `${fr(v)} ${unit}`)
  if (a.tempC !== b.tempC) out.push(`Température : ${fr(a.tempC)} °C → ${fr(b.tempC)} °C`)
  for (const k of Object.keys(PARAM_LABEL) as ParamKey[]) {
    if (a.params[k] !== b.params[k]) out.push(`${PARAM_LABEL[k].label} : ${show(a.params[k], PARAM_LABEL[k].unit)} → ${show(b.params[k], PARAM_LABEL[k].unit)}`)
  }
  if (a.minHours !== b.minHours || a.maxHours !== b.maxHours) out.push(`Durée cible : ${durText(a.minHours)} à ${durText(a.maxHours)} → ${durText(b.minHours)} à ${durText(b.maxHours)}`)
  if (!!a.continuous !== !!b.continuous) out.push(b.continuous ? 'Passe en fermentation continue' : 'Quitte la fermentation continue')
  if ((a.steps ?? '') !== (b.steps ?? '') && out.length) out.push('Déroulé modifié')
  return out
}

/** Diff avec la version précédente ; pour la version 1, liste vide. Le déroulé seul compte aussi. */
export function changesFromPrevious(versions: RecipeVersion[], v: RecipeVersion): string[] {
  const prev = versionsOf(versions, v.recipeId).filter(x => x.n < v.n).pop()
  if (!prev) return []
  const d = diffVersions(prev, v)
  if (!d.length && (prev.steps ?? '') !== (v.steps ?? '')) return ['Déroulé modifié']
  return d
}

/** Démarrage en un geste : un lot complet tiré de la version, démarré maintenant. */
export function lotFromRecipe(recipe: Recipe, v: RecipeVersion, input: { id: string; now: number; lots: Lot[] }): Lot {
  const k = input.lots.filter(l => l.recipeId === recipe.id).length + 1
  const lot = newLot({ id: input.id, culture: recipe.culture, name: `${recipe.name} n° ${k}`, startedAt: input.now, tempC: v.tempC, params: { ...v.params } })
  lot.profile = { ...lot.profile, minHours: v.minHours, maxHours: v.maxHours }
  if (CONTINUOUS_CULTURES.includes(recipe.culture) && v.continuous) lot.continuous = true
  lot.recipeId = recipe.id
  lot.recipeVersionId = v.id
  return lot
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export interface VersionStats { lots: number; active: number; done: number; failed: number; medianH: number | null; medianPh: number | null }

/** Bilan d'une version : lots, réussis, ratés, durée médiane de la première étape et pH final médian des lots réussis. */
export function versionStats(versionId: string, lots: Lot[], eventsByLot: Map<string, LotEvent[]>): VersionStats {
  const mine = lots.filter(l => l.recipeVersionId === versionId)
  const done = mine.filter(l => l.archived && !l.failed)
  const hours = done.map(l => firstStageHours(l, eventsByLot.get(l.id) ?? [])).filter((h): h is number => h != null)
  const phs = done.map(l => (eventsByLot.get(l.id) ?? []).filter(e => e.ph != null).sort((a, b) => b.at - a.at)[0]?.ph).filter((p): p is number => p != null)
  return {
    lots: mine.length,
    active: mine.filter(l => !l.archived).length,
    done: done.length,
    failed: mine.filter(l => l.failed).length,
    medianH: hours.length ? median(hours) : null,
    medianPh: phs.length ? Math.round(median(phs) * 100) / 100 : null,
  }
}

/** Recettes à proposer au démarrage : non retirées, avec au moins une version, les plus utilisées d'abord. */
export function startable(recipes: Recipe[], versions: RecipeVersion[], lots: Lot[], culture?: Culture): { recipe: Recipe; version: RecipeVersion }[] {
  const uses = (id: string) => lots.filter(l => l.recipeId === id).length
  return recipes
    .filter(r => !r.archived && (!culture || r.culture === culture))
    .map(r => ({ recipe: r, version: latestVersion(versions, r.id) }))
    .filter((x): x is { recipe: Recipe; version: RecipeVersion } => !!x.version)
    .sort((a, b) => uses(b.recipe.id) - uses(a.recipe.id) || a.recipe.name.localeCompare(b.recipe.name, 'fr'))
}

/** Résumé d'une version sur une ligne : « 2 L · thé 10 g · sucre 140 g · 24 °C · 7 à 10 j ». */
export function versionSummary(culture: Culture, v: Pick<RecipeVersion, 'tempC' | 'params' | 'minHours' | 'maxHours' | 'continuous'>): string {
  const parts = PARAM_FIELDS[culture].filter(k => v.params[k] != null).map(k => (k === 'volumeL' ? `${fr(v.params[k]!)} L` : `${PARAM_LABEL[k].label.toLowerCase()} ${fr(v.params[k]!)} ${PARAM_LABEL[k].unit}`))
  parts.push(`${fr(v.tempC)} °C`)
  parts.push(v.continuous ? 'continu' : v.minHours === v.maxHours ? durText(v.minHours) : `${durText(v.minHours)} à ${durText(v.maxHours)}`.replace(/ j à (.*) j$/, ' à $1 j').replace(/ h à (.*) h$/, ' à $1 h'))
  return parts.join(' · ')
}

