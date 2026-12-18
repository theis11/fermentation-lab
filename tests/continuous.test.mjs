import test from 'node:test'
import assert from 'node:assert/strict'
import { continuousState, continuousRows, describeContinuous, drawShare, readDraw, readRefill, readinessText, refillMoves } from '../src/continuous.ts'
import { computeStatus } from '../src/status.ts'
import { newLot, moveToStage } from '../src/lots.ts'
import { describeEvent, summaryRows } from '../src/lotFacts.ts'
import { createRecipe, lotFromRecipe, readForm, formFrom } from '../src/recipes.ts'
import { buildBackup, parseBackup } from '../src/backup.ts'
import { lotMarkdown } from '../src/lotMarkdown.ts'
import { DEFAULT_SETTINGS } from '../src/settings.ts'

const H = 3_600_000, D = 24 * H
const lot = (extra = {}) => ({ ...newLot({ id: 'k', culture: 'kombucha', name: 'Fût', startedAt: 0, tempC: 24, params: { volumeL: 5, teaG: 50, sugarG: 350 } }), continuous: true, ...extra })
const ph = (id, at, v) => ({ id, lotId: 'k', at, type: 'mesure', ph: v })
const draw = (id, at, v) => ({ id, lotId: 'k', at, type: 'recolte', volumeL: v })
const refill = (id, at, v, extra = {}) => ({ id, lotId: 'k', at, type: 'nourrissage', volumeL: v, ...extra })

test('première fermentation : pas de prélèvement avant la durée minimale (ou le seuil de pH)', () => {
  const s = continuousState(lot(), [], 2 * D)
  assert.equal(s.readiness, 'first')
  assert.equal(s.firstReadyAt, 7 * D)
  const st = computeStatus(lot(), [], 2 * D)
  assert.deepEqual([st.key, st.label, st.nextAt], ['running', 'Première fermentation', 7 * D])
  // pH déjà au seuil avant 7 jours : prélèvement possible.
  assert.equal(continuousState(lot(), [ph('a', 5 * D, 4.1)], 5 * D).readiness, 'ok')
  // Après 7 jours sans mesure : mesurer.
  assert.equal(computeStatus(lot(), [], 8 * D).label, 'pH à mesurer')
})

test('cycle : le pH compte seulement depuis le dernier réapprovisionnement', () => {
  const ev = [ph('a', 7 * D, 3.6), draw('d1', 8 * D, 2), refill('r1', 8 * D + H, 2)]
  // pH de 3,6 mesuré avant l'ajout : ne compte plus.
  let s = continuousState(lot(), ev, 9 * D)
  assert.deepEqual([s.readiness, s.phSince, s.cycleStart], ['measure', null, 8 * D + H])
  s = continuousState(lot(), [...ev, ph('b', 9 * D, 4.5)], 9 * D)
  assert.equal(s.readiness, 'wait')
  const st = computeStatus(lot(), [...ev, ph('b', 9 * D, 4.5)], 9 * D)
  assert.deepEqual([st.key, st.label, st.tone, st.flags], ['running', 'pH encore haut', 'info', []])
  assert.match(readinessText(s, lot()), /pH 4,5 depuis le dernier réapprovisionnement, au-dessus de 4,2/)
  s = continuousState(lot(), [...ev, ph('b', 9 * D, 4.5), ph('c', 11 * D, 4.2)], 11 * D)
  assert.equal(s.readiness, 'ok')
  assert.deepEqual(computeStatus(lot(), [...ev, ph('c', 11 * D, 4.2)], 11 * D).label, 'Prélèvement possible')
})

test('alerte « trop fermenté » conservée ; kéfir continu inchangé', () => {
  assert.equal(computeStatus(lot(), [ph('a', 8 * D, 2.8)], 8 * D).key, 'over')
  const kefir = { ...newLot({ id: 'f', culture: 'kefir', name: 'K', startedAt: 0, tempC: 22, params: {} }), continuous: true }
  assert.equal(computeStatus(kefir, [], 3 * D).label, 'En continu')
  // Kombucha non continu : l'alerte « pas assez acide » reste.
  const normal = newLot({ id: 'n', culture: 'kombucha', name: 'N', startedAt: 0, tempC: 24, params: {} })
  assert.deepEqual(computeStatus(normal, [{ ...ph('a', 8 * D, 4.5), lotId: 'n' }], 8 * D).flags, ['ph-high'])
  // Continu arrêté : lot terminé.
  assert.equal(computeStatus(moveToStage(lot(), 'done', 20 * D), [], 21 * D).key, 'done')
})

test('volumes : fût, totaux, part prélevée', () => {
  const ev = [draw('d1', 8 * D, 2), refill('r1', 8 * D, 2.5), draw('d2', 12 * D, 1.5)]
  const s = continuousState(lot(), ev, 13 * D)
  assert.deepEqual([s.volumeL, s.drawnL, s.draws, s.refillL, s.refills, s.lastDrawAt], [4, 3.5, 2, 2.5, 1, 12 * D])
  assert.equal(drawShare(1, s), 0.25)
  assert.equal(continuousState(lot({ params: {} }), ev, 13 * D).volumeL, null)
})

