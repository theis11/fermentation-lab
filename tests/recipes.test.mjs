import { test } from 'node:test'
import assert from 'node:assert/strict'
import { changesFromPrevious, createRecipe, diffVersions, formFrom, formFromLot, latestVersion, lotFromRecipe, nextVersion, readForm, startable, versionStats, versionSummary } from '../src/recipes.ts'

const H = 3_600_000
const T0 = Date.UTC(2026, 11, 1, 9)

function kombucha() {
  const f = formFrom('kombucha')
  f.params = { volumeL: '2', teaG: '10', sugarG: '140' }
  const { content, errors } = readForm('kombucha', f)
  assert.deepEqual(errors, [])
  return createRecipe({ id: 'r1', versionId: 'v1', culture: 'kombucha', name: '  Kombucha classique ', now: T0, content })
}

test('formulaire : valeurs par défaut de la culture, durées en jours pour le kombucha', () => {
  const f = formFrom('kombucha')
  assert.equal(f.tempC, '24'); assert.equal(f.minDur, '7'); assert.equal(f.maxDur, '10')
  const y = formFrom('yogurt')
  assert.equal(y.minDur, '4'); assert.equal(y.maxDur, '8')
})

test('readForm : conversion, virgule décimale, erreurs claires', () => {
  const f = formFrom('kombucha')
  f.params = { volumeL: '1,5', sugarG: '' }
  f.minDur = '7,5'
  const r = readForm('kombucha', f)
  assert.deepEqual(r.errors, [])
  assert.equal(r.content.minHours, 180)
  assert.deepEqual(r.content.params, { volumeL: 1.5 })
  const bad = readForm('kombucha', { ...f, tempC: '', minDur: '9', maxDur: '8', params: { teaG: 'beaucoup' } })
  assert.deepEqual(bad.errors, ['Température : obligatoire.', 'La durée maximale doit être supérieure ou égale à la durée minimale.', 'Thé (g) : nombre invalide.'])
  assert.equal(bad.content, undefined)
  assert.match(readForm('yogurt', { ...formFrom('yogurt'), minDur: '0' }).errors[0], /entre 1 et 240/)
})

test('création : nom nettoyé, version 1, nom vide refusé', () => {
  const { recipe, version } = kombucha()
  assert.equal(recipe.name, 'Kombucha classique')
  assert.equal(version.n, 1)
  assert.equal(version.recipeId, 'r1')
  assert.throws(() => createRecipe({ id: 'x', versionId: 'y', culture: 'yogurt', name: ' ', now: T0, content: readForm('yogurt', formFrom('yogurt')).content }), /nom/)
})

test('versions : numérotation, version identique refusée, versions précédentes jamais modifiées', () => {
  const { version: v1 } = kombucha()
  const frozen = structuredClone(v1)
  const c2 = { ...v1, params: { ...v1.params, sugarG: 160 }, change: 'Plus sucré' }
  const v2 = nextVersion([v1], 'r1', { id: 'v2', now: T0 + 1, content: c2 })
  assert.equal(v2.n, 2)
  assert.equal(v2.change, 'Plus sucré')
  assert.deepEqual(v1, frozen)
  assert.throws(() => nextVersion([v1, v2], 'r1', { id: 'v3', now: T0 + 2, content: { ...c2, change: 'rien' } }), /Rien ne change par rapport à la version 2/)
  const v3 = nextVersion([v2, v1], 'r1', { id: 'v3', now: T0 + 2, content: { ...c2, steps: 'Filtrer avant mise en bouteille' } })
  assert.equal(v3.n, 3)
  assert.equal(latestVersion([v3, v1, v2], 'r1').id, 'v3')
  assert.deepEqual(changesFromPrevious([v1, v2, v3], v2), ['Sucre : 140 g → 160 g'])
  assert.deepEqual(changesFromPrevious([v1, v2, v3], v3), ['Déroulé modifié'])
  assert.deepEqual(changesFromPrevious([v1, v2, v3], v1), [])
})

test('diff lisible : quantités ajoutées, durées, température, continu', () => {
  const a = { tempC: 22, params: { volumeL: 1 }, minHours: 18, maxHours: 30 }
  const b = { tempC: 23.5, params: { volumeL: 1, grainsG: 50 }, minHours: 20, maxHours: 30, continuous: true }
  assert.deepEqual(diffVersions(a, b), ['Température : 22 °C → 23,5 °C', 'Grains : — → 50 g', 'Durée cible : 18 h à 30 h → 20 h à 30 h', 'Passe en fermentation continue'])
})

