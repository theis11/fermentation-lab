import { test } from 'node:test'
import assert from 'node:assert/strict'
import { consumption, consumptionText, fmtQty, inventoryMove, level, quantity, readIngredientForm, readQty, shoppingList, shoppingText } from '../src/stock.ts'
import { newLot } from '../src/lots.ts'

const T = Date.UTC(2026, 11, 18, 9)
const tea = { id: 'the', name: 'Thé noir', unit: 'g', use: 'teaG', minQty: 50, packSize: 100, createdAt: T }
const sugar = { id: 'sucre', name: 'Sucre', unit: 'g', use: 'sugarG', minQty: 500, packSize: 1000, createdAt: T }
const bottles = { id: 'bout', name: 'Bouteilles', unit: 'pièce', minQty: 4, createdAt: T }
const items = [tea, sugar, bottles]
const mv = (id, ingredientId, delta, reason = 'achat') => ({ id, ingredientId, at: T, delta, reason })
const moves = [mv('1', 'the', 100), mv('2', 'sucre', 1000), mv('3', 'sucre', -140, 'lot'), mv('4', 'bout', 6)]
let n = 0
const newId = () => `m${++n}`

test('quantité = somme des mouvements, niveaux', () => {
  assert.equal(quantity('sucre', moves), 860)
  assert.equal(quantity('inconnu', moves), 0)
  assert.equal(level(sugar, 860), 'ok')
  assert.equal(level(sugar, 499), 'bas')
  assert.equal(level(sugar, 0), 'epuise')
  assert.equal(level(sugar, -20), 'epuise')
  assert.equal(level({ ...bottles, minQty: undefined }, 1), 'ok')
})

test('affichage des quantités', () => {
  assert.equal(fmtQty(1500, 'g'), '1,5 kg')
  assert.equal(fmtQty(750, 'g'), '750 g')
  assert.equal(fmtQty(2000, 'mL'), '2 L')
  assert.equal(fmtQty(1, 'pièce'), '1 pièce')
  assert.equal(fmtQty(3, 'pièce'), '3 pièces')
  assert.equal(fmtQty(-140, 'g'), '-140 g')
})

test('formulaire d’ingrédient : unité liée à l’usage, usage et nom uniques', () => {
  const f = { name: ' Sucre blond ', unit: 'g', use: '', minQty: '500', packSize: '1000', initialQty: '1 200' }
  assert.deepEqual(readIngredientForm({ ...f, initialQty: '1200' }, items).value, { name: 'Sucre blond', unit: 'g', minQty: 500, packSize: 1000 })
  assert.equal(readIngredientForm({ ...f, initialQty: '1200,5' }, items).initialQty, 1200.5)
  assert.deepEqual(readIngredientForm({ ...f, use: 'sugarG', initialQty: '' }, items).errors, ['« Sucre » sert déjà pour : sucre des lots (kombucha, kéfir d’eau).'])
  assert.deepEqual(readIngredientForm({ ...f, use: 'sugarG', initialQty: '' }, items, 'sucre').errors, [])
  assert.deepEqual(readIngredientForm({ ...f, name: 'sucre', initialQty: '' }, items).errors, ['« sucre » existe déjà dans le stock.'])
  assert.deepEqual(readIngredientForm({ ...f, name: 'Lait', unit: 'g', use: 'milkMl', initialQty: '' }, items).errors, ['Lait des lots de kéfir : unité attendue « mL ».'])
  assert.deepEqual(readIngredientForm({ ...f, name: '', packSize: '0', initialQty: '' }, items).errors, ['Donne un nom à l’ingrédient.', 'Contenance d’un paquet : nombre invalide.'])
  // Un ingrédient retiré libère son nom et son usage.
  assert.deepEqual(readIngredientForm({ ...f, use: 'sugarG', name: 'Sucre', initialQty: '' }, [tea, { ...sugar, archived: true }]).errors, [])
  assert.deepEqual(readQty(''), { error: 'Quantité : obligatoire.' })
  assert.deepEqual(readQty('2,5'), { value: 2.5 })
})

test('inventaire : écart enregistré comme mouvement, rien si identique', () => {
  const m = inventoryMove(sugar, moves, 800, { id: 'inv', at: T + 1 })
  assert.deepEqual(m, { id: 'inv', ingredientId: 'sucre', at: T + 1, delta: -60, reason: 'inventaire', note: 'Compté : 800 g' })
  assert.equal(quantity('sucre', [...moves, m]), 800)
  assert.equal(inventoryMove(sugar, moves, 860, { id: 'x', at: T }), null)
})

