import { buildBackup, parseBackup, type Backup, type BackupData } from './backup.ts'

/**
 * Sauvegarde automatique quotidienne en deux fichiers alternés (A et B), chacun avec un numéro de séquence.
 * On écrit toujours dans le fichier qui ne contient PAS la dernière bonne sauvegarde : si l'écriture
 * est interrompue (batterie, arrêt de l'application), l'autre fichier reste intact et restaurable.
 * Le stockage est injecté (fichiers Android, ou mémoire dans les tests).
 */

export const SLOTS = ['fermentation-lab-auto-a.json', 'fermentation-lab-auto-b.json'] as const
export type SlotName = (typeof SLOTS)[number]

export interface SlotStore {
  /** Contenu du fichier, ou null s'il n'existe pas. */
  read(name: SlotName): Promise<string | null>
  write(name: SlotName, text: string): Promise<void>
}

/** Une sauvegarde automatique est une sauvegarde ordinaire (importable telle quelle) avec un numéro de séquence. */
export interface AutoBackup extends Backup { seq: number }

export type SlotState =
  | { name: SlotName; status: 'absent' }
  | { name: SlotName; status: 'invalid'; error: string }
  | { name: SlotName; status: 'ok'; seq: number; savedAt: string; data: BackupData; lots: number; events: number }

/** Lit et valide un fichier de sauvegarde automatique. */
export function readSlot(name: SlotName, text: string | null): SlotState {
  if (text == null) return { name, status: 'absent' }
  try {
    const data = parseBackup(text)
    const raw = JSON.parse(text) as Partial<AutoBackup>
    if (typeof raw.seq !== 'number' || !Number.isInteger(raw.seq) || raw.seq < 1) return { name, status: 'invalid', error: 'numéro de séquence absent' }
    return { name, status: 'ok', seq: raw.seq, savedAt: String(raw.exportedAt ?? ''), data, lots: data.lots.length, events: data.events.length }
  } catch (e) {
    return { name, status: 'invalid', error: e instanceof Error ? e.message : String(e) }
  }
}

type Ok = Extract<SlotState, { status: 'ok' }>
const isOk = (s: SlotState): s is Ok => s.status === 'ok'

/** Dernière bonne sauvegarde (plus grand numéro de séquence), ou null. */
export function latest(states: SlotState[]): Ok | null {
  return states.filter(isOk).sort((a, b) => b.seq - a.seq)[0] ?? null
}

/** Fichier à écrire et numéro de séquence suivant : jamais le fichier qui porte la dernière bonne sauvegarde. */
export function nextWrite(states: SlotState[]): { name: SlotName; seq: number } {
  const best = latest(states)
  if (!best) return { name: SLOTS[0], seq: 1 }
  return { name: best.name === SLOTS[0] ? SLOTS[1] : SLOTS[0], seq: best.seq + 1 }
}

/** Sauvegarde due : aucune encore, ou la dernière date d'un autre jour (heure locale). */
export function isDue(lastSavedAt: string | null | undefined, now: number): boolean {
  if (!lastSavedAt) return true
  const t = Date.parse(lastSavedAt)
  if (Number.isNaN(t) || t > now) return true
  const a = new Date(t), b = new Date(now)
  return a.getFullYear() !== b.getFullYear() || a.getMonth() !== b.getMonth() || a.getDate() !== b.getDate()
}

export async function readSlots(store: SlotStore): Promise<SlotState[]> {
  const out: SlotState[] = []
  for (const name of SLOTS) {
    let text: string | null
    try { text = await store.read(name) } catch (e) { out.push({ name, status: 'invalid', error: e instanceof Error ? e.message : String(e) }); continue }
    out.push(readSlot(name, text))
  }
  return out
}

export interface AutoResult { name: SlotName; seq: number; savedAt: string }

/**
 * Écrit une sauvegarde dans le fichier libre, puis la relit pour vérifier qu'elle est complète.
 * Lève une erreur si l'écriture ou la vérification échoue (l'autre fichier n'a pas été touché).
 */
export async function writeAutoBackup(store: SlotStore, data: BackupData, now: number): Promise<AutoResult> {
  const { name, seq } = nextWrite(await readSlots(store))
  const backup: AutoBackup = { ...buildBackup(data, now), seq }
  await store.write(name, JSON.stringify(backup))
  const check = readSlot(name, await store.read(name))
  if (check.status !== 'ok' || check.seq !== seq) throw new Error('Sauvegarde automatique illisible après écriture.')
  return { name, seq, savedAt: backup.exportedAt }
}

/** Erreur levée quand la sauvegarde automatique est suspendue pour protéger une sauvegarde plus complète. */
export class ShrinkError extends Error {}

/**
 * Les lots et événements ne sont jamais supprimés dans l'application : si les données actuelles en
 * contiennent moins que la dernière sauvegarde (réinstallation, données effacées), on n'écrit rien,
 * sinon deux sauvegardes vides finiraient par remplacer les bonnes.
 */
export function shrinks(data: BackupData, best: { data: BackupData } | null): boolean {
  if (!best) return false
  return data.lots.length < best.data.lots.length || data.events.length < best.data.events.length || data.cultures.length < best.data.cultures.length || (data.recipeVersions?.length ?? 0) < (best.data.recipeVersions?.length ?? 0) || (data.stockMoves?.length ?? 0) < (best.data.stockMoves?.length ?? 0)
}

/** Sauvegarde si elle est due ; sinon ne fait rien (renvoie null). Suspendue si les données ont diminué. */
export async function autoBackupIfDue(store: SlotStore, load: () => Promise<BackupData>, now: number): Promise<AutoResult | null> {
  const best = latest(await readSlots(store))
  if (!isDue(best?.savedAt, now)) return null
  const data = await load()
  if (shrinks(data, best)) {
    throw new ShrinkError(`L’application contient moins de données que la sauvegarde n° ${best!.seq} (${best!.lots} lot${best!.lots > 1 ? 's' : ''}) : sauvegarde automatique suspendue pour la protéger. Restaure-la, ou utilise « Sauvegarder maintenant » si c’est voulu.`)
  }
  return writeAutoBackup(store, data, now)
}

/** Stockage en mémoire (tests, et repli si aucun stockage de fichiers n'est disponible). */
export function memoryStore(initial: Partial<Record<SlotName, string>> = {}): SlotStore & { files: Partial<Record<SlotName, string>> } {
  const files = { ...initial }
  return {
    files,
    read: async name => files[name] ?? null,
    write: async (name, text) => { files[name] = text },
  }
}
