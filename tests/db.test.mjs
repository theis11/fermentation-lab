import test from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import { createDb } from '../src/db.ts'
import { DB_VERSION, migrateLotV1toV2 } from '../src/migrations.ts'
import { PROFILES } from '../src/profiles.ts'

const v1Lot = (id, extra = {}) => ({
  id, culture: 'kombucha', name: id, startedAt: 0, stage: 'f1', stageStartedAt: 0, tempC: 24, profile: PROFILES.kombucha, ...extra,
})

test('version courante de la base : 7', () => {
  assert.equal(DB_VERSION, 7)
})

test('migration v5 → v6 : stock et courses ajoutés, recettes et lots intacts ; mouvements en ajout seul', async () => {
  const factory = new IDBFactory()
  const v5 = createDb(factory, 'fl', 5)
  const lot = migrateLotV1toV2(v1Lot('a'))
  await v5.putLot(lot)
  const r = { id: 'r', culture: 'kombucha', name: 'Classique', createdAt: 1 }
  await v5.addRecipe(r, { id: 'v1', recipeId: 'r', n: 1, createdAt: 1, tempC: 24, params: { teaG: 10 }, minHours: 168, maxHours: 240 })
  await v5.close()
  const v6 = createDb(factory, 'fl', 6)
  assert.deepEqual(await v6.listLots(), [lot])
  assert.deepEqual(await v6.listRecipes(), [r])
  assert.deepEqual([await v6.listIngredients(), await v6.listStockMoves(), await v6.listShopping()], [[], [], []])
  const tea = { id: 'i', name: 'Thé', unit: 'g', use: 'teaG', createdAt: 2 }
  await v6.addIngredient(tea, { id: 'm0', ingredientId: 'i', at: 2, delta: 100, reason: 'inventaire' })
  await v6.addStockMoves([{ id: 'm1', ingredientId: 'i', at: 3, delta: -10, reason: 'lot', lotId: 'a' }])
  // Un mouvement existant ne peut pas être écrasé, et un lot de mouvements est tout ou rien.
  await assert.rejects(v6.addStockMoves([{ id: 'm2', ingredientId: 'i', at: 4, delta: 5, reason: 'achat' }, { id: 'm1', ingredientId: 'i', at: 4, delta: 99, reason: 'achat' }]))
  assert.deepEqual((await v6.listStockMoves()).map(m => [m.id, m.delta]).sort(), [['m0', 100], ['m1', -10]])
  // Ingrédient et quantité de départ vont ensemble.
  await assert.rejects(v6.addIngredient({ ...tea, id: 'i2' }, { id: 'm0', ingredientId: 'i2', at: 2, delta: 1, reason: 'inventaire' }))
  assert.equal((await v6.listIngredients()).length, 1)
  await v6.putIngredient({ ...tea, archived: true })
  assert.equal((await v6.listIngredients())[0].archived, true)
  await v6.putShopping({ id: 's1', text: 'Bouteilles', createdAt: 5 })
  await v6.putShopping({ id: 's2', text: 'Entonnoir', createdAt: 6, done: true })
  await v6.deleteShopping(['s2'])
  assert.deepEqual((await v6.listShopping()).map(x => x.id), ['s1'])
  await v6.close()
})

test('migration v4 → v5 : recettes ajoutées, lots, photos et cultures intacts', async () => {
  const factory = new IDBFactory()
  const v4 = createDb(factory, 'fl', 4)
  const lot = migrateLotV1toV2(v1Lot('a'))
  await v4.putLot(lot)
  await v4.putCulture({ id: 'c', type: 'scoby', name: 'Mère', createdAt: 0 })
  await v4.close()
  const v5 = createDb(factory, 'fl', 5)
  assert.deepEqual(await v5.listLots(), [lot])
  assert.equal((await v5.listCultures()).length, 1)
  assert.deepEqual(await v5.listRecipes(), [])
  const r = { id: 'r', culture: 'kombucha', name: 'Classique', createdAt: 1 }
  const v = { id: 'v1', recipeId: 'r', n: 1, createdAt: 1, tempC: 24, params: { volumeL: 2 }, minHours: 168, maxHours: 240 }
  await v5.addRecipe(r, v)
  await v5.addRecipeVersion({ ...v, id: 'v2', n: 2, params: { volumeL: 3 } })
  // Une version existante ne peut pas être écrasée.
  await assert.rejects(v5.addRecipeVersion({ ...v, params: { volumeL: 9 } }))
  assert.deepEqual((await v5.listRecipeVersions()).map(x => [x.id, x.params.volumeL]).sort(), [['v1', 2], ['v2', 3]])
  await v5.putRecipe({ ...r, archived: true })
  assert.equal((await v5.listRecipes())[0].archived, true)
  // Recette et version 1 vont ensemble : un identifiant en double annule les deux.
  await assert.rejects(v5.addRecipe({ ...r, id: 'r2' }, v))
  assert.equal((await v5.listRecipes()).length, 1)
  await v5.close()
})

