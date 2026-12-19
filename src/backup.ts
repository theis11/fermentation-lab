import type { Culture, CultureEvent, CultureEventType, CultureStock, EventType, Ingredient, Lot, LotEvent, Recipe, RecipeVersion, Settings, ShoppingItem, StockMove, StockType } from './types.ts'
import { normalizeSettings } from './settings.ts'
import { checkFavorite, type Favorite } from './favorites.ts'

/**
 * Sauvegarde : export et import JSON versionnés, export CSV des mesures. Fonctions pures.
 * Les photos ne sont pas incluses dans le JSON (fichiers binaires, voir la pull request de la phase 2).
 */

export const FORMAT = 'fermentation-lab'
export const FORMAT_VERSION = 1

export interface Backup {
  format: typeof FORMAT
  version: number
  exportedAt: string
  lots: Lot[]
  events: LotEvent[]
  /** Hôtel de cultures (facultatif dans le format 1 : absent des sauvegardes antérieures à l'hôtel). */
  cultures: CultureStock[]
  cultureEvents: CultureEvent[]
  /** Recettes et versions (facultatives dans le format 1 : absentes des sauvegardes antérieures aux recettes). */
  recipes: Recipe[]
  recipeVersions: RecipeVersion[]
  /** Stock d'ingrédients et liste de courses (facultatifs dans le format 1). */
  ingredients: Ingredient[]
  stockMoves: StockMove[]
  shopping: ShoppingItem[]
  /** Favoris de l'onglet Science (facultatifs dans le format 1). */
  favorites: Favorite[]
  settings: Settings
}

export interface BackupData {
  lots: Lot[]
  events: LotEvent[]
  cultures: CultureStock[]
  cultureEvents: CultureEvent[]
  recipes: Recipe[]
  recipeVersions: RecipeVersion[]
  ingredients: Ingredient[]
  stockMoves: StockMove[]
  shopping: ShoppingItem[]
  favorites?: Favorite[]
  settings: Settings
}

export function buildBackup(data: BackupData, now: number): Backup {
  return { format: FORMAT, version: FORMAT_VERSION, exportedAt: new Date(now).toISOString(), lots: data.lots, events: data.events, cultures: data.cultures, cultureEvents: data.cultureEvents, recipes: data.recipes ?? [], recipeVersions: data.recipeVersions ?? [], ingredients: data.ingredients ?? [], stockMoves: data.stockMoves ?? [], shopping: data.shopping ?? [], favorites: data.favorites ?? [], settings: data.settings }
}

export const backupFileName = (now: number, ext: 'json' | 'csv') => `fermentation-lab-${new Date(now).toISOString().slice(0, 10)}.${ext}`

/** Erreur d'import : message en français, prêt à afficher. */
export class ImportError extends Error {}

const CULTURES: Culture[] = ['kombucha', 'kefir', 'waterKefir', 'yogurt']
const STAGES = ['f1', 'f2', 'fridge', 'done']
const EVENT_TYPES: EventType[] = ['demarrage', 'mesure', 'note', 'photo', 'etape', 'nourrissage', 'recolte', 'echec']

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const optNum = (v: unknown) => v === undefined || isNum(v)
const optNumOrNull = (v: unknown) => v === null || isNum(v)
const optStr = (v: unknown) => v === undefined || typeof v === 'string'

