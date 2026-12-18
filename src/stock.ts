// Stock d'ingrédients et liste de courses : fonctions pures.
// La quantité d'un ingrédient est la somme de ses mouvements (ajout seul) : aucun chiffre n'est écrasé.
import { parseNumber } from './lots.ts'
import type { Ingredient, IngredientUse, Lot, Recipe, RecipeVersion, ShoppingItem, StockMove, StockUnit } from './types.ts'

export const USE_LABEL: Record<IngredientUse, { label: string; unit: StockUnit }> = {
  teaG: { label: 'Thé des lots de kombucha', unit: 'g' },
  sugarG: { label: 'Sucre des lots (kombucha, kéfir d’eau)', unit: 'g' },
  milkMl: { label: 'Lait des lots de kéfir', unit: 'mL' },
}

export const UNITS: StockUnit[] = ['g', 'mL', 'pièce']

const round = (n: number) => Math.round(n * 100) / 100
const fr = (n: number) => String(round(n)).replace('.', ',')

/** « 1,5 kg », « 750 g », « 2 L », « 3 pièces ». */
export function fmtQty(q: number, unit: StockUnit): string {
  const a = Math.abs(q)
  if (unit === 'g' && a >= 1000) return `${fr(q / 1000)} kg`
  if (unit === 'mL' && a >= 1000) return `${fr(q / 1000)} L`
  if (unit === 'pièce') return `${fr(q)} pièce${a > 1 ? 's' : ''}`
  return `${fr(q)} ${unit}`
}

export function quantity(ingredientId: string, moves: StockMove[]): number {
  return round(moves.reduce((s, m) => (m.ingredientId === ingredientId ? s + m.delta : s), 0))
}

export type Level = 'ok' | 'bas' | 'epuise'

export function level(item: Ingredient, qty: number): Level {
  if (qty <= 0) return 'epuise'
  if (item.minQty != null && qty < item.minQty) return 'bas'
  return 'ok'
}

export const LEVEL_LABEL: Record<Level, string> = { ok: 'OK', bas: 'Stock bas', epuise: 'Épuisé' }

/** Formulaire d'un ingrédient. */
export interface IngredientForm { name: string; unit: StockUnit; use: IngredientUse | ''; minQty: string; packSize: string; initialQty: string }

export function readIngredientForm(f: IngredientForm, others: Ingredient[], selfId?: string): { value?: Omit<Ingredient, 'id' | 'createdAt'>; initialQty?: number; errors: string[] } {
  const errors: string[] = []
  const name = f.name.trim()
  if (!name) errors.push('Donne un nom à l’ingrédient.')
  else if (others.some(o => o.id !== selfId && !o.archived && o.name.trim().toLocaleLowerCase('fr') === name.toLocaleLowerCase('fr'))) errors.push(`« ${name} » existe déjà dans le stock.`)
  if (f.use) {
    if (USE_LABEL[f.use].unit !== f.unit) errors.push(`${USE_LABEL[f.use].label} : unité attendue « ${USE_LABEL[f.use].unit} ».`)
    const taken = others.find(o => o.id !== selfId && !o.archived && o.use === f.use)
    if (taken) errors.push(`« ${taken.name} » sert déjà pour : ${USE_LABEL[f.use].label.toLocaleLowerCase('fr')}.`)
  }
  const num = (s: string, label: string, positive: boolean) => {
    const v = parseNumber(s)
    if (v === undefined) return undefined
    if (Number.isNaN(v) || v < 0 || (positive && v === 0) || v > 1_000_000) { errors.push(`${label} : nombre invalide.`); return undefined }
    return v
  }
  const minQty = num(f.minQty, 'Seuil d’alerte', false)
  const packSize = num(f.packSize, 'Contenance d’un paquet', true)
  const initialQty = num(f.initialQty, 'Quantité en stock', false)
  if (errors.length) return { errors }
  const value: Omit<Ingredient, 'id' | 'createdAt'> = { name, unit: f.unit }
  if (f.use) value.use = f.use
  if (minQty != null) value.minQty = minQty
  if (packSize != null) value.packSize = packSize
  return { value, initialQty, errors }
}

/** Quantité saisie pour un achat, une perte ou un inventaire. */
export function readQty(s: string, label = 'Quantité'): { value?: number; error?: string } {
  const v = parseNumber(s)
  if (v === undefined) return { error: `${label} : obligatoire.` }
  if (Number.isNaN(v) || v < 0 || v > 1_000_000) return { error: `${label} : nombre invalide.` }
  return { value: v }
}

/** Inventaire : mouvement qui ramène la quantité calculée à la quantité comptée (aucun si identique). */
export function inventoryMove(item: Ingredient, moves: StockMove[], counted: number, input: { id: string; at: number }): StockMove | null {
  const delta = round(counted - quantity(item.id, moves))
  if (delta === 0) return null
  return { id: input.id, ingredientId: item.id, at: input.at, delta, reason: 'inventaire', note: `Compté : ${fmtQty(counted, item.unit)}` }
}