test('migration v2 → v3 : hôtel de cultures ajouté, lots et réglages intacts', async () => {
  const factory = new IDBFactory()
  const v2 = createDb(factory, 'fl', 2)
  const lot = migrateLotV1toV2(v1Lot('a', { volumeL: 2 }))
  await v2.putLot(lot)
  await v2.addEvent({ id: 'e1', lotId: 'a', at: 10, type: 'mesure', ph: 3.4 })
  await v2.putSettings({ theme: 'dark', reminderAdvanceH: 3, q10: 2.5, sound: { enabled: true, volume: 0.6, ambience: false } })
  await v2.close()
  const v3 = createDb(factory, 'fl', 3)
  assert.deepEqual(await v3.listLots(), [lot])
  assert.equal((await v3.listEvents()).length, 1)
  assert.equal((await v3.getSettings()).reminderAdvanceH, 3)
  assert.deepEqual(await v3.listCultures(), [])
  await v3.putCulture({ id: 'c', type: 'scoby', name: 'Mère', createdAt: 0 })
  await v3.addCultureEvent({ id: 'ce', cultureId: 'c', at: 1, type: 'nourrissage' })
  assert.equal((await v3.listCultureEvents()).length, 1)
  await v3.close()
})

test('migration v1 → v3 en une fois', async () => {
  const factory = new IDBFactory()
  const v1 = createDb(factory, 'fl', 1)
  await v1.putLot(v1Lot('a', { volumeL: 1 }))
  await v1.close()
  const v3 = createDb(factory, 'fl')
  assert.deepEqual((await v3.listLots())[0].params, { volumeL: 1 })
  assert.deepEqual(await v3.listCultures(), [])
  await v3.close()
})

test('migration v1 → v2 : données conservées et complétées', async () => {
  const factory = new IDBFactory()
  // Base créée par l'ancienne version de l'application (schéma v1 uniquement).
  const v1 = createDb(factory, 'fl', 1)
  await v1.putLot(v1Lot('a', { volumeL: 2 }))
  await v1.putLot(v1Lot('b', { stage: 'done', failed: true, endedAt: 5 }))
  await v1.addEvent({ id: 'e1', lotId: 'a', at: 10, type: 'mesure', ph: 3.4 })
  await v1.close()

  const v2 = createDb(factory, 'fl', 2)
  const lots = (await v2.listLots()).sort((x, y) => x.id.localeCompare(y.id))
  assert.deepEqual(lots[0].params, { volumeL: 2 })
  assert.equal('volumeL' in lots[0], false)
  assert.equal(lots[0].archived, false)
  assert.equal(lots[1].archived, true)
  assert.equal(lots[1].failed, true)
  assert.deepEqual(lots[0].profile, PROFILES.kombucha)
  assert.deepEqual(await v2.listEvents(), [{ id: 'e1', lotId: 'a', at: 10, type: 'mesure', ph: 3.4 }])
  // Le magasin des réglages existe et renvoie les valeurs par défaut.
  assert.deepEqual(await v2.getSettings(), { theme: 'system', reminderAdvanceH: 2, q10: 2.5, sound: { enabled: true, volume: 0.6, ambience: false } })
  await v2.close()
})

test('migration rejouée sur une base déjà v2 : rien ne change', async () => {
  const factory = new IDBFactory()
  const a = createDb(factory, 'fl')
  const lot = migrateLotV1toV2(v1Lot('x', { volumeL: 1 }))
  lot.params.scobyG = 120
  await a.putLot(lot)
  await a.close()
  const b = createDb(factory, 'fl')
  assert.deepEqual(await b.listLots(), [lot])
  await b.close()
})

test('migrateLotV1toV2 : fonction pure, sans volume', () => {
  const old = v1Lot('z')
  const out = migrateLotV1toV2(old)
  assert.deepEqual(out.params, {})
  assert.equal(out.archived, false)
  assert.equal(old.params, undefined, 'l’objet d’origine n’est pas modifié')
})

test('journal en ajout seul : un identifiant existant est refusé', async () => {
  const d = createDb(new IDBFactory(), 'fl')
  await d.addEvent({ id: 'e', lotId: 'a', at: 1, type: 'note', text: 'un' })
  await assert.rejects(d.addEvent({ id: 'e', lotId: 'a', at: 2, type: 'note', text: 'deux' }))
  assert.equal((await d.listEvents())[0].text, 'un')
  await d.close()
})

test('réglages : enregistrés en base, bornés à la lecture', async () => {
  const d = createDb(new IDBFactory(), 'fl')
  await d.putSettings({ theme: 'light', reminderAdvanceH: 6, q10: 3, sound: { enabled: true, volume: 0.6, ambience: false } })
  assert.deepEqual(await d.getSettings(), { theme: 'light', reminderAdvanceH: 6, q10: 3, sound: { enabled: true, volume: 0.6, ambience: false } })
  await d.putSettings({ theme: 'rose', reminderAdvanceH: -3 })
  assert.deepEqual(await d.getSettings(), { theme: 'system', reminderAdvanceH: 0, q10: 2.5, sound: { enabled: true, volume: 0.6, ambience: false } })
  await d.close()
})

test('erreur de lecture : la promesse est rejetée avec un message (écran d’erreur)', async () => {
  await assert.rejects(createDb(undefined, 'fl').listLots(), /IndexedDB indisponible/)
  // Une base plus récente que l'application (retour à une ancienne version) est aussi une erreur, pas une perte.
  const factory = new IDBFactory()
  const recent = createDb(factory, 'fl', 2)
  await recent.listLots()
  await recent.close()
  await assert.rejects(createDb(factory, 'fl', 1).listLots())
})
