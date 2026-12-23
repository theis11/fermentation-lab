import test from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import { buildBackup, FORMAT_VERSION, ImportError, measuresCsv, parseBackup, planImport } from '../src/backup.ts'
import { createDb } from '../src/db.ts'
import { moveToStage, newLot } from '../src/lots.ts'

const D = 86_400_000
const lots = [
  newLot({ id: 'k', culture: 'kombucha', name: 'Kombu; « été »', startedAt: 0, tempC: 24, params: { scobyG: 150, pellicleNote: 'épaisse', teaG: 8, sugarG: 80, volumeL: 2 } }),
  moveToStage(newLot({ id: 'f', culture: 'kefir', name: 'Kéfir', startedAt: D, tempC: 22, params: { grainsG: 20, milkMl: 500 } }), 'done', 2 * D, true),
  newLot({ id: 'y', culture: 'yogurt', name: 'Yaourt', startedAt: 2 * D, tempC: 42, params: {} }),
]
const events = [
  { id: 'e1', lotId: 'k', at: 0, type: 'demarrage', text: 'Démarrage du lot' },
  { id: 'e2', lotId: 'k', at: 3 * D, type: 'mesure', ph: 3.4, tempC: 24.5, scobyG: 160, pellicle: 'nouvelle; fine', text: 'goût "doux"' },
  { id: 'e3', lotId: 'f', at: D + 3600_000, type: 'mesure', ph: 4.4 },
  { id: 'e4', lotId: 'f', at: 2 * D, type: 'echec', text: 'Lot raté' },
]
const settings = { theme: 'light', reminderAdvanceH: 6, q10: 3, sound: { enabled: true, volume: 0.6, ambience: false } }
const cultures = [{ id: 'c1', type: 'scoby', name: 'Mère', createdAt: 0, feedEveryDays: 30, origin: 'don' }]
const cultureEvents = [{ id: 'ce1', cultureId: 'c1', at: 0, type: 'creation', weightG: 200 }, { id: 'ce2', cultureId: 'c1', at: 5 * D, type: 'nourrissage' }]
const json = () => JSON.stringify(buildBackup({ lots, events, cultures, cultureEvents, settings }, Date.UTC(2026, 11, 18)))

test('export → import dans une installation vide : mêmes lots, événements et réglages', async () => {
  const text = json()
  assert.equal(JSON.parse(text).format, 'fermentation-lab')
  assert.equal(JSON.parse(text).version, FORMAT_VERSION)
  const data = parseBackup(text)
  const db = createDb(new IDBFactory(), 'vide')
  const before = await db.listLots()
  assert.equal(before.length, 0)
  const plan = planImport(data, { lotIds: [], eventIds: [] })
  await db.importData(plan.lots, plan.events, plan.cultures, plan.cultureEvents)
  await db.putSettings(data.settings)
  const byId = (a, b) => a.id.localeCompare(b.id)
  assert.deepEqual((await db.listLots()).sort(byId), [...lots].sort(byId))
  assert.deepEqual((await db.listEvents()).sort(byId), [...events].sort(byId))
  assert.deepEqual(await db.getSettings(), settings)
  assert.deepEqual(await db.listCultures(), cultures)
  assert.deepEqual((await db.listCultureEvents()).sort(byId), cultureEvents)
  // Et un second export de la nouvelle installation est identique au premier (hors date d'export).
  const again = buildBackup({ lots: await db.listLots(), events: await db.listEvents(), cultures: await db.listCultures(), cultureEvents: await db.listCultureEvents(), settings: await db.getSettings() }, 0)
  assert.deepEqual(parseBackup(JSON.stringify(again)).lots.sort(byId), [...lots].sort(byId))
  await db.close()
})

test('import dans une base non vide : ajout seul, rien d’écrasé', async () => {
  const db = createDb(new IDBFactory(), 'pleine')
  const mine = { ...lots[0], name: 'Mon nom local' }
  await db.putLot(mine)
  await db.addEvent(events[0])
  const plan = planImport(parseBackup(json()), { lotIds: [mine.id], eventIds: [events[0].id] })
  assert.equal(plan.skippedLots, 1)
  assert.equal(plan.skippedEvents, 1)
  await db.importData(plan.lots, plan.events)
  const all = await db.listLots()
  assert.equal(all.length, 3)
  assert.equal(all.find(l => l.id === 'k').name, 'Mon nom local')
  assert.equal((await db.listEvents()).length, 4)
  await db.close()
})

test('import transactionnel : un conflit annule tout', async () => {
  const db = createDb(new IDBFactory(), 'conflit')
  await db.putLot(lots[2])
  // Plan erroné qui contient un lot déjà présent : l'ajout échoue, rien n'est écrit.
  await assert.rejects(db.importData([lots[0], lots[2]], [events[0]]))
  assert.equal((await db.listLots()).length, 1)
  assert.equal((await db.listEvents()).length, 0)
  await db.close()
})