function checkLot(l: unknown, i: number): string | null {
  const where = `Lot n° ${i + 1}`
  if (!isObj(l)) return `${where} : format illisible.`
  if (!isStr(l.id)) return `${where} : identifiant manquant.`
  const name = typeof l.name === 'string' ? ` (« ${l.name} »)` : ''
  if (!CULTURES.includes(l.culture as Culture)) return `${where}${name} : culture inconnue « ${String(l.culture)} ».`
  if (typeof l.name !== 'string') return `${where} : nom manquant.`
  if (!isNum(l.startedAt) || !isNum(l.stageStartedAt)) return `${where}${name} : date de démarrage invalide.`
  if (!STAGES.includes(l.stage as string)) return `${where}${name} : étape inconnue « ${String(l.stage)} ».`
  if (!isNum(l.tempC)) return `${where}${name} : température prévue invalide.`
  if (!isObj(l.params)) return `${where}${name} : paramètres manquants.`
  for (const [k, v] of Object.entries(l.params)) if (k === 'pellicleNote' ? typeof v !== 'string' : !isNum(v)) return `${where}${name} : paramètre « ${k} » invalide.`
  const p = l.profile
  if (!isObj(p) || !isNum(p.minHours) || !isNum(p.maxHours) || !optNumOrNull(p.phMaxReady) || !optNumOrNull(p.phTooAcid) || !optNum(p.refTempC)) return `${where}${name} : profil (durées, seuils) invalide.`
  if (typeof l.archived !== 'boolean') return `${where}${name} : indicateur d’archivage manquant.`
  if (!optNum(l.endedAt) || !optNum(l.f1EndedAt) || !optStr(l.failReason) || !optStr(l.failNote) || !optStr(l.cultureId) || !optStr(l.recipeId) || !optStr(l.recipeVersionId) || !(l.continuous === undefined || typeof l.continuous === 'boolean')) return `${where}${name} : champ facultatif invalide.`
  return null
}

function checkEvent(e: unknown, i: number, lotIds: Set<string>): string | null {
  const where = `Événement n° ${i + 1}`
  if (!isObj(e)) return `${where} : format illisible.`
  if (!isStr(e.id)) return `${where} : identifiant manquant.`
  if (!isStr(e.lotId) || !lotIds.has(e.lotId)) return `${where} : lot associé introuvable dans le fichier.`
  if (!isNum(e.at)) return `${where} : date invalide.`
  if (!EVENT_TYPES.includes(e.type as EventType)) return `${where} : type inconnu « ${String(e.type)} ».`
  if (!optNum(e.ph) || !optNum(e.tempC) || !optNum(e.scobyG) || !optStr(e.pellicle) || !optStr(e.text) || !optStr(e.photoId) || !optNum(e.volumeL) || !optNum(e.sugarG) || !optNum(e.teaG)) return `${where} : valeur de mesure invalide.`
  return null
}

const STOCK_TYPES: StockType[] = ['scoby', 'grains-kefir', 'grains-kefir-eau', 'starter-yaourt']
const CULTURE_EVENT_TYPES: CultureEventType[] = ['creation', 'nourrissage', 'pesee', 'note', 'retrait']

function checkStock(c: unknown, i: number): string | null {
  const where = `Culture n° ${i + 1}`
  if (!isObj(c) || !isStr(c.id)) return `${where} : identifiant manquant.`
  if (!STOCK_TYPES.includes(c.type as StockType)) return `${where} : type inconnu « ${String(c.type)} ».`
  if (typeof c.name !== 'string' || !isNum(c.createdAt)) return `${where} : nom ou date invalide.`
  if (!optStr(c.origin) || !optStr(c.notes) || !optNum(c.feedEveryDays) || !(c.retired === undefined || typeof c.retired === 'boolean')) return `${where} : champ facultatif invalide.`
  return null
}

function checkStockEvent(e: unknown, i: number, ids: Set<string>): string | null {
  const where = `Événement de culture n° ${i + 1}`
  if (!isObj(e) || !isStr(e.id)) return `${where} : identifiant manquant.`
  if (!isStr(e.cultureId) || !ids.has(e.cultureId)) return `${where} : culture associée introuvable dans le fichier.`
  if (!isNum(e.at) || !CULTURE_EVENT_TYPES.includes(e.type as CultureEventType)) return `${where} : date ou type invalide.`
  if (!optNum(e.weightG) || !optStr(e.text)) return `${where} : valeur invalide.`
  return null
}

function checkRecipe(r: unknown, i: number): string | null {
  const where = `Recette n° ${i + 1}`
  if (!isObj(r) || !isStr(r.id)) return `${where} : identifiant manquant.`
  if (!CULTURES.includes(r.culture as Culture)) return `${where} : culture inconnue « ${String(r.culture)} ».`
  if (!isStr(r.name) || !isNum(r.createdAt)) return `${where} : nom ou date invalide.`
  if (!(r.archived === undefined || typeof r.archived === 'boolean')) return `${where} : champ facultatif invalide.`
  return null
}

