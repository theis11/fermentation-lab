import { DB_VERSION, upgrade } from './migrations.ts'
import { normalizeSettings } from './settings.ts'
import type { Favorite } from './favorites.ts'
import type { NewsCache, NewsTheme } from './news.ts'
import type { CultureEvent, CultureStock, Ingredient, Lot, LotEvent, Photo, Recipe, RecipeVersion, Settings, ShoppingItem, StockMove } from './types.ts'

export const DB_NAME = 'fermentation-lab'
type StoreName = 'lots' | 'events' | 'settings' | 'cultures' | 'cultureEvents' | 'photos' | 'thumbs' | 'recipes' | 'recipeVersions' | 'ingredients' | 'stockMoves' | 'shopping' | 'favorites' | 'newsCache'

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
  async function importData(lots: Lot[], events: LotEvent[], cultures: CultureStock[] = [], cultureEvents: CultureEvent[] = [], recipes: Recipe[] = [], recipeVersions: RecipeVersion[] = [], stock: { ingredients?: Ingredient[]; stockMoves?: StockMove[]; shopping?: ShoppingItem[]; favorites?: Favorite[] } = {}): Promise<void> {
    const db = await open()
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['lots', 'events', 'cultures', 'cultureEvents', 'recipes', 'recipeVersions', 'ingredients', 'stockMoves', 'shopping', 'favorites'], 'readwrite')
      for (const x of stock.favorites ?? []) tx.objectStore('favorites').add(x)
      for (const x of stock.ingredients ?? []) tx.objectStore('ingredients').add(x)
      for (const x of stock.stockMoves ?? []) tx.objectStore('stockMoves').add(x)
      for (const x of stock.shopping ?? []) tx.objectStore('shopping').add(x)
      for (const r of recipes) tx.objectStore('recipes').add(r)
      for (const v of recipeVersions) tx.objectStore('recipeVersions').add(v)
      for (const l of lots) tx.objectStore('lots').add(l)
      for (const e of events) tx.objectStore('events').add(e)
      for (const c of cultures) tx.objectStore('cultures').add(c)
      for (const e of cultureEvents) tx.objectStore('cultureEvents').add(e)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error ?? new Error('Import annulé.'))
    })
  }

  function tx<T>(stores: StoreName[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => () => T): Promise<T> {
    return open().then(db => new Promise<T>((resolve, reject) => {
      const t = db.transaction(stores, mode)
      const result = fn(t)
      t.oncomplete = () => resolve(result())
      t.onerror = () => reject(t.error)
      t.onabort = () => reject(t.error ?? new Error('Transaction annulée.'))
    }))
  }

  /** Photo : image, miniature et événement du journal écrits ensemble (tout ou rien). */
  const addPhoto = (photo: Photo, thumb: Photo, event: LotEvent) => tx(['photos', 'thumbs', 'events'], 'readwrite', t => {
    t.objectStore('photos').add(photo)
    t.objectStore('thumbs').add(thumb)
    t.objectStore('events').add(event)
    return () => undefined
  })

  /** Miniatures d'un lot, de la plus ancienne à la plus récente (jamais les images complètes). */
  const listThumbs = (lotId: string) => run<Photo[]>('thumbs', 'readonly', s => s.index('lotAt').getAll(IDBKeyRange.bound([lotId, -Infinity], [lotId, Infinity])))

  /** Dernière miniature de chaque lot demandé : un curseur inversé par lot, une seule transaction. */
  const latestThumbs = (lotIds: string[]) => tx(['thumbs'], 'readonly', t => {
    const out = new Map<string, Photo>()
    const idx = t.objectStore('thumbs').index('lotAt')
    for (const id of lotIds) {
      idx.openCursor(IDBKeyRange.bound([id, -Infinity], [id, Infinity]), 'prev').onsuccess = ev => {
        const cur = (ev.target as IDBRequest<IDBCursorWithValue | null>).result
        if (cur) out.set(id, cur.value as Photo)
      }
    }
    return () => out
  })

  /** Suppression d'une photo : image et miniature ; l'événement du journal reste (ajout seul). */
  const deletePhoto = (id: string) => tx(['photos', 'thumbs'], 'readwrite', t => {
    t.objectStore('photos').delete(id)
    t.objectStore('thumbs').delete(id)
    return () => undefined
  })

  /** Nouvelle recette et sa version 1, ensemble (tout ou rien). */
  const addRecipe = (r: Recipe, v: RecipeVersion) => tx(['recipes', 'recipeVersions'], 'readwrite', t => {
    t.objectStore('recipes').add(r)
    t.objectStore('recipeVersions').add(v)
    return () => undefined
  })

  /** Mouvements de stock en ajout seul, tous ou aucun. */
  const addStockMoves = (moves: StockMove[]) => tx(['stockMoves'], 'readwrite', t => {
    for (const m of moves) t.objectStore('stockMoves').add(m)
    return () => undefined
  })
  /** Nouvel ingrédient et sa quantité de départ, ensemble. */
  const addIngredient = (i: Ingredient, initial: StockMove | null) => tx(['ingredients', 'stockMoves'], 'readwrite', t => {
    t.objectStore('ingredients').add(i)
    if (initial) t.objectStore('stockMoves').add(initial)
    return () => undefined
  })

  return {
    importData,
    addStockMoves,
    addIngredient,
    listIngredients: () => run<Ingredient[]>('ingredients', 'readonly', s => s.getAll()),
    /** Modifier ou retirer un ingrédient (la quantité, elle, ne change que par mouvements). */
    putIngredient: (i: Ingredient) => run('ingredients', 'readwrite', s => s.put(i)),
    listStockMoves: () => run<StockMove[]>('stockMoves', 'readonly', s => s.getAll()),
    listFavorites: () => run<Favorite[]>('favorites', 'readonly', s => s.getAll()),
    putFavorite: (f: Favorite) => run('favorites', 'readwrite', s => s.put(f)),
    deleteFavorite: (id: string) => run('favorites', 'readwrite', s => s.delete(id)),
    getNews: (theme: NewsTheme) => run<NewsCache | undefined>('newsCache', 'readonly', s => s.get(theme)),
    putNews: (c: NewsCache) => run('newsCache', 'readwrite', s => s.put(c)),
    listShopping: () => run<ShoppingItem[]>('shopping', 'readonly', s => s.getAll()),
    putShopping: (x: ShoppingItem) => run('shopping', 'readwrite', s => s.put(x)),
    /** Seules les lignes libres de la liste de courses se suppriment (notes jetables, pas des données de suivi). */
    deleteShopping: (ids: string[]) => tx(['shopping'], 'readwrite', t => { for (const id of ids) t.objectStore('shopping').delete(id); return () => undefined }),
    addRecipe,
    listRecipes: () => run<Recipe[]>('recipes', 'readonly', s => s.getAll()),
    /** Renommer ou retirer une recette (ses versions ne changent pas). */
    putRecipe: (r: Recipe) => run('recipes', 'readwrite', s => s.put(r)),
    listRecipeVersions: () => run<RecipeVersion[]>('recipeVersions', 'readonly', s => s.getAll()),
    /** Versions en ajout seul : `add` refuse d'écraser une version existante. */
    addRecipeVersion: (v: RecipeVersion) => run('recipeVersions', 'readwrite', s => s.add(v)),
    addPhoto,
    listThumbs,
    latestThumbs,
    deletePhoto,
    getPhoto: (id: string) => run<Photo | undefined>('photos', 'readonly', s => s.get(id)),
    countPhotos: () => run<number>('photos', 'readonly', s => s.count()),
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