test('validation : messages clairs', () => {
  const bad = (o, re) => assert.throws(() => parseBackup(typeof o === 'string' ? o : JSON.stringify(o)), e => e instanceof ImportError && re.test(e.message))
  const ok = JSON.parse(json())
  bad('{pas du json', /pas un JSON lisible/)
  bad({ hello: 1 }, /pas une sauvegarde Fermentation Lab/)
  bad({ ...ok, format: 'training-lab' }, /pas une sauvegarde Fermentation Lab/)
  bad({ ...ok, version: 2 }, /version plus récente/)
  bad({ ...ok, version: undefined }, /Version de sauvegarde absente/)
  bad({ ...ok, lots: undefined }, /incomplète/)
  bad({ ...ok, lots: [{ ...ok.lots[0], culture: 'cidre' }] }, /Lot n° 1 \(« Kombu; « été » »\) : culture inconnue « cidre »/)
  bad({ ...ok, lots: [{ ...ok.lots[0], startedAt: 'hier' }] }, /date de démarrage invalide/)
  bad({ ...ok, lots: [{ ...ok.lots[0], params: { scobyG: '150' } }] }, /paramètre « scobyG » invalide/)
  bad({ ...ok, lots: [ok.lots[0], ok.lots[0]], events: [] }, /Lot en double/)
  bad({ ...ok, events: [{ ...ok.events[0], lotId: 'inconnu' }] }, /Événement n° 1 : lot associé introuvable/)
  bad({ ...ok, events: [{ ...ok.events[1], ph: 'acide' }] }, /valeur de mesure invalide/)
  bad({ ...ok, cultures: [{ ...ok.cultures[0], type: 'levain' }] }, /Culture n° 1 : type inconnu « levain »/)
  bad({ ...ok, cultureEvents: [{ ...ok.cultureEvents[0], cultureId: 'x' }] }, /culture associée introuvable/)
})

test('validation : réglages absents ou abîmés → valeurs par défaut', () => {
  const ok = JSON.parse(json())
  assert.deepEqual(parseBackup(JSON.stringify({ ...ok, settings: undefined })).settings, { theme: 'system', reminderAdvanceH: 2, q10: 2.5, sound: { enabled: true, volume: 0.6, ambience: false } })
})

test('CSV des mesures : en-tête, virgule décimale, échappement, mesures seulement', () => {
  const csv = measuresCsv(lots, events)
  const lines = csv.trimEnd().split('\r\n')
  assert.equal(lines[0], 'lot;culture;date;jour;pH;température (°C);SCOBY (g);pellicule;note')
  assert.equal(lines.length, 3)
  const k = lines.find(l => l.startsWith('"Kombu'))
  assert.match(k, /^"Kombu; « été »";Kombucha;\d{4}-\d{2}-\d{2} \d{2}:\d{2};3;3,4;24,5;160;"nouvelle; fine";"goût ""doux"""$/)
  assert.match(lines.find(l => l.startsWith('Kéfir')), /;0,04;4,4;;;;$/)
})

test('sauvegarde antérieure à l’hôtel (sans cultures) : acceptée', () => {
  const ok = JSON.parse(json())
  delete ok.cultures
  delete ok.cultureEvents
  const data = parseBackup(JSON.stringify(ok))
  assert.deepEqual([data.cultures, data.cultureEvents], [[], []])
})

const recipes = [{ id: 'r1', culture: 'kombucha', name: 'Classique', createdAt: 0 }]
const recipeVersions = [
  { id: 'rv1', recipeId: 'r1', n: 1, createdAt: 0, tempC: 24, params: { volumeL: 2, sugarG: 140 }, minHours: 168, maxHours: 240 },
  { id: 'rv2', recipeId: 'r1', n: 2, createdAt: D, tempC: 25, params: { volumeL: 2, sugarG: 160 }, minHours: 168, maxHours: 240, change: 'Plus sucré', fromLotId: 'k' },
]
const withRecipes = () => {
  const l = lots.map(x => (x.id === 'k' ? { ...x, recipeId: 'r1', recipeVersionId: 'rv1' } : x))
  return JSON.stringify(buildBackup({ lots: l, events, cultures, cultureEvents, recipes, recipeVersions, settings }, 0))
}

test('recettes : export → import dans une installation vide, versions et lien du lot conservés', async () => {
  const data = parseBackup(withRecipes())
  assert.deepEqual(data.recipes, recipes)
  assert.deepEqual(data.recipeVersions, recipeVersions)
  const db = createDb(new IDBFactory(), 'vide-r')
  const plan = planImport(data, { lotIds: [], eventIds: [] })
  await db.importData(plan.lots, plan.events, plan.cultures, plan.cultureEvents, plan.recipes, plan.recipeVersions)
  assert.deepEqual(await db.listRecipes(), recipes)
  assert.deepEqual((await db.listRecipeVersions()).sort((a, b) => a.n - b.n), recipeVersions)
  assert.equal((await db.listLots()).find(l => l.id === 'k').recipeVersionId, 'rv1')
  // Réimport : rien n'est ajouté ni écrasé.
  const again = planImport(data, { lotIds: lots.map(l => l.id), eventIds: events.map(e => e.id), recipeIds: ['r1'], recipeVersionIds: ['rv1', 'rv2'] })
  assert.deepEqual([again.recipes, again.recipeVersions], [[], []])
  await db.close()
})