function checkRecipeVersion(v: unknown, i: number, ids: Set<string>): string | null {
  const where = `Version de recette n° ${i + 1}`
  if (!isObj(v) || !isStr(v.id)) return `${where} : identifiant manquant.`
  if (!isStr(v.recipeId) || !ids.has(v.recipeId)) return `${where} : recette associée introuvable dans le fichier.`
  if (!isNum(v.n) || !Number.isInteger(v.n) || v.n < 1 || !isNum(v.createdAt)) return `${where} : numéro ou date invalide.`
  if (!isNum(v.tempC) || !isNum(v.minHours) || !isNum(v.maxHours) || v.maxHours < v.minHours) return `${where} : température ou durées invalides.`
  if (!isObj(v.params) || Object.values(v.params).some(x => !isNum(x))) return `${where} : quantités invalides.`
  if (!optStr(v.steps) || !optStr(v.change) || !optStr(v.fromLotId) || !(v.continuous === undefined || typeof v.continuous === 'boolean')) return `${where} : champ facultatif invalide.`
  return null
}

const UNITS = ['g', 'mL', 'pièce']
const USES = ['teaG', 'sugarG', 'milkMl']
const MOVE_REASONS = ['achat', 'lot', 'inventaire', 'perte']

function checkIngredient(x: unknown, i: number): string | null {
  const where = `Ingrédient n° ${i + 1}`
  if (!isObj(x) || !isStr(x.id)) return `${where} : identifiant manquant.`
  if (!isStr(x.name) || !isNum(x.createdAt)) return `${where} : nom ou date invalide.`
  if (!UNITS.includes(x.unit as string)) return `${where} : unité inconnue « ${String(x.unit)} ».`
  if (!(x.use === undefined || USES.includes(x.use as string)) || !optNum(x.minQty) || !optNum(x.packSize) || !(x.archived === undefined || typeof x.archived === 'boolean')) return `${where} : champ facultatif invalide.`
  return null
}

function checkStockMove(m: unknown, i: number, ids: Set<string>): string | null {
  const where = `Mouvement de stock n° ${i + 1}`
  if (!isObj(m) || !isStr(m.id)) return `${where} : identifiant manquant.`
  if (!isStr(m.ingredientId) || !ids.has(m.ingredientId)) return `${where} : ingrédient associé introuvable dans le fichier.`
  if (!isNum(m.at) || !isNum(m.delta) || !MOVE_REASONS.includes(m.reason as string)) return `${where} : date, quantité ou motif invalide.`
  if (!optStr(m.lotId) || !optStr(m.note)) return `${where} : champ facultatif invalide.`
  return null
}

function checkShopping(x: unknown, i: number): string | null {
  const where = `Ligne de courses n° ${i + 1}`
  if (!isObj(x) || !isStr(x.id) || !isStr(x.text) || !isNum(x.createdAt) || !(x.done === undefined || typeof x.done === 'boolean')) return `${where} : format invalide.`
  return null
}

function dupes(ids: string[]): string | undefined {
  const seen = new Set<string>()
  for (const id of ids) { if (seen.has(id)) return id; seen.add(id) }
}

