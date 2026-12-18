import test from 'node:test'
import assert from 'node:assert/strict'
import { dayAxisMax, domain, measureSeries, niceTicks, path, scaleX, scaleY } from '../src/chart.ts'

const D = 86_400_000
const evs = [
  { id: 'b', lotId: 'k', at: 2 * D, type: 'mesure', ph: 3.6, tempC: 25 },
  { id: 'a', lotId: 'k', at: 0.5 * D, type: 'mesure', ph: 4.5 },
  { id: 'n', lotId: 'k', at: D, type: 'note', text: 'odeur' },
  { id: 'c', lotId: 'k', at: 3 * D, type: 'mesure', tempC: 23 },
]

test('séries : triées par date, en jours, valeurs présentes seulement', () => {
  assert.deepEqual(measureSeries(evs, 0, 'ph').map(p => [p.x, p.y]), [[0.5, 4.5], [2, 3.6]])
  assert.deepEqual(measureSeries(evs, 0, 'tempC').map(p => [p.x, p.y]), [[2, 25], [3, 23]])
  assert.deepEqual(measureSeries(evs, 0, 'ph', 3_600_000).map(p => p.x), [12, 48])
})

test('une mesure ajoutée apparaît dans la courbe', () => {
  const before = measureSeries(evs, 0, 'ph')
  const after = measureSeries([...evs, { id: 'd', lotId: 'k', at: 4 * D, type: 'mesure', ph: 3.2 }], 0, 'ph')
  assert.equal(after.length, before.length + 1)
  assert.deepEqual(after.at(-1), { x: 4, y: 3.2, at: 4 * D })
})

test('graduations rondes', () => {
  assert.deepEqual(niceTicks(0, 10, 5), [0, 2, 4, 6, 8, 10])
  assert.deepEqual(niceTicks(2.9, 4.6, 4), [3, 3.5, 4, 4.5])
  assert.deepEqual(niceTicks(5, 5), [5, 5.5, 6])
})

test('domaine : contient les seuils, largeur minimale', () => {
  const [lo, hi] = domain([3.5, 3.6], [4.2, null], 0, 1)
  assert.ok(lo <= 3.5 && hi >= 4.2)
  const [a, b] = domain([24], [], 0, 4)
  assert.deepEqual([a, b], [22, 26])
})

test('échelles et chemin', () => {
  const f = { width: 100, height: 60, left: 10, right: 10, top: 5, bottom: 5 }
  assert.equal(scaleX(f, 4)(0), 10)
  assert.equal(scaleX(f, 4)(4), 90)
  assert.equal(scaleY(f, [3, 5])(5), 5)
  assert.equal(scaleY(f, [3, 5])(3), 55)
  assert.equal(path([{ x: 0, y: 5, at: 0 }, { x: 4, y: 3, at: 1 }], scaleX(f, 4), scaleY(f, [3, 5])), 'M10.0,5.0 L90.0,55.0')
  assert.equal(dayAxisMax([2.2, 0.5], 1), 3)
  assert.equal(dayAxisMax([], 2), 2)
})

test('chartSummary : résumé lisible par TalkBack', async () => {
  const { chartSummary } = await import('../src/chart.ts')
  const ph = measureSeries(evs, 0, 'ph')
  const t = measureSeries(evs, 0, 'tempC')
  assert.equal(chartSummary(ph, t), 'Courbe. pH : 2 mesures, de 4,5 au début à 3,6 en dernier (min 3,6, max 4,5). Température : 2 mesures, de 25 °C au début à 23 °C en dernier (min 23, max 25).')
  assert.equal(chartSummary([], [{ x: 0, y: 22, at: 0 }]), 'Courbe. Température : 1 mesure, 22 °C.')
  assert.equal(chartSummary([], []), 'Courbe vide : aucune mesure.')
})
