import type { Lot, LotParams } from './types.ts'

/**
 * Migrations de la base IndexedDB, une par version.
 * Chaque étape reçoit la base et la transaction de mise à niveau ; elle ne doit jamais perdre de données.
 * Les transformations d'enregistrements sont des fonctions pures, testées à part.
 */

/** Lot tel qu'enregistré en version 1 (branche phase-1 initiale). */
export interface LotV1 {
  id: string
  culture: Lot['culture']
  name: string
  startedAt: number
  stage: Lot['stage']
  stageStartedAt: number
  tempC: number
  volumeL?: number
  profile: Lot['profile']
  failed?: boolean
  endedAt?: number
}

/** v1 → v2 : le volume passe dans `params`, ajout de l'indicateur `archived`. */
export function migrateLotV1toV2(old: LotV1): Lot {
  const { volumeL, ...rest } = old
  const params: LotParams = {}
  if (volumeL != null) params.volumeL = volumeL
  return { ...rest, params, archived: old.stage === 'done' }
}

type Step = (db: IDBDatabase, tx: IDBTransaction) => void

export const MIGRATIONS: Step[] = [
  // version 1 : lots et journal d'événements
  db => {
    db.createObjectStore('lots', { keyPath: 'id' })
    db.createObjectStore('events', { keyPath: 'id' }).createIndex('lotId', 'lotId')
  },
  // version 2 : réglages, index de date du journal, nouveaux champs des lots
  (db, tx) => {
    db.createObjectStore('settings')
    tx.objectStore('events').createIndex('at', 'at')
    const lots = tx.objectStore('lots')
    lots.openCursor().onsuccess = ev => {
      const cur = (ev.target as IDBRequest<IDBCursorWithValue | null>).result
      if (!cur) return
      const v = cur.value as LotV1 | Lot
      if (!('params' in v)) cur.update(migrateLotV1toV2(v))
      cur.continue()
    }
  },
  // version 3 : hôtel de cultures et son historique
  db => {
    db.createObjectStore('cultures', { keyPath: 'id' })
    db.createObjectStore('cultureEvents', { keyPath: 'id' }).createIndex('cultureId', 'cultureId')
  },
  // version 4 : photos (Blob, jamais en base64) ; miniatures à part pour que les listes ne lisent qu'elles
  db => {
    db.createObjectStore('photos', { keyPath: 'id' })
    db.createObjectStore('thumbs', { keyPath: 'id' }).createIndex('lotAt', ['lotId', 'at'])
  },
  // version 5 : recettes et leurs versions (versions en ajout seul)
  db => {
    db.createObjectStore('recipes', { keyPath: 'id' })
    db.createObjectStore('recipeVersions', { keyPath: 'id' }).createIndex('recipeId', 'recipeId')
  },
  // version 6 : stock d'ingrédients (mouvements en ajout seul) et lignes libres de la liste de courses
  db => {
    db.createObjectStore('ingredients', { keyPath: 'id' })
    db.createObjectStore('stockMoves', { keyPath: 'id' }).createIndex('ingredientId', 'ingredientId')
    db.createObjectStore('shopping', { keyPath: 'id' })
  },
  // version 7 : favoris de l'onglet Science, et dernière liste d'actualités par thème (lisible hors ligne)
  db => {
    db.createObjectStore('favorites', { keyPath: 'id' })
    db.createObjectStore('newsCache', { keyPath: 'theme' })
  },
]

export const DB_VERSION = MIGRATIONS.length

/** Applique les étapes manquantes, de `oldVersion` (exclue) à `newVersion` (incluse). */
export function upgrade(db: IDBDatabase, tx: IDBTransaction, oldVersion: number, newVersion: number, steps: Step[] = MIGRATIONS): void {
  for (let v = oldVersion; v < newVersion; v++) steps[v](db, tx)
}
