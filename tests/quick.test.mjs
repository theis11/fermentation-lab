import test from 'node:test'
import assert from 'node:assert/strict'
import { parseQuickEntry, quickToMeasureInput } from '../src/quick.ts'
import { checkMeasure, newLot } from '../src/lots.ts'

const ok = (s, values) => assert.deepEqual(parseQuickEntry(s), { values, errors: [] }, s)
const ko = (s, re) => { const r = parseQuickEntry(s); assert.ok(r.errors.some(e => re.test(e)), `${s} → ${JSON.stringify(r.errors)}`) }

test('exemple de la roadmap', () => ok('pH 3,4 temp 24', { ph: 3.4, tempC: 24 }))

test('variantes d’écriture', () => {
  ok('ph3.4 t24', { ph: 3.4, tempC: 24 })
  ok('PH=3,4  Temp: 24,5', { ph: 3.4, tempC: 24.5 })
  ok('temp 24 pH 3,4', { ph: 3.4, tempC: 24 })
  ok('pH 3,4 24°C', { ph: 3.4, tempC: 24 })
  ok('pH 3,4 24 °C', { ph: 3.4, tempC: 24 })
  ok('pH 3,4 24°', { ph: 3.4, tempC: 24 })
  ok('température 22', { tempC: 22 })
  ok('temp 24 °C', { tempC: 24 })
  ok('temp -2', { tempC: -2 })
})

test('kombucha : SCOBY, pellicule, note libre', () => {
  ok('scoby 180 g', { scobyG: 180 })
  ok('180g pH 3,1', { scobyG: 180, ph: 3.1 })
  ok('pH 3,2 pellicule nouvelle et fine note goût doux, un peu pétillant', { ph: 3.2, pellicle: 'nouvelle et fine', note: 'goût doux, un peu pétillant' })
  ok('note sent le vinaigre', { note: 'sent le vinaigre' })
})

test('erreurs claires', () => {
  ko('', /Saisie vide/)
  ko('pH', /doit être suivi d’un nombre/)
  ko('pH acide', /doit être suivi d’un nombre/)
  ko('3,4', /précise « pH 3,4 » ou « temp 3,4 »/)
  ko('pH 3,4 pH 3,5', /Valeur en double : pH\./)
  ko('bonjour', /Je ne comprends pas « bonjour »/)
  ko('note', /sans texte/)
})

test('passage par la validation commune : plage et avertissement de seuil', () => {
  const lot = newLot({ id: 'k', culture: 'kombucha', name: 'K', startedAt: 0, tempC: 24, params: {} })
  const at = 8 * 86_400_000
  const r = checkMeasure(lot, quickToMeasureInput(parseQuickEntry('pH 4,6 temp 24').values, at), at)
  assert.deepEqual(r.errors, [])
  assert.match(r.warnings[0], /pas assez acide/)
  assert.deepEqual([r.event.ph, r.event.tempC], [4.6, 24])
  const out = checkMeasure(lot, quickToMeasureInput(parseQuickEntry('pH 34').values, at), at)
  assert.match(out.errors[0], /hors plage/)
})
