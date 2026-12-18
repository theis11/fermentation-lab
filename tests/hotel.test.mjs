import test from 'node:test'
import assert from 'node:assert/strict'
import { cultureHistory, feedStatus, lastFedAt, lastWeight, sortStocks } from '../src/hotel.ts'
import { buildCultureReminders, cultureReminderId, planCultureSync, planFullSync, reminderId, TEST_ID } from '../src/reminders.ts'
import { newLot } from '../src/lots.ts'

const D = 86_400_000
const scoby = (extra = {}) => ({ id: 's', type: 'scoby', name: 'Mère', createdAt: 0, feedEveryDays: 30, ...extra })
const ev = (id, at, type, extra = {}) => ({ id, cultureId: 's', at, type, ...extra })

test('nourrissage : depuis la création, puis depuis le dernier repas', () => {
  assert.equal(lastFedAt(scoby(), []), 0)
  const evs = [ev('a', 10 * D, 'nourrissage'), ev('b', 4 * D, 'nourrissage'), ev('c', 20 * D, 'note')]
  assert.equal(lastFedAt(scoby(), evs), 10 * D)
  assert.deepEqual(feedStatus(scoby(), evs, 15 * D), { lastAt: 10 * D, nextAt: 40 * D, late: false, dueInDays: 25 })
  assert.equal(feedStatus(scoby(), evs, 41 * D).late, true)
})

test('nourrissage : sans intervalle ou culture retirée → pas d’échéance', () => {
  assert.equal(feedStatus(scoby({ feedEveryDays: undefined }), [], D).nextAt, null)
  assert.equal(feedStatus(scoby({ retired: true }), [], 99 * D).late, false)
})

test('poids : dernière pesée par date', () => {
  assert.equal(lastWeight(scoby(), [ev('a', 5, 'pesee', { weightG: 210 }), ev('b', 1, 'creation', { weightG: 180 })]), 210)
  assert.equal(lastWeight(scoby(), []), undefined)
})

test('historique : événements et lots liés, du plus récent au plus ancien', () => {
  const lot = { ...newLot({ id: 'L', culture: 'kombucha', name: 'K', startedAt: 3 * D, tempC: 24, params: {} }), cultureId: 's' }
  const other = newLot({ id: 'M', culture: 'kombucha', name: 'Autre', startedAt: 4 * D, tempC: 24, params: {} })
  const h = cultureHistory(scoby(), [ev('a', D, 'creation'), ev('b', 5 * D, 'nourrissage')], [lot, other])
  assert.deepEqual(h.map(x => x.kind === 'lot' ? x.lot.id : x.event.id), ['b', 'L', 'a'])
})

test('tri de l’hôtel : la plus urgente d’abord, retirées à la fin', () => {
  const a = scoby({ id: 'a', name: 'A', feedEveryDays: 30 })
  const b = scoby({ id: 'b', name: 'B', feedEveryDays: 7 })
  const r = scoby({ id: 'r', name: 'R', retired: true })
  assert.deepEqual(sortStocks([r, a, b], [], 0).map(s => s.id), ['b', 'a', 'r'])
})

test('rappel de nourrissage : identifiant stable, distinct des lots, remplacé après un repas', () => {
  const c = scoby()
  const [r] = buildCultureReminders(c, [], D)
  assert.equal(r.at, 30 * D)
  assert.equal(r.id, cultureReminderId('s', 'feed'))
  assert.notEqual(r.id, reminderId('s', 'ready'))
  // Après un repas au jour 20, même identifiant, nouvelle date : remplacement, pas de doublon.
  const plan = planCultureSync(c, [ev('f', 20 * D, 'nourrissage')], 21 * D)
  assert.ok(plan.cancel.includes(r.id))
  assert.deepEqual(plan.schedule.map(x => [x.id, x.at]), [[r.id, 50 * D]])
  // En retard ou retirée : rien de programmé.
  assert.deepEqual(buildCultureReminders(c, [], 31 * D), [])
  assert.deepEqual(planCultureSync({ ...c, retired: true }, [], D).schedule, [])
})

test('lancement : lots et nourrissages reprogrammés ensemble, report d’une culture conservé', () => {
  const lot = newLot({ id: 'L', culture: 'kefir', name: 'K', startedAt: 0, tempC: 22, params: {} })
  const snooze = cultureReminderId('s', 'snooze')
  const plan = planFullSync([lot], [TEST_ID, snooze], 0, 2, [scoby()], [])
  assert.equal(plan.schedule.length, 4)
  assert.ok(!plan.cancel.includes(snooze))
  assert.ok(plan.cancel.includes(cultureReminderId('s', 'feed')))
})