/** Lit et valide un fichier d'export. Lève `ImportError` avec un message clair. */
export function parseBackup(text: string): BackupData {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new ImportError('Ce fichier n’est pas un JSON lisible (fichier abîmé ou mauvais fichier).') }
  if (!isObj(raw) || raw.format !== FORMAT) throw new ImportError('Ce fichier n’est pas une sauvegarde Fermentation Lab.')
  if (!isNum(raw.version)) throw new ImportError('Version de sauvegarde absente.')
  if (raw.version > FORMAT_VERSION) throw new ImportError(`Sauvegarde créée par une version plus récente de l’application (format ${raw.version}). Mets l’application à jour.`)
  if (raw.version < 1 || !Number.isInteger(raw.version)) throw new ImportError(`Version de sauvegarde inconnue (${raw.version}).`)
  if (!Array.isArray(raw.lots) || !Array.isArray(raw.events)) throw new ImportError('Sauvegarde incomplète : listes des lots ou des événements manquantes.')
  for (let i = 0; i < raw.lots.length; i++) { const err = checkLot(raw.lots[i], i); if (err) throw new ImportError(err) }
  const lots = raw.lots as Lot[]
  const dl = dupes(lots.map(l => l.id)); if (dl) throw new ImportError(`Lot en double dans le fichier (${dl}).`)
  const ids = new Set(lots.map(l => l.id))
  for (let i = 0; i < raw.events.length; i++) { const err = checkEvent(raw.events[i], i, ids); if (err) throw new ImportError(err) }
  const events = raw.events as LotEvent[]
  const de = dupes(events.map(e => e.id)); if (de) throw new ImportError(`Événement en double dans le fichier (${de}).`)
  const rawCultures = raw.cultures ?? []
  const rawCultureEvents = raw.cultureEvents ?? []
  if (!Array.isArray(rawCultures) || !Array.isArray(rawCultureEvents)) throw new ImportError('Sauvegarde abîmée : liste des cultures illisible.')
  for (let i = 0; i < rawCultures.length; i++) { const err = checkStock(rawCultures[i], i); if (err) throw new ImportError(err) }
  const cultures = rawCultures as CultureStock[]
  const dc = dupes(cultures.map(c => c.id)); if (dc) throw new ImportError(`Culture en double dans le fichier (${dc}).`)
  const cids = new Set(cultures.map(c => c.id))
  for (let i = 0; i < rawCultureEvents.length; i++) { const err = checkStockEvent(rawCultureEvents[i], i, cids); if (err) throw new ImportError(err) }
  const cultureEvents = rawCultureEvents as CultureEvent[]
  const dce = dupes(cultureEvents.map(e => e.id)); if (dce) throw new ImportError(`Événement de culture en double dans le fichier (${dce}).`)
  const rawRecipes = raw.recipes ?? []
  const rawVersions = raw.recipeVersions ?? []
  if (!Array.isArray(rawRecipes) || !Array.isArray(rawVersions)) throw new ImportError('Sauvegarde abîmée : liste des recettes illisible.')
  for (let i = 0; i < rawRecipes.length; i++) { const err = checkRecipe(rawRecipes[i], i); if (err) throw new ImportError(err) }
  const recipes = rawRecipes as Recipe[]
  const dr = dupes(recipes.map(r => r.id)); if (dr) throw new ImportError(`Recette en double dans le fichier (${dr}).`)
  const rids = new Set(recipes.map(r => r.id))
  for (let i = 0; i < rawVersions.length; i++) { const err = checkRecipeVersion(rawVersions[i], i, rids); if (err) throw new ImportError(err) }
  const recipeVersions = rawVersions as RecipeVersion[]
  const dv = dupes(recipeVersions.map(v => v.id)); if (dv) throw new ImportError(`Version de recette en double dans le fichier (${dv}).`)
  const dn = dupes(recipeVersions.map(v => `${v.recipeId}#${v.n}`)); if (dn) throw new ImportError(`Deux versions portent le même numéro pour une recette (${dn.replace('#', ', version ')}).`)
  const rawIng = raw.ingredients ?? [], rawMoves = raw.stockMoves ?? [], rawShop = raw.shopping ?? []
  if (!Array.isArray(rawIng) || !Array.isArray(rawMoves) || !Array.isArray(rawShop)) throw new ImportError('Sauvegarde abîmée : stock ou liste de courses illisible.')
  for (let i = 0; i < rawIng.length; i++) { const err = checkIngredient(rawIng[i], i); if (err) throw new ImportError(err) }
  const ingredients = rawIng as Ingredient[]
  const di = dupes(ingredients.map(x => x.id)); if (di) throw new ImportError(`Ingrédient en double dans le fichier (${di}).`)
  const iids = new Set(ingredients.map(x => x.id))
  for (let i = 0; i < rawMoves.length; i++) { const err = checkStockMove(rawMoves[i], i, iids); if (err) throw new ImportError(err) }
  const stockMoves = rawMoves as StockMove[]
  const dm = dupes(stockMoves.map(x => x.id)); if (dm) throw new ImportError(`Mouvement de stock en double dans le fichier (${dm}).`)
  for (let i = 0; i < rawShop.length; i++) { const err = checkShopping(rawShop[i], i); if (err) throw new ImportError(err) }
  const shopping = rawShop as ShoppingItem[]
  const ds = dupes(shopping.map(x => x.id)); if (ds) throw new ImportError(`Ligne de courses en double dans le fichier (${ds}).`)
  const rawFav = raw.favorites ?? []
  if (!Array.isArray(rawFav)) throw new ImportError('Sauvegarde abîmée : liste des favoris illisible.')
  for (let i = 0; i < rawFav.length; i++) { const err = checkFavorite(rawFav[i], i); if (err) throw new ImportError(err) }
  const favorites = rawFav as Favorite[]
  const dfav = dupes(favorites.map(x => x.id)); if (dfav) throw new ImportError(`Favori en double dans le fichier (${dfav}).`)
  return { lots, events, cultures, cultureEvents, recipes, recipeVersions, ingredients, stockMoves, shopping, favorites, settings: normalizeSettings(raw.settings) }
}

