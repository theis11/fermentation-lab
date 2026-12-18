import test from 'node:test'
import assert from 'node:assert/strict'
import { CULTURES, PROFILES } from '../src/profiles.ts'
import { newLot, moveToStage } from '../src/lots.ts'
import { computeStatus } from '../src/status.ts'
import { bandOf, divergences, appThresholds } from '../src/phguide.ts'
import { STOCK_FOR, STOCK_LABEL } from '../src/hotel.ts'
import { RECIPES, BASE } from '../src/calc.ts'
import { createRecipe, lotFromRecipe, PARAM_FIELDS } from '../src/recipes.ts'
import { consumption } from '../src/stock.ts'
import { buildBackup, parseBackup } from '../src/backup.ts'
import { DEFAULT_SETTINGS } from '../src/settings.ts'

const H = 3_600_000
const lot = (extra = {}) => newLot({ id: 'w', culture: 'waterKefir', name: 'Kéfir d’eau citron', startedAt: 0, tempC: 22, params: { volumeL: 1, grainsG: 100, sugarG: 60 }, ...extra })

test('kéfir d’eau : profil par défaut 24 à 72 h à 22 °C, sans seuil de pH', () => {
  assert.deepEqual(PROFILES.waterKefir, { minHours: 24, maxHours: 72, phMaxReady: null, phTooAcid: null, refTempC: 22 })
  assert.equal(CULTURES.waterKefir.label, 'Kéfir d’eau')
  assert.equal(CULTURES.waterKefir.color, 'var(--water-kefir)')
  // Le lot copie le profil : le modifier ne change pas les valeurs par défaut.
  assert.deepEqual(lot().profile, PROFILES.waterKefir)
  assert.notEqual(lot().profile, PROFILES.waterKefir)
})

test('kéfir d’eau : états du lot, aucune alerte de pH par défaut', () => {
  const l = lot()
  assert.equal(computeStatus(l, [], 10 * H).label, 'Première fermentation')
  assert.equal(computeStatus(l, [], 30 * H).label, 'À filtrer')
  assert.equal(computeStatus(l, [], 80 * H).key, 'late')
  const ev = [{ id: 'm', lotId: 'w', at: 30 * H, type: 'mesure', ph: 5.5 }, { id: 'n', lotId: 'w', at: 31 * H, type: 'mesure', ph: 2.1 }]
  assert.deepEqual(computeStatus(l, ev, 32 * H).flags, [])
  const f2 = moveToStage(l, 'f2', 40 * H)
  assert.equal(computeStatus(f2, [], 41 * H).label, 'Seconde fermentation')
})

test('kéfir d’eau : guide pH sourcé, sans seuil de l’application, avec mise en garde', () => {
  assert.equal(bandOf('waterKefir', 3.45).tone, 'ok')
  assert.equal(bandOf('waterKefir', 4.26).tone, 'ok')
  assert.equal(bandOf('waterKefir', 4.5).tone, 'neutral')
  assert.equal(bandOf('waterKefir', 3.0).tone, 'neutral')
  assert.deepEqual(appThresholds('waterKefir'), [])
  assert.match(divergences('waterKefir')[0], /pas de seuil de pH de sécurité/)
})

test('kéfir d’eau : grains de l’hôtel, calculateur, recette', () => {
  assert.equal(STOCK_FOR.waterKefir, 'grains-kefir-eau')
  assert.equal(STOCK_LABEL['grains-kefir-eau'], 'Grains de kéfir d’eau')
  assert.deepEqual(RECIPES.waterKefir.map(r => [r.key, r.perL]), [['grains', 100], ['sugar', 60]])
  assert.equal(BASE.waterKefir.label, 'Eau')
  assert.deepEqual(PARAM_FIELDS.waterKefir, ['volumeL', 'grainsG', 'sugarG'])
  const { recipe, version } = createRecipe({ id: 'r', versionId: 'v', now: 0, culture: 'waterKefir', name: 'Citron', content: { tempC: 22, params: { volumeL: 1, sugarG: 60, grainsG: 100 }, minHours: 24, maxHours: 48 } })
  const l = lotFromRecipe(recipe, version, { id: 'x', now: 5, lots: [] })
  assert.equal(l.culture, 'waterKefir')
  assert.deepEqual(l.params, { volumeL: 1, sugarG: 60, grainsG: 100 })
  assert.equal(l.profile.maxHours, 48)
})

test('kéfir d’eau : le sucre du lot sort du stock', () => {
  const sugar = { id: 's', name: 'Sucre', unit: 'g', use: 'sugarG', createdAt: 0 }
  const out = consumption(lot(), [sugar], () => 'm')
  assert.deepEqual(out, [{ id: 'm', ingredientId: 's', at: 0, delta: -60, reason: 'lot', lotId: 'w' }])
})

test('kéfir d’eau : sauvegarde et restauration ; culture inconnue toujours refusée', () => {
  const data = { lots: [lot()], events: [], settings: DEFAULT_SETTINGS, cultures: [{ id: 'g', type: 'grains-kefir-eau', name: 'Grains', createdAt: 0 }], cultureEvents: [] }
  const back = parseBackup(JSON.stringify(buildBackup(data, 0)))
  assert.equal(back.lots[0].culture, 'waterKefir')
  assert.equal(back.cultures[0].type, 'grains-kefir-eau')
  const bad = JSON.parse(JSON.stringify(buildBackup(data, 0)))
  bad.lots[0].culture = 'kvas'
  assert.throws(() => parseBackup(JSON.stringify(bad)), /culture/i)
})
