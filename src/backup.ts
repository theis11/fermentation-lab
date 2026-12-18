import type { Culture, EventType, Lot, LotEvent, Settings } from './types.ts'
import { normalizeSettings } from './settings.ts'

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
  settings: Settings
}

export interface BackupData {
  lots: Lot[]
  events: LotEvent[]
  settings: Settings
}

export function buildBackup(data: BackupData, now: number): Backup {
  return { format: FORMAT, version: FORMAT_VERSION, exportedAt: new Date(now).toISOString(), lots: data.lots, events: data.events, settings: data.settings }
}

export const backupFileName = (now: number, ext: 'json' | 'csv') => `fermentation-lab-${new Date(now).toISOString().slice(0, 10)}.${ext}`

/** Erreur d'import : message en français, prêt à afficher. */
export class ImportError extends Error {}

const CULTURES: Culture[] = ['kombucha', 'kefir', 'yogurt']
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
  if (!optNum(l.endedAt) || !optNum(l.f1EndedAt) || !optStr(l.failReason) || !optStr(l.failNote) || !optStr(l.cultureId) || !(l.continuous === undefined || typeof l.continuous === 'boolean')) return `${where}${name} : champ facultatif invalide.`
  return null
}

function checkEvent(e: unknown, i: number, lotIds: Set<string>): string | null {
  const where = `Événement n° ${i + 1}`
  if (!isObj(e)) return `${where} : format illisible.`
  if (!isStr(e.id)) return `${where} : identifiant manquant.`
  if (!isStr(e.lotId) || !lotIds.has(e.lotId)) return `${where} : lot associé introuvable dans le fichier.`
  if (!isNum(e.at)) return `${where} : date invalide.`
  if (!EVENT_TYPES.includes(e.type as EventType)) return `${where} : type inconnu « ${String(e.type)} ».`
  if (!optNum(e.ph) || !optNum(e.tempC) || !optNum(e.scobyG) || !optStr(e.pellicle) || !optStr(e.text)) return `${where} : valeur de mesure invalide.`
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
  return { lots, events, settings: normalizeSettings(raw.settings) }
}

export interface ImportPlan {
  lots: Lot[]
  events: LotEvent[]
  skippedLots: number
  skippedEvents: number
}

/** Fusion sûre : on n'ajoute que ce qui manque, rien d'existant n'est écrasé ni supprimé. */
export function planImport(incoming: BackupData, existing: { lotIds: Iterable<string>; eventIds: Iterable<string> }): ImportPlan {
  const lotIds = new Set(existing.lotIds)
  const eventIds = new Set(existing.eventIds)
  const lots = incoming.lots.filter(l => !lotIds.has(l.id))
  const events = incoming.events.filter(e => !eventIds.has(e.id))
  return { lots, events, skippedLots: incoming.lots.length - lots.length, skippedEvents: incoming.events.length - events.length }
}

const LABEL: Record<Culture, string> = { kombucha: 'Kombucha', kefir: 'Kéfir de lait', yogurt: 'Yaourt' }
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
