import test from 'node:test'
import assert from 'node:assert/strict'
import { alignByDay, alignSeries, canCompare, toggleSelection } from '../src/compare.ts'
import { newLot } from '../src/lots.ts'

const H = 3_600_000
const D = 24 * H
const lot = (id, startedAt) => newLot({ id, culture: 'kombucha', name: id, startedAt, tempC: 24, params: {} })
const m = (lotId, at, ph, tempC) => ({ id: `${lotId}-${at}`, lotId, at, type: 'mesure', ph, tempC })

// A démarré le 1er, B dix jours plus tard : alignés, leurs J0 coïncident.
const A = lot('A', 0)
const B = lot('B', 10 * D)
const events = new Map([
  ['A', [m('A', 3 * D + 2 * H, 3.9), m('A', 0.5 * D, 4.6), m('A', 3 * D + 20 * H, 3.8), m('A', 5 * D, 3.5, 24)]],
  ['B', [m('B', 10 * D + 2 * H, 4.7, 23), m('B', 13 * D + H, 3.6)]],
])

test('alignement par jour : chaque lot compté depuis son propre démarrage', () => {
  const series = alignSeries([A, B], events, 'ph')
  assert.deepEqual(series.map(s => s.points.map(p => Math.round(p.x * 100) / 100)), [[0.5, 3.08, 3.83, 5], [0.08, 3.04]])
  assert.deepEqual(alignByDay(series), [
    { day: 0, values: [4.6, 4.7] },
    { day: 3, values: [3.8, 3.6] }, // dernière mesure du jour 3 de A : 3,8 (20 h), pas 3,9 (2 h)
    { day: 5, values: [3.5, null] },
  ])
})

test('alignement : métrique température, jours sans mesure omis', () => {
  assert.deepEqual(alignByDay(alignSeries([A, B], events, 'tempC')), [
    { day: 0, values: [null, 23] },
    { day: 5, values: [24, null] },
  ])
})

test('alignement : mesures dans le désordre et lot sans mesure', () => {
  const C = lot('C', 0)
  const rows = alignByDay(alignSeries([A, C], events, 'ph'))
  assert.equal(rows[0].values[1], null)
  assert.equal(rows.length, 3)
})

test('alignement : une mesure antérieure au démarrage est ignorée', () => {
  const rows = alignByDay(alignSeries([A], new Map([['A', [m('A', -H, 5)]]]), 'ph'))
  assert.deepEqual(rows, [])
})

test('sélection : de 2 à 6 lots', () => {
  let s = []
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) s = toggleSelection(s, id)
  assert.deepEqual(s, ['a', 'b', 'c', 'd', 'e', 'f'])
  assert.equal(canCompare(s), true)
  assert.deepEqual(toggleSelection(s, 'c'), ['a', 'b', 'd', 'e', 'f'])
  assert.equal(canCompare(['a']), false)
})
