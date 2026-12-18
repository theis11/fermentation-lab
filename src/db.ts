import { DB_VERSION, upgrade } from './migrations.ts'
import { normalizeSettings } from './settings.ts'
import type { CultureEvent, CultureStock, Lot, LotEvent, Settings } from './types.ts'

export const DB_NAME = 'fermentation-lab'
type StoreName = 'lots' | 'events' | 'settings' | 'cultures' | 'cultureEvents'

/**
 * Accès à la base. La fabrique IndexedDB est injectable pour les tests (fake-indexeddb sous Node).
 * Une connexion est ouverte une fois puis réutilisée.
 */
export function createDb(factory: IDBFactory = globalThis.indexedDB, name = DB_NAME, version = DB_VERSION) {
  let conn: Promise<IDBDatabase> | null = null

  function open(): Promise<IDBDatabase> {
    if (!conn) {
      conn = new Promise<IDBDatabase>((resolve, reject) => {
        if (!factory) return reject(new Error('IndexedDB indisponible sur cet appareil.'))
        const req = factory.open(name, version)
        req.onupgradeneeded = ev => upgrade(req.result, req.transaction!, ev.oldVersion, version)
        req.onsuccess = () => {
          const db = req.result
          db.onversionchange = () => { db.close(); conn = null }
          resolve(db)
        }
        req.onerror = () => reject(req.error ?? new Error('Ouverture de la base impossible.'))
        req.onblocked = () => reject(new Error('Base bloquée par une autre ouverture de l’application.'))
      })
      conn.catch(() => { conn = null })
    }
    return conn
  }

  async function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await open()
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode)
      const req = fn(tx.objectStore(store))
      tx.oncomplete = () => resolve(req.result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error ?? new Error('Transaction annulée.'))
    })
  }

  /** Import : ajout seul (`add`), lots et événements dans une même transaction : tout ou rien. */
  async function importData(lots: Lot[], events: LotEvent[], cultures: CultureStock[] = [], cultureEvents: CultureEvent[] = []): Promise<void> {
    const db = await open()
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['lots', 'events', 'cultures', 'cultureEvents'], 'readwrite')
      for (const l of lots) tx.objectStore('lots').add(l)
      for (const e of events) tx.objectStore('events').add(e)
      for (const c of cultures) tx.objectStore('cultures').add(c)
      for (const e of cultureEvents) tx.objectStore('cultureEvents').add(e)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error ?? new Error('Import annulé.'))
    })
  }

  return {
    importData,
    listLots: () => run<Lot[]>('lots', 'readonly', s => s.getAll()),
    putLot: (lot: Lot) => run('lots', 'readwrite', s => s.put(lot)),
    listEvents: () => run<LotEvent[]>('events', 'readonly', s => s.getAll()),
    /** Journal en ajout seul : `add` refuse d'écraser un événement existant. */
    addEvent: (e: LotEvent) => run('events', 'readwrite', s => s.add(e)),
    listCultures: () => run<CultureStock[]>('cultures', 'readonly', s => s.getAll()),
    putCulture: (c: CultureStock) => run('cultures', 'readwrite', s => s.put(c)),
    listCultureEvents: () => run<CultureEvent[]>('cultureEvents', 'readonly', s => s.getAll()),
    addCultureEvent: (e: CultureEvent) => run('cultureEvents', 'readwrite', s => s.add(e)),
    getSettings: async (): Promise<Settings> => normalizeSettings(await run<unknown>('settings', 'readonly', s => s.get('app'))),
    putSettings: (v: Settings) => run('settings', 'readwrite', s => s.put(normalizeSettings(v), 'app')),
    close: async () => { if (conn) (await conn).close(); conn = null },
  }
}

export type Db = ReturnType<typeof createDb>

let shared: Db | null = null
/** Base de l'application (créée à la première utilisation). */
export const db = (): Db => (shared ??= createDb())
