import test from 'node:test'
import assert from 'node:assert/strict'
import { applySuggestion, firstStageHours, suggestDuration } from '../src/suggest.ts'
import { moveToStage, newLot } from '../src/lots.ts'
import { computeStatus } from '../src/status.ts'
import { buildReminders } from '../src/reminders.ts'
import { estimateEnd } from '../src/estimate.ts'
import { PROFILES } from '../src/profiles.ts'

const H = 3_600_000
const D = 24 * H
const mk = (id, culture = 'kombucha', start = 0) => newLot({ id, culture, name: id, startedAt: start, tempC: 24, params: {} })
/** Lot terminé dont la première étape a duré `days` jours. */
const finished = (id, days, culture = 'kombucha') => moveToStage(moveToStage(mk(id, culture), 'f2', days * D), 'done', (days + 2) * D)

test('moins de 3 lots terminés : aucune suggestion', () => {
  const lots = [finished('a', 8), finished('b', 9)]
  assert.equal(suggestDuration(lots, new Map(), 'kombucha'), null)
})

test('3 lots terminés : médiane et étendue', () => {
  const lots = [finished('a', 8), finished('b', 9), finished('c', 6), mk('en-cours')]
  assert.deepEqual(suggestDuration(lots, new Map(), 'kombucha'), { culture: 'kombucha', count: 3, medianH: 8 * 24, minH: 6 * 24, maxH: 9 * 24 })
})

test('médiane sur un nombre pair, autre culture ignorée, lots ratés exclus', () => {
  const lots = [finished('a', 6), finished('b', 7), finished('c', 9), finished('d', 10), finished('k', 1, 'kefir'),
    moveToStage(mk('r'), 'done', 2 * D, true)]
  assert.equal(suggestDuration(lots, new Map(), 'kombucha').medianH, 8 * 24)
  assert.equal(suggestDuration(lots, new Map(), 'kombucha').count, 4)
  assert.equal(suggestDuration(lots, new Map(), 'kefir'), null)
})

test('lots de la phase 1 (sans f1EndedAt) : fin de première étape lue dans le journal', () => {
  const old = { ...finished('o', 0), f1EndedAt: undefined, archived: true }
  const evs = [{ id: 'e', lotId: 'o', at: 7 * D, type: 'etape', text: 'Étape : seconde fermentation' }]
  assert.equal(firstStageHours(old, evs), 7 * 24)
  assert.equal(firstStageHours(old, []), null)
})

test('application : durée minimale = médiane, proportion min/max conservée', () => {
  const p = applySuggestion(PROFILES.kombucha, { culture: 'kombucha', count: 3, medianH: 8 * 24, minH: 0, maxH: 0 })
  assert.equal(p.minHours, 192)
  assert.equal(p.maxHours, Math.round(192 * (240 / 168) * 10) / 10)
  assert.equal(p.phMaxReady, 4.2)
})

test('kéfir continu : sans limite, sans rappel ni estimation, exclu des suggestions', () => {
  const k = { ...mk('k', 'kefir'), continuous: true }
  const st = computeStatus(k, [], 10 * D)
  assert.equal(st.label, 'En continu')
  assert.equal(st.nextAt, null)
  assert.notEqual(st.key, 'late')
  assert.deepEqual(buildReminders(k, 0), [])
  assert.equal(estimateEnd(k, [], D), null)
  const lots = [1, 2, 3].map(i => ({ ...finished('c' + i, 1, 'kefir'), continuous: true }))
  assert.equal(suggestDuration(lots, new Map(), 'kefir'), null)
})