test('démarrage d’un lot : sorties de stock pour les quantités reliées', () => {
  const lot = newLot({ id: 'L', culture: 'kombucha', name: 'K', startedAt: T, tempC: 24, params: { volumeL: 2, teaG: 10, sugarG: 140, scobyG: 200 } })
  const out = consumption(lot, items, newId)
  assert.deepEqual(out.map(m => [m.ingredientId, m.delta, m.reason, m.lotId, m.at]), [['the', -10, 'lot', 'L', T], ['sucre', -140, 'lot', 'L', T]])
  assert.equal(consumptionText(out, items), 'Stock : −10 g Thé noir, −140 g Sucre.')
  // Pas d'ingrédient relié, ingrédient retiré ou quantité absente : rien.
  assert.deepEqual(consumption(lot, [bottles, { ...tea, archived: true }], newId), [])
  const kefir = newLot({ id: 'K', culture: 'kefir', name: 'K', startedAt: T, tempC: 22, params: { grainsG: 20 } })
  assert.deepEqual(consumption(kefir, items, newId), [])
  assert.equal(consumptionText([], items), '')
})

const recipe = { id: 'r', culture: 'kombucha', name: 'Classique', createdAt: T }
const versions = [
  { id: 'v1', recipeId: 'r', n: 1, createdAt: T, tempC: 24, params: { teaG: 10, sugarG: 140 }, minHours: 168, maxHours: 240 },
  { id: 'v2', recipeId: 'r', n: 2, createdAt: T, tempC: 24, params: { teaG: 20, sugarG: 160, volumeL: 2 }, minHours: 168, maxHours: 240 },
]

test('liste de courses : seuil d’alerte seul', () => {
  const low = [mv('a', 'the', 30), mv('b', 'sucre', 2000), mv('c', 'bout', 2)]
  const { lines } = shoppingList(items, low, [], [recipe], versions)
  assert.deepEqual(lines.map(l => [l.name, l.have, l.need, l.packs, l.reasons]), [['Bouteilles', 2, 2, undefined, ['seuil']], ['Thé noir', 30, 20, 1, ['seuil']]])
})

test('liste de courses : lots prévus avec la dernière version de la recette', () => {
  const stock = [mv('a', 'the', 100), mv('b', 'sucre', 600), mv('c', 'bout', 10)]
  const { lines, unlinked } = shoppingList(items, stock, [{ recipeId: 'r', count: 3 }], [recipe], versions)
  // Thé : 3 × 20 = 60 prévus, 100 en stock → 40 restants, sous le seuil de 50 → 10 g à acheter.
  // Sucre : 3 × 160 = 480 prévus, 600 en stock → 120 restants < 500 → 380 g, soit 1 paquet de 1 kg.
  assert.deepEqual(lines.map(l => [l.name, l.planned, l.need, l.packs, l.reasons]), [['Sucre', 480, 380, 1, ['seuil']], ['Thé noir', 60, 10, 1, ['seuil']]])
  assert.deepEqual(unlinked, [])
  const short = shoppingList(items, [mv('b', 'sucre', 100)], [{ recipeId: 'r', count: 2 }], [recipe], versions).lines.find(l => l.name === 'Sucre')
  assert.deepEqual([short.planned, short.need, short.packs, short.reasons], [320, 720, 1, ['seuil', 'prevu']])
  // Recette inconnue ou nombre nul : ignorés ; quantité de recette sans ingrédient relié : signalée.
  assert.deepEqual(shoppingList([bottles], [mv('c', 'bout', 10)], [{ recipeId: 'r', count: 1 }, { recipeId: 'zz', count: 4 }, { recipeId: 'r', count: 0 }], [recipe], versions).unlinked, ['Thé des lots de kombucha', 'Sucre des lots (kombucha, kéfir d’eau)'])
})

test('texte à partager : paquets, lignes libres non cochées', () => {
  const { lines } = shoppingList(items, [mv('a', 'the', 30), mv('b', 'sucre', 2000), mv('c', 'bout', 2)], [], [recipe], versions)
  const extra = [{ id: 'x', text: 'Étiquettes', createdAt: T }, { id: 'y', text: 'Entonnoir', createdAt: T, done: true }]
  assert.equal(shoppingText(lines, extra, items), 'Courses Fermentation Lab\n\n- Bouteilles : 2 pièces\n- Thé noir : 1 paquet de 100 g\n- Étiquettes')
  assert.equal(shoppingText([], [], items), 'Courses Fermentation Lab\n\n(rien à acheter)')
})
