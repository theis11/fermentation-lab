import test from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import { SLOTS, readSlot, readSlots, latest, nextWrite, isDue, writeAutoBackup, autoBackupIfDue, memoryStore } from '../src/autobackup.ts'
import { parseBackup, planImport } from '../src/backup.ts'
import { createDb } from '../src/db.ts'
import { newLot } from '../src/lots.ts'

const H = 3_600_000, D = 24 * H
const [A, B] = SLOTS
const lot = (id, name) => newLot({ id, culture: 'kombucha', name, startedAt: 0, tempC: 24, params: { volumeL: 2 } })
const data = (n = 1) => ({
  lots: Array.from({ length: n }, (_, i) => lot(`l${i}`, `Lot ${i}`)),
  events: [{ id: 'e0', lotId: 'l0', at: H, type: 'mesure', ph: 3.6, tempC: 24 }],
  cultures: [{ id: 'c1', type: 'scoby', name: 'Mère', createdAt: 0 }],
  cultureEvents: [{ id: 'ce1', cultureId: 'c1', at: 0, type: 'creation' }],
  settings: { theme: 'dark', reminderAdvanceH: 2, q10: 2.5, sound: { enabled: true, volume: 0.6, ambience: false } },
})
const t0 = new Date(2026, 11, 18, 9, 0).getTime()

test('fichiers alternés : A, B, A… avec séquence croissante', async () => {
  const s = memoryStore()
  const r = []
  for (let i = 0; i < 4; i++) r.push(await writeAutoBackup(s, data(i + 1), t0 + i * D))
  assert.deepEqual(r.map(x => [x.name, x.seq]), [[A, 1], [B, 2], [A, 3], [B, 4]])
  const best = latest(await readSlots(s))
  assert.equal(best.seq, 4)
  assert.equal(best.name, B)
  assert.equal(best.lots, 4)
})

test('écriture interrompue : la sauvegarde précédente reste intacte et restaurable', async () => {
  const s = memoryStore()
  await writeAutoBackup(s, data(1), t0) // A, seq 1
  await writeAutoBackup(s, data(2), t0 + D) // B, seq 2
  const crash = { read: s.read, write: async (name, text) => { s.files[name] = text.slice(0, text.length / 2); throw new Error('arrêt brutal') } }
  await assert.rejects(writeAutoBackup(crash, data(3), t0 + 2 * D), /arrêt brutal/)
  const st = await readSlots(s)
  assert.equal(st.find(x => x.name === A).status, 'invalid') // A était la plus ancienne : c'est elle qui a été visée
  assert.equal(latest(st).seq, 2) // B intact
  // La suivante réécrit le fichier abîmé, pas la bonne sauvegarde.
  assert.deepEqual(nextWrite(st), { name: A, seq: 3 })
  const ok = await writeAutoBackup(s, data(3), t0 + 3 * D)
  assert.deepEqual([ok.name, ok.seq], [A, 3])
})

test('vérification après écriture : un stockage qui perd les données est détecté', async () => {
  const lossy = { read: async () => '{"format":"fermentation-lab"', write: async () => {} }
  await assert.rejects(writeAutoBackup(lossy, data(), t0), /illisible après écriture/)
})

test('lecture : absent, abîmé, sans séquence, valide', () => {
  assert.equal(readSlot(A, null).status, 'absent')
  assert.equal(readSlot(A, '{oups').status, 'invalid')
  const plain = JSON.stringify({ format: 'fermentation-lab', version: 1, exportedAt: 'x', lots: [], events: [] })
  assert.equal(readSlot(A, plain).status, 'invalid')
  const ok = readSlot(A, JSON.stringify({ ...JSON.parse(plain), seq: 7 }))
  assert.equal(ok.status, 'ok')
  assert.equal(ok.seq, 7)
  assert.deepEqual(nextWrite([readSlot(A, null), readSlot(B, null)]), { name: A, seq: 1 })
  assert.deepEqual(nextWrite([ok, readSlot(B, null)]), { name: B, seq: 8 })
})

