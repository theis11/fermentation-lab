import { continuousState, isContinuousKombucha } from './continuous.ts'
import type { Culture, Lot, LotEvent } from './types.ts'

/**
 * Échange avec Training Lab (hydratation, nutrition) : export JSON versionné, en lecture seule.
 * Fonctions pures. Documentation du format : docs/echange-training-lab.md ; schéma :
 * docs/echange-training-lab.schema.json.
 *
 * Principe : Fermentation Lab sait ce qui a été **produit** et **quand un volume est devenu disponible**
 * (prélèvement d'un fût, fin d'un lot). Il ne sait pas ce qui a été bu, ni la teneur en sucre restante :
 * le fichier ne contient donc aucune quantité consommée, aucune calorie et aucun glucide.
 */

export const EXCHANGE_FORMAT = 'fermentation-lab-training-lab'
export const EXCHANGE_VERSION = 1

export type ExchangeCulture = 'kombucha' | 'milkKefir' | 'waterKefir' | 'yogurt'
export type BatchState = 'running' | 'done' | 'failed'
export type VolumeType = 'draw' | 'batchEnd'

export interface ExchangeBatch {
  id: string
  name: string
  culture: ExchangeCulture
  /** Boisson (kombucha, kéfir de lait, kéfir d'eau) ; le yaourt n'en est pas une. */
  drink: boolean
  state: BatchState
  continuous: boolean
  startedAt: string
  startDate: string
  endedAt?: string
  endDate?: string
  /** Volume au démarrage (mL), s'il a été saisi. */
  startVolumeMl?: number
  /** Sucre ajouté au départ et aux réapprovisionnements (g). Pas le sucre restant après fermentation. */
  sugarAddedG?: number
  /** Kéfir de lait : lait utilisé (mL). */
  milkMl?: number
}

export interface ExchangeVolume {
  /** Stable d'un export à l'autre : identifiant de l'événement, ou `<lotId>:fin`. */
  id: string
  batchId: string
  type: VolumeType
  at: string
  date: string
  /** Volume rendu disponible (mL). Pas un volume bu. */
  volumeMl: number
}

export interface Exchange {
  format: typeof EXCHANGE_FORMAT
  version: typeof EXCHANGE_VERSION
  exportedAt: string
  timeZone: string
  app: { name: 'Fermentation Lab'; version: string }
  batches: ExchangeBatch[]
  volumes: ExchangeVolume[]
}

const CULTURE: Record<Culture, ExchangeCulture> = { kombucha: 'kombucha', kefir: 'milkKefir', waterKefir: 'waterKefir', yogurt: 'yogurt' }
const DRINK: Record<ExchangeCulture, boolean> = { kombucha: true, milkKefir: true, waterKefir: true, yogurt: false }

const dayFormats = new Map<string, Intl.DateTimeFormat>()