export interface ImportPlan {
  lots: Lot[]
  events: LotEvent[]
  cultures: CultureStock[]
  cultureEvents: CultureEvent[]
  recipes: Recipe[]
  recipeVersions: RecipeVersion[]
  ingredients: Ingredient[]
  stockMoves: StockMove[]
  shopping: ShoppingItem[]
  favorites: Favorite[]
  skippedLots: number
  skippedEvents: number
}

/** Fusion sûre : on n'ajoute que ce qui manque, rien d'existant n'est écrasé ni supprimé. */
export function planImport(incoming: BackupData, existing: { lotIds: Iterable<string>; eventIds: Iterable<string>; cultureIds?: Iterable<string>; cultureEventIds?: Iterable<string>; recipeIds?: Iterable<string>; recipeVersionIds?: Iterable<string>; ingredientIds?: Iterable<string>; stockMoveIds?: Iterable<string>; shoppingIds?: Iterable<string>; favoriteIds?: Iterable<string> }): ImportPlan {
  const has = (ids: Iterable<string> | undefined) => { const s = new Set(ids ?? []); return (x: { id: string }) => !s.has(x.id) }
  const lots = incoming.lots.filter(has(existing.lotIds))
  const events = incoming.events.filter(has(existing.eventIds))
  const cultures = incoming.cultures.filter(has(existing.cultureIds))
  const cultureEvents = incoming.cultureEvents.filter(has(existing.cultureEventIds))
  const recipes = (incoming.recipes ?? []).filter(has(existing.recipeIds))
  const recipeVersions = (incoming.recipeVersions ?? []).filter(has(existing.recipeVersionIds))
  const ingredients = (incoming.ingredients ?? []).filter(has(existing.ingredientIds))
  const stockMoves = (incoming.stockMoves ?? []).filter(has(existing.stockMoveIds))
  const shopping = (incoming.shopping ?? []).filter(has(existing.shoppingIds))
  const favorites = (incoming.favorites ?? []).filter(has(existing.favoriteIds))
  return { lots, events, cultures, cultureEvents, recipes, recipeVersions, ingredients, stockMoves, shopping, favorites, skippedLots: incoming.lots.length - lots.length, skippedEvents: incoming.events.length - events.length }
}

const LABEL: Record<Culture, string> = { kombucha: 'Kombucha', kefir: 'Kéfir de lait', waterKefir: 'Kéfir d’eau', yogurt: 'Yaourt' }
const pad = (n: number) => String(n).padStart(2, '0')
const localStamp = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}` }
const cell = (v: string | number | undefined) => {
  if (v === undefined) return ''
  const s = typeof v === 'number' ? String(v).replace('.', ',') : v
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV des mesures (séparateur « ; », virgule décimale : ouvrable tel quel dans un tableur français). */
export function measuresCsv(lots: Lot[], events: LotEvent[]): string {
  const byId = new Map(lots.map(l => [l.id, l]))
  const rows = events
    .filter(e => e.type === 'mesure' && byId.has(e.lotId))
    .sort((a, b) => a.lotId.localeCompare(b.lotId) || a.at - b.at)
    .map(e => {
      const l = byId.get(e.lotId)!
      const day = Math.round(((e.at - l.startedAt) / 86_400_000) * 100) / 100
      return [l.name, LABEL[l.culture], localStamp(e.at), day, e.ph, e.tempC, e.scobyG, e.pellicle, e.text].map(cell).join(';')
    })
  return ['lot;culture;date;jour;pH;température (°C);SCOBY (g);pellicule;note', ...rows].join('\r\n') + '\r\n'
}
