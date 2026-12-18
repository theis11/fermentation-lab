import test from 'node:test'
import assert from 'node:assert/strict'
import { collectItems, dayKey, itemsOfDay, monthGrid, shiftMonth } from '../src/calendar.ts'
import { newLot } from '../src/lots.ts'

const at = (y, m, d, h = 12) => new Date(y, m, d, h).getTime()

test('grille : décembre 2026 commence un mardi, lundi en premier, semaines complètes', () => {
  const g = monthGrid(2026, 11, [])
  assert.equal(g.length, 5)
  assert.deepEqual(g[0].map(c => c.day), [30, 1, 2, 3, 4, 5, 6])
  assert.equal(g[0][0].inMonth, false)
  assert.equal(g[0][1].key, '2026-12-01')
  assert.deepEqual(g.at(-1).map(c => c.day), [28, 29, 30, 31, 1, 2, 3])
  assert.ok(g.every(w => w.length === 7))
})

test('grille : février 2027 (4 semaines exactes, commence un lundi)', () => {
  const g = monthGrid(2027, 1, [])
  assert.equal(g.length, 4)
  assert.equal(g[0][0].key, '2027-02-01')
})

test('activité : lots et hôtel, regroupée par jour local', () => {
  const lot = newLot({ id: 'L', culture: 'kombucha', name: 'K1', startedAt: at(2026, 11, 3), tempC: 24, params: {} })
  const events = [
    { id: 'a', lotId: 'L', at: at(2026, 11, 3), type: 'demarrage', text: 'Démarrage du lot' },
    { id: 'b', lotId: 'L', at: at(2026, 11, 5, 8), type: 'mesure', ph: 3.8, tempC: 24 },
    { id: 'c', lotId: 'L', at: at(2026, 11, 5, 21), type: 'photo', text: 'Photo ajoutée' },
    { id: 'x', lotId: 'inconnu', at: at(2026, 11, 5), type: 'note', text: '?' },
  ]
  const stocks = [{ id: 'S', type: 'scoby', name: 'Mère', createdAt: 0 }]
  const se = [{ id: 's1', cultureId: 'S', at: at(2026, 11, 5, 23, 30), type: 'nourrissage' }, { id: 's2', cultureId: 'S', at: at(2026, 11, 6), type: 'pesee', weightG: 1 }]
  const items = collectItems([lot], events, stocks, se)
  assert.equal(items.length, 4)
  const day5 = monthGrid(2026, 11, items).flat().find(c => c.key === '2026-12-05')
  assert.deepEqual(day5.kinds, ['mesure', 'photo', 'nourrissage'])
  assert.deepEqual(itemsOfDay(items, '2026-12-05').map(i => i.label), ['K1 : pH 3,8 · 24 °C', 'K1 : Photo ajoutée', 'Mère : nourrie'])
  assert.equal(monthGrid(2026, 11, items).flat().find(c => c.key === '2026-12-06').count, 0, 'les pesées ne chargent pas le calendrier')
})

test('jour local : 23 h 59 et 0 h 01 sont deux jours', () => {
  assert.notEqual(dayKey(new Date(2026, 11, 31, 23, 59).getTime()), dayKey(new Date(2027, 0, 1, 0, 1).getTime()))
  assert.equal(dayKey(new Date(2027, 0, 1, 0, 1).getTime()), '2027-01-01')
})

test('navigation entre mois, passage d’année', () => {
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, month: 0 })
  assert.deepEqual(shiftMonth(2027, 0, -1), { year: 2026, month: 11 })
})
