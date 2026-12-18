import test from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import { createDb } from '../src/db.ts'
import { DB_VERSION, migrateLotV1toV2 } from '../src/migrations.ts'
import { PROFILES } from '../src/profiles.ts'

const v1Lot = (id, extra = {}) => ({
  id, culture: 'kombucha', name: id, startedAt: 0, stage: 'f1', stageStartedAt: 0, tempC: 24, profile: PROFILES.kombucha, ...extra,
})

test('version courante de la base : 4', () => {
  assert.equal(DB_VERSION, 4)
})

test('migration v2 → v3 : hôtel de cultures ajouté, lots et réglages intacts', async () => {
  const factory = new IDBFactory()
  const v2 = createDb(factory, 'fl', 2)
  const lot = migrateLotV1toV2(v1Lot('a', { volumeL: 2 }))
  await v2.putLot(lot)
  await v2.addEvent({ id: 'e1', lotId: 'a', at: 10, type: 'mesure', ph: 3.4 })
  await v2.putSettings({ theme: 'dark', reminderAdvanceH: 3, q10: 2.5 })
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
  assert.deepEqual(await v2.getSettings(), { theme: 'system', reminderAdvanceH: 2, q10: 2.5 })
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
  await d.putSettings({ theme: 'light', reminderAdvanceH: 6, q10: 3 })
  assert.deepEqual(await d.getSettings(), { theme: 'light', reminderAdvanceH: 6, q10: 3 })
  await d.putSettings({ theme: 'rose', reminderAdvanceH: -3 })
  assert.deepEqual(await d.getSettings(), { theme: 'system', reminderAdvanceH: 0, q10: 2.5 })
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