test('formulaires : prélèvement borné au fût, réapprovisionnement', () => {
  const s = continuousState(lot(), [draw('d1', 8 * D, 4)], 9 * D)
  assert.deepEqual(readDraw({ volume: '', note: '' }, s).errors, ['Volume prélevé (L) : obligatoire.'])
  assert.deepEqual(readDraw({ volume: '1,5', note: '' }, s).errors, ['Volume prélevé : le fût ne contient que 1 L d’après le journal.'])
  assert.deepEqual(readDraw({ volume: '0,75', note: ' 3 bouteilles ' }, s).value, { type: 'recolte', volumeL: 0.75, text: '3 bouteilles' })
  assert.deepEqual(readDraw({ volume: '-1', note: '' }, s).errors, ['Volume prélevé (L) : nombre positif.'])
  assert.deepEqual(readRefill({ volume: '2', sugar: '140', tea: '', note: '' }).value, { type: 'nourrissage', volumeL: 2, sugarG: 140 })
  assert.deepEqual(readRefill({ volume: '2', sugar: 'x', tea: '0', note: '' }).errors, ['Sucre (g) : nombre positif.', 'Thé (g) : nombre positif.'])
})

test('réapprovisionnement : sucre et thé sortent du stock', () => {
  const items = [{ id: 's', name: 'Sucre', unit: 'g', use: 'sugarG', createdAt: 0 }, { id: 't', name: 'Thé', unit: 'g', use: 'teaG', createdAt: 0 }]
  let n = 0
  const moves = refillMoves(refill('r', 5, 2, { sugarG: 140, teaG: 10 }), items, () => `m${++n}`)
  assert.deepEqual(moves, [
    { id: 'm1', ingredientId: 's', at: 5, delta: -140, reason: 'lot', lotId: 'k', note: 'Réapprovisionnement' },
    { id: 'm2', ingredientId: 't', at: 5, delta: -10, reason: 'lot', lotId: 'k', note: 'Réapprovisionnement' },
  ])
  assert.deepEqual(refillMoves(refill('r', 5, 2), items, () => 'x'), [])
})

test('journal et fiches : libellés et résumé du continu', () => {
  assert.equal(describeEvent(draw('d', 0, 1.5)), '1,5 L prélevés')
  assert.equal(describeEvent({ ...refill('r', 0, 2, { sugarG: 140, teaG: 10 }), text: 'thé vert' }), '2 L de thé sucré ajoutés (sucre 140 g, thé 10 g) · thé vert')
  assert.equal(describeContinuous({ id: 'n', lotId: 'k', at: 0, type: 'note', text: 'x' }), null)
  const ev = [draw('d1', 8 * D, 2), refill('r1', 8 * D, 2)]
  assert.deepEqual(continuousRows(lot(), ev, 9 * D), [['Fermentation continue', 'pH à mesurer'], ['Volume dans le fût', '5 L'], ['Prélèvements', '1 (2 L au total)'], ['Réapprovisionnements', '1 (2 L au total)']])
  assert.ok(summaryRows(lot(), ev, 9 * D, 2.5).some(([k]) => k === 'Volume dans le fût'))
  const md = lotMarkdown({ lot: lot(), events: ev, now: 9 * D, q10: 2.5, fmt: t => `J${t / D}` })
  assert.ok(md.includes('- J8 · **Prélèvement** : 2 L prélevés\n'))
  assert.ok(md.includes('- **Durée cible** : en continu\n'))
})

test('recette de kombucha continu → lot continu', () => {
  const f = { ...formFrom('kombucha'), continuous: true }
  const r = readForm('kombucha', f)
  assert.equal(r.content.continuous, true)
  const { recipe, version } = createRecipe({ id: 'r', versionId: 'v', now: 0, culture: 'kombucha', name: 'Fût', content: r.content })
  assert.equal(lotFromRecipe(recipe, version, { id: 'x', now: 1, lots: [] }).continuous, true)
})

test('sauvegarde : prélèvements et réapprovisionnements conservés, valeurs invalides refusées', () => {
  const ev = [draw('d1', 8 * D, 2), refill('r1', 8 * D, 2, { sugarG: 140 })]
  const data = { lots: [lot()], events: ev, settings: DEFAULT_SETTINGS }
  const back = parseBackup(JSON.stringify(buildBackup(data, 0)))
  assert.deepEqual(back.events, ev)
  const bad = JSON.parse(JSON.stringify(buildBackup(data, 0)))
  bad.events[0].volumeL = 'deux'
  assert.throws(() => parseBackup(JSON.stringify(bad)), /Événement n° 1 : valeur de mesure invalide/)
})