/** Ingrédient actif servant à un usage de recette. */
export const ingredientFor = (items: Ingredient[], use: IngredientUse) => items.find(i => !i.archived && i.use === use)

/** Sorties de stock au démarrage d'un lot : une par quantité du lot reliée à un ingrédient. */
export function consumption(lot: Lot, items: Ingredient[], newId: () => string): StockMove[] {
  const out: StockMove[] = []
  for (const use of Object.keys(USE_LABEL) as IngredientUse[]) {
    const q = lot.params[use]
    const item = ingredientFor(items, use)
    if (q == null || q <= 0 || !item) continue
    out.push({ id: newId(), ingredientId: item.id, at: lot.startedAt, delta: -q, reason: 'lot', lotId: lot.id })
  }
  return out
}

/** Résumé d'une consommation : « Stock : −10 g Thé noir, −140 g Sucre ». */
export function consumptionText(moves: StockMove[], items: Ingredient[]): string {
  const parts = moves.map(m => { const i = items.find(x => x.id === m.ingredientId); return i ? `−${fmtQty(-m.delta, i.unit)} ${i.name}` : null }).filter(Boolean)
  return parts.length ? `Stock : ${parts.join(', ')}.` : ''
}

/** Lots prévus pour la liste de courses : recette et nombre de lots. */
export interface PlanEntry { recipeId: string; count: number }

export interface ShoppingLine {
  ingredientId: string
  name: string
  unit: StockUnit
  /** En stock maintenant. */
  have: number
  /** Besoin des lots prévus. */
  planned: number
  /** Quantité à acheter (avant arrondi au paquet). */
  need: number
  /** Nombre de paquets si la contenance est connue. */
  packs?: number
  reasons: ('seuil' | 'prevu')[]
}

/**
 * Liste de courses calculée : pour chaque ingrédient, il faut couvrir les lots prévus
 * et rester au-dessus du seuil d'alerte. Les quantités viennent de la dernière version de chaque recette.
 */
export function shoppingList(items: Ingredient[], moves: StockMove[], plan: PlanEntry[], recipes: Recipe[], versions: RecipeVersion[]): { lines: ShoppingLine[]; unlinked: string[] } {
  const planned = new Map<string, number>()
  const unlinked = new Set<string>()
  for (const p of plan) {
    if (!(p.count > 0)) continue
    const r = recipes.find(x => x.id === p.recipeId)
    const v = versions.filter(x => x.recipeId === p.recipeId).sort((a, b) => b.n - a.n)[0]
    if (!r || !v) continue
    for (const use of Object.keys(USE_LABEL) as IngredientUse[]) {
      const q = v.params[use]
      if (q == null || q <= 0) continue
      const item = ingredientFor(items, use)
      if (!item) { unlinked.add(USE_LABEL[use].label); continue }
      planned.set(item.id, (planned.get(item.id) ?? 0) + q * p.count)
    }
  }
  const lines: ShoppingLine[] = []
  for (const item of items) {
    if (item.archived) continue
    const have = quantity(item.id, moves)
    const pl = round(planned.get(item.id) ?? 0)
    const target = pl + (item.minQty ?? 0)
    const need = round(target - have)
    const reasons: ShoppingLine['reasons'] = []
    if (item.minQty != null && have - pl < item.minQty) reasons.push('seuil')
    if (pl > 0 && have < pl) reasons.push('prevu')
    if (need <= 0 || !reasons.length) continue
    const line: ShoppingLine = { ingredientId: item.id, name: item.name, unit: item.unit, have, planned: pl, need, reasons }
    if (item.packSize) line.packs = Math.ceil(need / item.packSize)
    lines.push(line)
  }
  lines.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  return { lines, unlinked: [...unlinked] }
}

/** Texte à partager (messagerie, notes) : lignes calculées puis lignes libres non cochées. */
export function shoppingText(lines: ShoppingLine[], extra: ShoppingItem[], items: Ingredient[]): string {
  const out = ['Courses Fermentation Lab', '']
  for (const l of lines) {
    const it = items.find(i => i.id === l.ingredientId)
    const qty = l.packs != null && it?.packSize ? `${l.packs} paquet${l.packs > 1 ? 's' : ''} de ${fmtQty(it.packSize, l.unit)}` : fmtQty(l.need, l.unit)
    out.push(`- ${l.name} : ${qty}`)
  }
  for (const e of extra.filter(x => !x.done)) out.push(`- ${e.text}`)
  if (out.length === 2) out.push('(rien à acheter)')
  return out.join('\n')
}

export const REASON_LABEL: Record<StockMove['reason'], string> = { achat: 'Achat', lot: 'Lot', inventaire: 'Inventaire', perte: 'Perte' }
