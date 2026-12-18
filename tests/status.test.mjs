import test from 'node:test'
import assert from 'node:assert/strict'
import { computeStatus, sortByUrgency } from '../src/status.ts'
import { PROFILES } from '../src/profiles.ts'
import { buildReminders, reminderId } from '../src/reminders.ts'

const H = 3_600_000
const D = 24 * H
const lot = (culture, extra = {}) => ({
  id: 'l1', culture, name: 'Test', startedAt: 0, stage: 'f1', stageStartedAt: 0, tempC: 24,
  params: {}, archived: false, profile: PROFILES[culture], ...extra,
})
const mesure = (at, ph) => ({ id: 'm' + at, lotId: 'l1', at, type: 'mesure', ph })

test('kombucha : en cours, prêt, en retard', () => {
  assert.equal(computeStatus(lot('kombucha'), [], 3 * D).key, 'running')
  assert.equal(computeStatus(lot('kombucha'), [], 8 * D).key, 'ready')
  assert.equal(computeStatus(lot('kombucha'), [], 11 * D).key, 'late')
})

test('libellés selon la culture', () => {
  assert.equal(computeStatus(lot('kefir'), [], 20 * H).label, 'À filtrer')
  assert.equal(computeStatus(lot('yogurt'), [], 5 * H).label, 'Prêt à refroidir')
})

test('étapes suivantes', () => {
  assert.equal(computeStatus(lot('kombucha', { stage: 'f2' }), [], D).key, 'f2')
  assert.equal(computeStatus(lot('kombucha', { stage: 'fridge' }), [], D).key, 'fridge')
  assert.equal(computeStatus(lot('kombucha', { stage: 'done', failed: true }), [], D).label, 'Raté')
})

test('pH : trop haut après la durée minimale, très acide', () => {
  assert.deepEqual(computeStatus(lot('kombucha'), [mesure(8 * D, 4.5)], 9 * D).flags, ['ph-high'])
  assert.deepEqual(computeStatus(lot('kombucha'), [mesure(3 * D, 4.5)], 4 * D).flags, [])
  assert.deepEqual(computeStatus(lot('kombucha'), [mesure(9 * D, 2.8)], 9 * D).flags, ['too-acid'])
})

test('tri par urgence', () => {
  const a = { status: computeStatus(lot('kombucha'), [], 3 * D) }
  const b = { status: computeStatus(lot('kombucha'), [], 11 * D) }
  assert.equal(sortByUrgency([a, b])[0], b)
})

test('rappels : futurs seulement, identifiants stables et distincts', () => {
  const l = lot('kefir')
  assert.equal(buildReminders(l, 0).length, 3)
  assert.equal(buildReminders(l, 19 * H).length, 1)
  assert.equal(buildReminders({ ...l, stage: 'fridge' }, 0).length, 0)
  const ids = new Set(buildReminders(l, 0).map(r => r.id))
  assert.equal(ids.size, 3)
  assert.equal(reminderId('l1', 'ready'), reminderId('l1', 'ready'))
  assert.notEqual(reminderId('l1', 'ready'), reminderId('l2', 'ready'))
})

test('alerte « trop fermenté » : la dernière mesure passe sous le seuil du produit', () => {
  const l = lot('kombucha')
  const st = computeStatus(l, [mesure(5 * D, 3.4), mesure(6 * D, 2.9)], 6 * D)
  assert.deepEqual([st.key, st.label, st.tone], ['over', 'Trop fermenté', 'danger'])
  // Une mesure plus récente au-dessus du seuil lève l'alerte.
  assert.equal(computeStatus(l, [mesure(6 * D, 2.9), mesure(7 * D, 3.1)], 7 * D).key, 'ready')
  // Aussi en seconde fermentation ; pas au frais ni terminé.
  assert.equal(computeStatus(lot('kombucha', { stage: 'f2' }), [mesure(D, 2.9)], D).key, 'over')
  assert.equal(computeStatus(lot('kombucha', { stage: 'fridge' }), [mesure(D, 2.9)], D).key, 'fridge')
  // Kéfir et yaourt : pas de seuil « très acide » par défaut, donc pas d'alerte.
  assert.notEqual(computeStatus(lot('kefir'), [mesure(H, 2.9)], H).key, 'over')
  // En tête de l'écran Aujourd'hui.
  const a = { status: computeStatus(l, [], 11 * D) }
  const b = { status: st }
  assert.equal(sortByUrgency([a, b])[0], b)
})

test('une mesure ajoutée met à jour le statut', () => {
  const l = lot('kombucha')
  assert.equal(computeStatus(l, [], 8 * D).key, 'ready')
  assert.equal(computeStatus(l, [mesure(8 * D, 2.8)], 8 * D).key, 'over')
  assert.deepEqual(computeStatus(l, [mesure(8 * D, 4.6)], 8 * D).flags, ['ph-high'])
})
