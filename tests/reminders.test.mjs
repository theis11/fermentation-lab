import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReminders, planFullSync, planLotSync, reminderId, TEST_ID } from '../src/reminders.ts'
import { changeStartDate, moveToStage, newLot } from '../src/lots.ts'

const H = 3_600_000
const D = 24 * H
const make = (id, culture, startedAt = 0) => newLot({ id, culture, name: id, startedAt, tempC: 24, params: {} })

/** Programmateur en mémoire qui imite le plugin : un identifiant = une notification. */
function fakeScheduler() {
  const pending = new Map()
  return {
    pending,
    apply(plan) {
      for (const id of plan.cancel) pending.delete(id)
      for (const r of plan.schedule) pending.set(r.id, r)
    },
  }
}

test('dates des rappels : avance, prêt, retard (kombucha 7 à 10 j)', () => {
  const r = buildReminders(make('k', 'kombucha'), 0, 2)
  assert.deepEqual(r.map(x => x.at), [7 * D - 2 * H, 7 * D, 10 * D])
})

test('avance réglable ; 0 supprime le rappel anticipé', () => {
  assert.equal(buildReminders(make('k', 'kombucha'), 0, 6)[0].at, 7 * D - 6 * H)
  assert.equal(buildReminders(make('k', 'kombucha'), 0, 0).length, 2)
  // Yaourt (4 h) : une avance de 6 h n'a pas de sens, pas de rappel anticipé.
  assert.equal(buildReminders(make('y', 'yogurt'), 0, 6).length, 2)
})

test('date de démarrage modifiée : rappels remplacés, aucun doublon', () => {
  const s = fakeScheduler()
  const lot = make('k', 'kombucha', 0)
  s.apply(planLotSync(lot, 0, 2))
  assert.equal(s.pending.size, 3)
  // Démarrage avancé d'un jour, puis encore d'un jour.
  const moved = changeStartDate(lot, -D, H)
  s.apply(planLotSync(moved, H, 2))
  const again = changeStartDate(moved, -2 * D, H)
  s.apply(planLotSync(again, H, 2))
  assert.equal(s.pending.size, 3)
  assert.deepEqual([...s.pending.values()].map(r => r.at).sort((a, b) => a - b), [5 * D - 2 * H, 5 * D, 8 * D])
})

test('date de démarrage modifiée : un rappel déjà passé disparaît', () => {
  const s = fakeScheduler()
  const lot = make('kf', 'kefir', 0)
  s.apply(planLotSync(lot, 0, 2))
  // Kéfir démarré en réalité 20 h plus tôt : « bientôt » (16 h) et « prêt » (18 h) sont passés.
  s.apply(planLotSync(changeStartDate(lot, -20 * H, 0), 0, 2))
  assert.deepEqual([...s.pending.keys()], [reminderId('kf', 'late')])
})

test('changement d’étape : les rappels du lot sont annulés, report compris', () => {
  const s = fakeScheduler()
  const lot = make('k', 'kombucha')
  s.apply(planLotSync(lot, 0, 2))
  s.pending.set(reminderId('k', 'snooze'), { id: reminderId('k', 'snooze') })
  s.apply(planLotSync(moveToStage(lot, 'f2', 8 * D), 8 * D, 2))
  assert.equal(s.pending.size, 0)
})

test('lancement après redémarrage : tout est reprogrammé, sans doublon', () => {
  const lots = [make('a', 'kombucha'), make('b', 'kefir'), moveToStage(make('c', 'yogurt'), 'done', 1)]
  const s = fakeScheduler()
  s.apply(planFullSync(lots, [], 0, 2))
  assert.equal(s.pending.size, 6)
  // Deuxième lancement : même état.
  s.apply(planFullSync(lots, [...s.pending.keys()], 0, 2))
  assert.equal(s.pending.size, 6)
})

test('lancement : orphelins annulés, test et report d’un lot en cours conservés', () => {
  const lots = [make('a', 'kombucha')]
  const snooze = reminderId('a', 'snooze')
  const orphan = reminderId('supprime', 'ready')
  const plan = planFullSync(lots, [TEST_ID, snooze, orphan], 0, 2)
  assert.ok(plan.cancel.includes(orphan))
  assert.ok(!plan.cancel.includes(TEST_ID))
  assert.ok(!plan.cancel.includes(snooze))
})

test('lancement : changement d’avance reprogrammé', () => {
  const lots = [make('a', 'kombucha')]
  const s = fakeScheduler()
  s.apply(planFullSync(lots, [], 0, 2))
  s.apply(planFullSync(lots, [...s.pending.keys()], 0, 6))
  assert.equal(s.pending.get(reminderId('a', 'soon')).at, 7 * D - 6 * H)
  assert.equal(s.pending.size, 3)
})

test('identifiants : jamais celui de la notification de test', () => {
  for (let i = 0; i < 2000; i++) for (const k of ['soon', 'ready', 'late', 'snooze']) assert.notEqual(reminderId(`lot-${i}`, k), TEST_ID)
})