test('démarrage en un geste : lot complet, version tracée, numéro par recette', () => {
  const { recipe, version } = kombucha()
  const lot = lotFromRecipe(recipe, version, { id: 'L1', now: T0, lots: [] })
  assert.equal(lot.name, 'Kombucha classique n° 1')
  assert.equal(lot.startedAt, T0)
  assert.equal(lot.stage, 'f1')
  assert.deepEqual(lot.params, { volumeL: 2, teaG: 10, sugarG: 140 })
  assert.equal(lot.profile.minHours, 168)
  assert.equal(lot.profile.phMaxReady, 4.2, 'seuils de pH par défaut conservés')
  assert.equal(lot.recipeId, 'r1'); assert.equal(lot.recipeVersionId, 'v1')
  lot.params.sugarG = 1
  assert.equal(version.params.sugarG, 140, 'la version n’est pas partagée avec le lot')
  assert.equal(lotFromRecipe(recipe, version, { id: 'L2', now: T0, lots: [lot, { ...lot, id: 'x', recipeId: 'autre' }] }).name, 'Kombucha classique n° 2')
})

test('kéfir continu repris de la version', () => {
  const f = { ...formFrom('kefir'), continuous: true }
  const { recipe, version } = createRecipe({ id: 'k', versionId: 'kv', culture: 'kefir', name: 'Kéfir', now: T0, content: readForm('kefir', f).content })
  assert.equal(lotFromRecipe(recipe, version, { id: 'L', now: T0, lots: [] }).continuous, true)
  assert.equal(readForm('yogurt', { ...formFrom('yogurt'), continuous: true }).content.continuous, undefined)
})

test('recette depuis un lot : quantités et durées reprises, pas la note de pellicule', () => {
  const { recipe, version } = kombucha()
  const lot = lotFromRecipe(recipe, version, { id: 'L1', now: T0, lots: [] })
  lot.params.pellicleNote = 'fine'
  lot.tempC = 25
  const f = formFromLot(lot)
  assert.equal(f.tempC, '25'); assert.equal(f.minDur, '7'); assert.deepEqual(f.params, { volumeL: '2', teaG: '10', sugarG: '140' })
})

test('bilan par version : réussis, ratés, en cours, durée et pH médians', () => {
  const { recipe, version } = kombucha()
  const mk = (id, days, ph, extra = {}) => ({ ...lotFromRecipe(recipe, version, { id, now: T0, lots: [] }), archived: true, f1EndedAt: T0 + days * 24 * H, ...extra, _ph: ph })
  const lots = [mk('a', 7, 3.2), mk('b', 9, 3.0), mk('c', 8, 3.4), mk('d', 3, 4.5, { failed: true }), { ...mk('e', 0, null), archived: false, f1EndedAt: undefined }, { ...mk('z', 5, 3), recipeVersionId: 'autre' }]
  const ev = new Map(lots.map(l => [l.id, l._ph == null ? [] : [{ id: l.id + 'm', lotId: l.id, at: T0 + H, type: 'mesure', ph: 5 }, { id: l.id + 'n', lotId: l.id, at: T0 + 2 * H, type: 'mesure', ph: l._ph }]]))
  assert.deepEqual(versionStats('v1', lots, ev), { lots: 5, active: 1, done: 3, failed: 1, medianH: 8 * 24, medianPh: 3.2 })
  assert.deepEqual(versionStats('v9', lots, ev), { lots: 0, active: 0, done: 0, failed: 0, medianH: null, medianPh: null })
})

test('recettes proposées : retirées exclues, filtre par culture, les plus utilisées d’abord', () => {
  const a = kombucha()
  const b = createRecipe({ id: 'r2', versionId: 'w1', culture: 'kombucha', name: 'Abricot', now: T0, content: a.version })
  const c = createRecipe({ id: 'r3', versionId: 'x1', culture: 'yogurt', name: 'Yaourt', now: T0, content: readForm('yogurt', formFrom('yogurt')).content })
  const gone = { ...createRecipe({ id: 'r4', versionId: 'y1', culture: 'kombucha', name: 'Vieux', now: T0, content: a.version }).recipe, archived: true }
  const versions = [a.version, b.version, c.version]
  const lots = [{ recipeId: 'r1' }, { recipeId: 'r1' }]
  assert.deepEqual(startable([b.recipe, a.recipe, c.recipe, gone], versions, lots).map(x => x.recipe.id), ['r1', 'r2', 'r3'])
  assert.deepEqual(startable([b.recipe, a.recipe, c.recipe, gone], versions, [], 'kombucha').map(x => x.recipe.id), ['r2', 'r1'])
})

test('résumé d’une version', () => {
  const { version } = kombucha()
  assert.equal(versionSummary('kombucha', version), '2 L · thé 10 g · sucre 140 g · 24 °C · 7 à 10 j')
  assert.equal(versionSummary('kefir', { tempC: 22, params: {}, minHours: 24, maxHours: 24, continuous: true }), '22 °C · continu')
  assert.equal(versionSummary('yogurt', { tempC: 42, params: { volumeL: 1 }, minHours: 4, maxHours: 6 }), '1 L · 42 °C · 4 à 6 h')
})
