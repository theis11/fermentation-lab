import test from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { createDb } from '../src/db.ts'
import { checkImageFile, fitWithin, FULL_MAX, THUMB_MAX } from '../src/photos.ts'

// Sous Node, IDBKeyRange n'existe pas : on fournit celui de la même implémentation que la fabrique.
globalThis.IDBKeyRange = IDBKeyRange

test('dimensions : réduction proportionnelle, jamais d’agrandissement', () => {
  assert.deepEqual(fitWithin(4000, 3000, FULL_MAX), { width: 1600, height: 1200 })
  assert.deepEqual(fitWithin(3000, 4000, THUMB_MAX), { width: 240, height: 320 })
  assert.deepEqual(fitWithin(800, 600, FULL_MAX), { width: 800, height: 600 })
  assert.deepEqual(fitWithin(10000, 10, THUMB_MAX), { width: 320, height: 1 })
  assert.throws(() => fitWithin(0, 10, 100), /invalides/)
})

test('fichier : image seulement, taille bornée', () => {
  assert.equal(checkImageFile({ type: 'image/jpeg', size: 3e6 }), null)
  assert.match(checkImageFile({ type: 'application/pdf', size: 10 }), /pas une image/)
  assert.match(checkImageFile({ type: 'image/png', size: 0 }), /vide/)
  assert.match(checkImageFile({ type: 'image/heic', size: 50e6 }), /trop lourde/)
})

const blob = (n, tag) => new Blob([new Uint8Array(n).fill(tag)], { type: 'image/jpeg' })
const photo = (id, lotId, at, n) => ({ id, lotId, at, width: 1600, height: 1200, blob: blob(n, 1) })
const thumb = (id, lotId, at) => ({ id, lotId, at, width: 320, height: 240, blob: blob(2000, 2) })
const evt = (id, lotId, at) => ({ id: 'e-' + id, lotId, at, type: 'photo', photoId: id, text: 'Photo ajoutée' })

test('stockage : Blob (pas de base64), image et miniature séparées', async () => {
  const d = createDb(new IDBFactory(), 'p')
  await d.addPhoto(photo('a', 'L', 1, 300_000), thumb('a', 'L', 1), evt('a', 'L', 1))
  const full = await d.getPhoto('a')
  assert.ok(full.blob instanceof Blob)
  assert.equal(full.blob.size, 300_000)
  const [t] = await d.listThumbs('L')
  assert.ok(t.blob instanceof Blob)
  assert.equal(t.blob.size, 2000, 'la liste ne lit que la miniature')
  assert.equal((await d.listEvents())[0].photoId, 'a')
  await d.close()
})

test('listes : dernière miniature de chaque lot seulement', async () => {
  const d = createDb(new IDBFactory(), 'p')
  for (const [id, lot, at] of [['a', 'L1', 1], ['b', 'L1', 5], ['c', 'L1', 3], ['d', 'L2', 2]]) await d.addPhoto(photo(id, lot, at, 10), thumb(id, lot, at), evt(id, lot, at))
  const covers = await d.latestThumbs(['L1', 'L2', 'L3'])
  assert.deepEqual([...covers.entries()].map(([k, v]) => [k, v.id]).sort(), [['L1', 'b'], ['L2', 'd']])
  assert.deepEqual((await d.listThumbs('L1')).map(t => t.id), ['a', 'c', 'b'])
  await d.close()
})

test('listes : 300 photos de 2 Mo, la couverture ne lit que des miniatures', async () => {
  const d = createDb(new IDBFactory(), 'p')
  const lots = Array.from({ length: 30 }, (_, i) => 'L' + i)
  let n = 0
  for (const l of lots) for (let k = 0; k < 10; k++) { const id = `${l}-${k}`; await d.addPhoto(photo(id, l, k, 2_000_000), thumb(id, l, k), evt(id, l, k)); n++ }
  assert.equal(await d.countPhotos(), 300)
  const t0 = performance.now()
  const covers = await d.latestThumbs(lots)
  const ms = performance.now() - t0
  assert.equal(covers.size, 30)
  const bytes = [...covers.values()].reduce((s, p) => s + p.blob.size, 0)
  assert.equal(bytes, 30 * 2000, '30 miniatures lues, aucune image complète')
  assert.ok(ms < 1000, `lecture des couvertures : ${ms.toFixed(0)} ms`)
  await d.close()
})

test('suppression : image et miniature, l’événement du journal reste ; ajout tout ou rien', async () => {
  const d = createDb(new IDBFactory(), 'p')
  await d.addPhoto(photo('a', 'L', 1, 10), thumb('a', 'L', 1), evt('a', 'L', 1))
  await d.deletePhoto('a')
  assert.equal(await d.getPhoto('a'), undefined)
  assert.deepEqual(await d.listThumbs('L'), [])
  assert.equal((await d.listEvents()).length, 1)
  // Événement déjà présent : l'ajout échoue et aucune image n'est écrite.
  await assert.rejects(d.addPhoto(photo('b', 'L', 2, 10), thumb('b', 'L', 2), { ...evt('a', 'L', 1) }))
  assert.equal(await d.getPhoto('b'), undefined)
  assert.deepEqual(await d.listThumbs('L'), [])
  await d.close()
})

test('migration v3 → v4 : magasins des photos créés, données intactes', async () => {
  const factory = new IDBFactory()
  const v3 = createDb(factory, 'p', 3)
  await v3.putCulture({ id: 'c', type: 'scoby', name: 'Mère', createdAt: 0 })
  await v3.addEvent({ id: 'e', lotId: 'L', at: 1, type: 'note', text: 'x' })
  await v3.close()
  const v4 = createDb(factory, 'p', 4)
  assert.equal((await v4.listCultures()).length, 1)
  assert.equal((await v4.listEvents()).length, 1)
  assert.equal(await v4.countPhotos(), 0)
  assert.deepEqual(await v4.listThumbs('L'), [])
  await v4.close()
})
