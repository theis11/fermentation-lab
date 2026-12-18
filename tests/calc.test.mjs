import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  RECIPES, VOLUME_PRESETS, ingredients, kitchen, fraction, parseDecimal, checkVolume,
  secondFermentation, checkF2, F2_DEFAULTS, BOTTLE_PRESETS,
} from '../src/calc.ts'
import { SOURCES } from '../src/sources.ts'

const get = (lines, key) => lines.find(l => l.key === key)

test('kombucha de 1 à 4 L : proportionnel, eau = volume moins le kombucha de départ', () => {
  assert.deepEqual([...VOLUME_PRESETS], [1, 2, 3, 4])
  for (const v of VOLUME_PRESETS) {
    const l = ingredients('kombucha', v)
    assert.equal(get(l, 'tea').amount, 10 * v)
    assert.equal(get(l, 'sugar').amount, 70 * v)
    assert.equal(get(l, 'starter').amount, 100 * v)
    assert.equal(get(l, 'water').amount, 900 * v)
    assert.equal(get(l, 'water').amount + get(l, 'starter').amount, v * 1000)
  }
})

test('volume libre et ratios modifiés', () => {
  const l = ingredients('kombucha', 2.5, { sugar: 50, starter: 20 })
  assert.equal(get(l, 'sugar').amount, 125)
  assert.equal(get(l, 'starter').amount, 500)
  assert.equal(get(l, 'water').amount, 2000)
  assert.equal(get(ingredients('kefir', 0.75), 'grains').amount, 37.5)
  assert.equal(get(ingredients('kefir', 0.75), 'milk').amount, 750)
  assert.equal(get(ingredients('yogurt', 1.5), 'yogurt').amount, 187.5)
})

test('kombucha de départ à 100 % : pas d’eau négative', () => {
  assert.equal(get(ingredients('kombucha', 1, { starter: 100 }), 'water').amount, 0)
})

test('chaque ratio par défaut a une note, et ses sources existent', () => {
  for (const c of Object.keys(RECIPES)) for (const r of RECIPES[c]) {
    assert.ok(r.note.length > 10, r.key)
    assert.ok(r.perL >= r.min && r.perL <= r.max, r.key)
    for (const s of r.sources ?? []) assert.ok(SOURCES[s], s)
    if (!r.sources) assert.match(r.note, /non sourcée/, r.key)
  }
})

test('mesures de cuisine', () => {
  assert.equal(fraction(1.5), '1 ½')
  assert.equal(fraction(0.25), '¼')
  assert.equal(fraction(2.1), '2')
  assert.equal(fraction(0.8), '¾')
  assert.equal(kitchen('water', 1000), '≈ 4 tasses de 250 mL')
  assert.equal(kitchen('water', 300), '≈ 1 ¼ tasse de 250 mL')
  assert.equal(kitchen('starter', 30), '≈ 2 c. à soupe')
  assert.equal(kitchen('sugar', 70), '≈ 6 c. à soupe')
  assert.equal(kitchen('sugar', 140), '≈ ¾ tasse')
  assert.equal(kitchen('sugar', 280), '≈ 1 ½ tasse')
  assert.equal(kitchen('sugar', 4), '≈ 1 c. à café')
  assert.equal(kitchen('tea', 10), '≈ 5 c. à café ou 5 sachets de 2 g')
  assert.equal(kitchen('yogurt', 250), '≈ 2 pots de 125 g')
  assert.equal(kitchen('grains', 50), '≈ 3 ½ c. à soupe')
  assert.equal(kitchen('sugar', 0), '—')
})

test('saisie décimale et volume', () => {
  assert.equal(parseDecimal('1,5'), 1.5)
  assert.equal(parseDecimal(' 2 '), 2)
  assert.ok(Number.isNaN(parseDecimal('1,5 L')))
  assert.ok(Number.isNaN(parseDecimal('')))
  assert.equal(checkVolume(2), null)
  assert.match(checkVolume(0), /positif/)
  assert.match(checkVolume(60), /50 L au plus/)
})

test('seconde fermentation : bouteilles, jus et sucre par bouteille', () => {
  const r = secondFermentation(F2_DEFAULTS) // 1 L, bouteilles de 500 mL remplies à 90 %, 10 % de jus
  assert.equal(r.perBottle.liquidMl, 450)
  assert.equal(r.perBottle.juiceMl, 45)
  assert.equal(r.perBottle.kombuchaMl, 405)
  assert.equal(r.full, 2)
  assert.equal(r.partialKombuchaMl, 190)
  assert.equal(r.perBottle.sugarG, 3.6) // 8 g/L × 0,45 L
  assert.equal(r.perBottle.juiceSugarG, 4.5) // 10 g/100 mL × 45 mL
  assert.equal(r.perBottle.totalSugarG, 8.1)
  assert.equal(r.totalSugarPerL, 18) // 8 + 10 % × 100 g/L
  assert.equal(r.sugarTotalG, 7.2)
  assert.equal(r.juiceTotalMl, 90)
})

test('seconde fermentation : division exacte, sans jus ni sucre', () => {
  const r = secondFermentation({ ...F2_DEFAULTS, volumeL: 2, bottleMl: 500, fillPct: 100, juicePct: 0, sugarPerL: 0 })
  assert.equal(r.full, 4)
  assert.equal(r.partialKombuchaMl, 0)
  assert.equal(r.perBottle.totalSugarG, 0)
  assert.equal(r.totalSugarPerL, 0)
  const third = secondFermentation({ ...F2_DEFAULTS, volumeL: 1, bottleMl: 333.3333333333333, fillPct: 100, juicePct: 0 })
  assert.equal(third.full, 3)
  assert.deepEqual([...BOTTLE_PRESETS], [250, 330, 500, 750, 1000])
})

test('seconde fermentation : contrôles de saisie', () => {
  assert.deepEqual(checkF2(F2_DEFAULTS), [])
  const e = checkF2({ ...F2_DEFAULTS, volumeL: 0, bottleMl: 50, fillPct: 120, juicePct: 80, juiceSugarPer100: -1, sugarPerL: 99 })
  assert.equal(e.length, 6)
})