/** Jour local `AAAA-MM-JJ` dans le fuseau donné (même convention que `dayKey` de Training Lab). */
export function localDate(at: number, timeZone: string): string {
  let f = dayFormats.get(timeZone)
  if (!f) { f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }); dayFormats.set(timeZone, f) }
  const p = Object.fromEntries(f.formatToParts(new Date(at)).map(x => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day}`
}

const iso = (t: number) => new Date(t).toISOString()
const ml = (l: number) => Math.round(l * 1000)
const pos = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0

function stateOf(lot: Lot): BatchState {
  if (lot.failed) return 'failed'
  return lot.stage === 'done' || lot.endedAt != null ? 'done' : 'running'
}

/** Construit l'export. `timeZone` : fuseau IANA de l'appareil (`Intl.DateTimeFormat().resolvedOptions().timeZone`). */
export function buildExchange(lots: Lot[], events: LotEvent[], now: number, timeZone: string, appVersion: string): Exchange {
  const byLot = new Map<string, LotEvent[]>()
  for (const e of events) byLot.set(e.lotId, [...(byLot.get(e.lotId) ?? []), e])
  const batches: ExchangeBatch[] = []
  const volumes: ExchangeVolume[] = []
  for (const lot of [...lots].sort((a, b) => a.startedAt - b.startedAt || a.id.localeCompare(b.id))) {
    const evs = (byLot.get(lot.id) ?? []).slice().sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
    const culture = CULTURE[lot.culture]
    const state = stateOf(lot)
    const cont = isContinuousKombucha(lot)
    const endAt = state === 'running' ? undefined : (lot.endedAt ?? lot.stageStartedAt)
    const b: ExchangeBatch = {
      id: lot.id, name: lot.name, culture, drink: DRINK[culture], state, continuous: !!lot.continuous,
      startedAt: iso(lot.startedAt), startDate: localDate(lot.startedAt, timeZone),
    }
    if (endAt != null) { b.endedAt = iso(endAt); b.endDate = localDate(endAt, timeZone) }
    if (pos(lot.params.volumeL)) b.startVolumeMl = ml(lot.params.volumeL)
    const refillSugar = cont ? evs.filter(e => e.type === 'nourrissage' && pos(e.sugarG)).reduce((s, e) => s + (e.sugarG ?? 0), 0) : 0
    if (pos(lot.params.sugarG) || refillSugar > 0) b.sugarAddedG = Math.round(((lot.params.sugarG ?? 0) + refillSugar) * 10) / 10
    if (lot.culture === 'kefir' && pos(lot.params.milkMl)) b.milkMl = Math.round(lot.params.milkMl)
    batches.push(b)

    if (!b.drink || state === 'failed') continue
    if (cont) {
      for (const e of evs) if (e.type === 'recolte' && pos(e.volumeL)) {
        volumes.push({ id: e.id, batchId: lot.id, type: 'draw', at: iso(e.at), date: localDate(e.at, timeZone), volumeMl: ml(e.volumeL) })
      }
    }
    if (state === 'done' && endAt != null) {
      // Fin de lot : volume de départ ; pour un fût continu, ce qui restait dedans d'après le journal.
      const left = cont ? continuousState(lot, evs, endAt).volumeL : lot.params.volumeL
      if (pos(left)) volumes.push({ id: `${lot.id}:fin`, batchId: lot.id, type: 'batchEnd', at: iso(endAt), date: localDate(endAt, timeZone), volumeMl: ml(left) })
    }
  }
  volumes.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
  return { format: EXCHANGE_FORMAT, version: EXCHANGE_VERSION, exportedAt: iso(now), timeZone, app: { name: 'Fermentation Lab', version: appVersion }, batches, volumes }
}

export const exchangeFileName = (now: number) => `fermentation-lab-training-lab-${new Date(now).toISOString().slice(0, 10)}.json`

/** Erreur de lecture d'un fichier d'échange : message en français. */
export class ExchangeError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const isIso = (v: unknown): v is string => isStr(v) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(v) && !Number.isNaN(Date.parse(v))
const isDay = (v: unknown): v is string => isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v)
const isPos = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
const optPos = (v: unknown) => v === undefined || isPos(v)

/**
 * Lit et valide un fichier d'échange version 1 : la référence pour qui le consomme (Training Lab).
 * Champs inconnus ignorés (ajouts compatibles) ; une version supérieure est refusée.
 */
export function parseExchange(text: string): Exchange {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw new ExchangeError('Fichier illisible : ce n’est pas du JSON.') }
  if (!isObj(raw) || raw.format !== EXCHANGE_FORMAT) throw new ExchangeError('Ce fichier n’est pas un export Fermentation Lab pour Training Lab.')
  if (raw.version !== EXCHANGE_VERSION) throw new ExchangeError(`Version ${String(raw.version)} non prise en charge (attendu : ${EXCHANGE_VERSION}).`)
  if (!isIso(raw.exportedAt) || !isStr(raw.timeZone) || !isObj(raw.app) || !isStr(raw.app.version)) throw new ExchangeError('En-tête incomplet (exportedAt, timeZone, app).')
  if (!Array.isArray(raw.batches) || !Array.isArray(raw.volumes)) throw new ExchangeError('Listes batches et volumes attendues.')
  const ids = new Set<string>()
  const batches = raw.batches.map((b, i): ExchangeBatch => {
    const where = `Lot ${i + 1}`
    if (!isObj(b) || !isStr(b.id) || typeof b.name !== 'string') throw new ExchangeError(`${where} : identifiant ou nom manquant.`)
    if (ids.has(b.id)) throw new ExchangeError(`${where} : identifiant en double.`)
    if (!(['kombucha', 'milkKefir', 'waterKefir', 'yogurt'] as unknown[]).includes(b.culture)) throw new ExchangeError(`${where} : culture inconnue.`)
    if (!(['running', 'done', 'failed'] as unknown[]).includes(b.state)) throw new ExchangeError(`${where} : état inconnu.`)
    if (typeof b.drink !== 'boolean' || typeof b.continuous !== 'boolean') throw new ExchangeError(`${where} : drink et continuous doivent être vrai ou faux.`)
    if (!isIso(b.startedAt) || !isDay(b.startDate)) throw new ExchangeError(`${where} : date de démarrage invalide.`)
    if ((b.endedAt !== undefined && !isIso(b.endedAt)) || (b.endDate !== undefined && !isDay(b.endDate)) || ((b.endedAt === undefined) !== (b.endDate === undefined))) throw new ExchangeError(`${where} : date de fin invalide.`)
    if (!optPos(b.startVolumeMl) || !optPos(b.sugarAddedG) || !optPos(b.milkMl)) throw new ExchangeError(`${where} : quantité invalide (nombre positif attendu).`)
    ids.add(b.id)
    return b as unknown as ExchangeBatch
  })
  const vids = new Set<string>()
  const volumes = raw.volumes.map((v, i): ExchangeVolume => {
    const where = `Volume ${i + 1}`
    if (!isObj(v) || !isStr(v.id) || vids.has(v.id)) throw new ExchangeError(`${where} : identifiant manquant ou en double.`)
    if (!isStr(v.batchId) || !ids.has(v.batchId)) throw new ExchangeError(`${where} : lot inconnu.`)
    if (v.type !== 'draw' && v.type !== 'batchEnd') throw new ExchangeError(`${where} : type inconnu.`)
    if (!isIso(v.at) || !isDay(v.date)) throw new ExchangeError(`${where} : date invalide.`)
    if (!isPos(v.volumeMl)) throw new ExchangeError(`${where} : volume invalide (mL positifs attendus).`)
    vids.add(v.id)
    return v as unknown as ExchangeVolume
  })
  return { format: EXCHANGE_FORMAT, version: EXCHANGE_VERSION, exportedAt: raw.exportedAt, timeZone: raw.timeZone, app: { name: 'Fermentation Lab', version: raw.app.version }, batches, volumes }
}
