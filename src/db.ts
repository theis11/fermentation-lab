import type { Lot, LotEvent } from './types.ts'

const DB_NAME = 'fermentation-lab'
const DB_VERSION = 1

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('lots')) db.createObjectStore('lots', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('events')) {
        const s = db.createObjectStore('events', { keyPath: 'id' })
        s.createIndex('lotId', 'lotId')
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(store: 'lots' | 'events', mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode)
    const req = fn(tx.objectStore(store))
    tx.oncomplete = () => { db.close(); resolve(req.result) }
    tx.onerror = () => { db.close(); reject(tx.error) }
    tx.onabort = () => { db.close(); reject(tx.error) }
  })
}

export const listLots = () => run<Lot[]>('lots', 'readonly', s => s.getAll())
export const putLot = (lot: Lot) => run('lots', 'readwrite', s => s.put(lot))
export const listEvents = () => run<LotEvent[]>('events', 'readonly', s => s.getAll())
export const addEvent = (e: LotEvent) => run('events', 'readwrite', s => s.put(e))