test('sauvegarde antérieure aux recettes : acceptée, listes vides', () => {
  const data = parseBackup(json())
  assert.deepEqual([data.recipes, data.recipeVersions], [[], []])
})

test('recettes : validation avec messages clairs', () => {
  const bad = mut => { const o = JSON.parse(withRecipes()); mut(o); return () => parseBackup(JSON.stringify(o)) }
  assert.throws(bad(o => { o.recipes[0].culture = 'kvas' }), /Recette n° 1 : culture inconnue « kvas »/)
  assert.throws(bad(o => { o.recipeVersions[1].recipeId = 'zz' }), /Version de recette n° 2 : recette associée introuvable/)
  assert.throws(bad(o => { o.recipeVersions[0].maxHours = 1 }), /température ou durées invalides/)
  assert.throws(bad(o => { o.recipeVersions[0].params.sugarG = 'beaucoup' }), /quantités invalides/)
  assert.throws(bad(o => { o.recipeVersions[1].n = 1 }), /même numéro pour une recette \(r1, version 1\)/)
  assert.throws(bad(o => { o.lots[0].recipeVersionId = 3 }), /champ facultatif invalide/)
})

const ingredients = [{ id: 'i1', name: 'Thé noir', unit: 'g', use: 'teaG', minQty: 50, packSize: 100, createdAt: 0 }, { id: 'i2', name: 'Bouchons', unit: 'pièce', createdAt: 0, archived: true }]
const stockMoves = [{ id: 'm1', ingredientId: 'i1', at: 0, delta: 200, reason: 'inventaire', note: 'Quantité de départ' }, { id: 'm2', ingredientId: 'i1', at: 1, delta: -8, reason: 'lot', lotId: 'k' }]
const shopping = [{ id: 's1', text: 'Bouteilles', createdAt: 3, done: true }]
const withStock = () => JSON.stringify(buildBackup({ lots, events, cultures, cultureEvents, settings, ingredients, stockMoves, shopping }, Date.UTC(2026, 11, 18)))

test('stock : export → import dans une installation vide, puis réimport sans doublon', async () => {
  const data = parseBackup(withStock())
  assert.deepEqual([data.ingredients, data.stockMoves, data.shopping], [ingredients, stockMoves, shopping])
  const db = createDb(new IDBFactory(), 'vide-s')
  const plan = planImport(data, { lotIds: [], eventIds: [] })
  await db.importData(plan.lots, plan.events, plan.cultures, plan.cultureEvents, plan.recipes, plan.recipeVersions, { ingredients: plan.ingredients, stockMoves: plan.stockMoves, shopping: plan.shopping })
  assert.deepEqual((await db.listIngredients()).sort((a, b) => a.id.localeCompare(b.id)), ingredients)
  assert.deepEqual((await db.listStockMoves()).sort((a, b) => a.at - b.at), stockMoves)
  assert.deepEqual(await db.listShopping(), shopping)
  const again = planImport(data, { lotIds: lots.map(l => l.id), eventIds: events.map(e => e.id), ingredientIds: ['i1', 'i2'], stockMoveIds: ['m1', 'm2'], shoppingIds: ['s1'] })
  assert.deepEqual([again.ingredients, again.stockMoves, again.shopping], [[], [], []])
  await db.close()
})

test('sauvegarde antérieure au stock : acceptée, listes vides', () => {
  const data = parseBackup(json())
  assert.deepEqual([data.ingredients, data.stockMoves, data.shopping], [[], [], []])
})

test('stock : validation avec messages clairs', () => {
  const bad = mut => { const o = JSON.parse(withStock()); mut(o); return () => parseBackup(JSON.stringify(o)) }
  assert.throws(bad(o => { o.ingredients[0].unit = 'kg' }), /Ingrédient n° 1 : unité inconnue « kg »/)
  assert.throws(bad(o => { o.ingredients[1].use = 'farine' }), /Ingrédient n° 2 : champ facultatif invalide/)
  assert.throws(bad(o => { o.stockMoves[1].ingredientId = 'zz' }), /Mouvement de stock n° 2 : ingrédient associé introuvable/)
  assert.throws(bad(o => { o.stockMoves[0].reason = 'vol' }), /Mouvement de stock n° 1 : date, quantité ou motif invalide/)
  assert.throws(bad(o => { o.stockMoves[1].id = 'm1' }), /Mouvement de stock en double dans le fichier \(m1\)/)
  assert.throws(bad(o => { o.shopping[0].text = 3 }), /Ligne de courses n° 1 : format invalide/)
  assert.throws(bad(o => { o.ingredients = {} }), /stock ou liste de courses illisible/)
})