test('quotidienne : due à la première fois, puis une fois par jour (heure locale)', () => {
  assert.equal(isDue(null, t0), true)
  const at = new Date(t0).toISOString()
  assert.equal(isDue(at, t0 + 10 * H), false) // 19 h, même jour
  assert.equal(isDue(at, t0 + 15 * H), true) // lendemain 0 h
  assert.equal(isDue('n’importe quoi', t0), true)
  assert.equal(isDue(new Date(t0 + D).toISOString(), t0), true) // horloge revenue en arrière
})

test('autoBackupIfDue : n’écrit qu’une fois par jour', async () => {
  const s = memoryStore()
  let loads = 0
  const load = async () => { loads++; return data() }
  assert.equal((await autoBackupIfDue(s, load, t0)).seq, 1)
  assert.equal(await autoBackupIfDue(s, load, t0 + 5 * H), null)
  assert.equal((await autoBackupIfDue(s, load, t0 + D)).seq, 2)
  assert.equal(loads, 2)
})

test('restauration : dernière sauvegarde automatique → installation vide, données identiques', async () => {
  const s = memoryStore()
  const src = data(3)
  await writeAutoBackup(s, data(1), t0)
  await writeAutoBackup(s, src, t0 + D)
  const best = latest(await readSlots(s))
  const db = createDb(new IDBFactory(), 'reinstall')
  const plan = planImport(best.data, { lotIds: [], eventIds: [] })
  await db.importData(plan.lots, plan.events, plan.cultures, plan.cultureEvents)
  await db.putSettings(best.data.settings)
  const byId = (a, b) => a.id.localeCompare(b.id)
  assert.deepEqual((await db.listLots()).sort(byId), src.lots)
  assert.deepEqual(await db.listEvents(), src.events)
  assert.deepEqual(await db.listCultures(), src.cultures)
  assert.deepEqual(await db.listCultureEvents(), src.cultureEvents)
  assert.deepEqual(await db.getSettings(), src.settings)
  await db.close()
})

test('un fichier automatique s’importe aussi à la main (même format)', async () => {
  const s = memoryStore()
  await writeAutoBackup(s, data(2), t0)
  assert.equal(parseBackup(s.files[A]).lots.length, 2)
})

test('réinstallation : une application vide n’écrase pas les bonnes sauvegardes, jour après jour', async () => {
  const { ShrinkError } = await import('../src/autobackup.ts')
  const s = memoryStore()
  await writeAutoBackup(s, data(3), t0) // A n° 1
  await writeAutoBackup(s, data(5), t0 + D) // B n° 2
  const empty = { lots: [], events: [], cultures: [], cultureEvents: [], settings: data().settings }
  for (let day = 2; day < 5; day++) {
    await assert.rejects(autoBackupIfDue(s, async () => empty, t0 + day * D), e => e instanceof ShrinkError && /n° 2/.test(e.message))
  }
  const best = latest(await readSlots(s))
  assert.equal(best.seq, 2)
  assert.equal(best.lots, 5)
  // Après restauration, la sauvegarde reprend normalement.
  assert.equal((await autoBackupIfDue(s, async () => data(5), t0 + 5 * D)).seq, 3)
})

test('garde-fou : moins de mouvements de stock que la dernière sauvegarde → suspendue', async () => {
  const { shrinks } = await import('../src/autobackup.ts')
  const base = { lots: [], events: [], cultures: [], cultureEvents: [], settings: data().settings }
  const moves = [{ id: 'm1', ingredientId: 'i', at: 0, delta: 1, reason: 'achat' }]
  assert.equal(shrinks({ ...base, stockMoves: [] }, { data: { ...base, stockMoves: moves } }), true)
  assert.equal(shrinks({ ...base, stockMoves: moves }, { data: { ...base } }), false)
})
