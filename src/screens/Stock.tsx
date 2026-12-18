import { useState } from 'react'
import { Package, Plus, Share2, ShoppingCart, Trash2 } from 'lucide-react'
import { Back, Empty } from '../ui.tsx'
import { fmtDate } from '../format.ts'
import { fmtQty, level, LEVEL_LABEL, quantity, readIngredientForm, readQty, REASON_LABEL, shoppingList, UNITS, USE_LABEL, type IngredientForm, type PlanEntry, type ShoppingLine } from '../stock.ts'
import { startable } from '../recipes.ts'
import type { Ingredient, IngredientUse, Lot, Recipe, RecipeVersion, ShoppingItem, StockMove, StockMoveReason, StockUnit } from '../types.ts'

const EMPTY_FORM: IngredientForm = { name: '', unit: 'g', use: '', minQty: '', packSize: '', initialQty: '' }
const pillClass = { ok: 'ok', bas: 'danger', epuise: 'danger' } as const

function Errors({ list }: { list: string[] }) {
  return list.length > 0 ? <div role="alert"><ul className="errors">{list.map(e => <li key={e}>{e}</li>)}</ul></div> : null
}

/** Formulaire d'ajout ou de modification d'un ingrédient. */
function IngredientEditor({ item, items, onSave, onCancel }: {
  item?: Ingredient; items: Ingredient[]
  onSave: (value: Omit<Ingredient, 'id' | 'createdAt'>, initialQty?: number) => Promise<void>; onCancel: () => void
}) {
  const [f, setF] = useState<IngredientForm>(item
    ? { name: item.name, unit: item.unit, use: item.use ?? '', minQty: item.minQty != null ? String(item.minQty).replace('.', ',') : '', packSize: item.packSize != null ? String(item.packSize).replace('.', ',') : '', initialQty: '' }
    : EMPTY_FORM)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const r = readIngredientForm(f, items, item?.id)
    setErrors(r.errors)
    if (!r.value) return
    setBusy(true)
    try { await onSave(r.value, r.initialQty) } finally { setBusy(false) }
  }
  const setUse = (use: IngredientUse | '') => setF({ ...f, use, unit: use ? USE_LABEL[use].unit : f.unit })
  return (
    <div className="card stock-form">
      <h2>{item ? 'Modifier l’ingrédient' : 'Nouvel ingrédient'}</h2>
      <label className="field">Nom<input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="ex. : Thé noir, Sucre blond, Lait entier" /></label>
      <label className="field">Utilisé pour
        <select value={f.use} onChange={e => setUse(e.target.value as IngredientUse | '')}>
          <option value="">Rien d’automatique</option>
          {(Object.keys(USE_LABEL) as IngredientUse[]).map(k => <option key={k} value={k}>{USE_LABEL[k].label}</option>)}
        </select>
      </label>
      <p className="meta">Relié à un usage, l’ingrédient est décompté au démarrage de chaque lot qui indique cette quantité.</p>
      <label className="field">Unité
        <select value={f.unit} disabled={!!f.use} onChange={e => setF({ ...f, unit: e.target.value as StockUnit })}>
          {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
        </select>
      </label>
      <div className="two">
        <label className="field">Seuil d’alerte ({f.unit})<input inputMode="decimal" value={f.minQty} onChange={e => setF({ ...f, minQty: e.target.value })} placeholder="facultatif" /></label>
        <label className="field">Contenance d’un paquet ({f.unit})<input inputMode="decimal" value={f.packSize} onChange={e => setF({ ...f, packSize: e.target.value })} placeholder="facultatif" /></label>
      </div>
      {!item && <label className="field">Quantité en stock ({f.unit})<input inputMode="decimal" value={f.initialQty} onChange={e => setF({ ...f, initialQty: e.target.value })} placeholder="0" /></label>}
      <Errors list={errors} />
      <div className="btns"><div className="two">
        <button onClick={save} disabled={busy}>{item ? 'Enregistrer' : 'Ajouter'}</button>
        <button className="ghost" onClick={onCancel}>Annuler</button>
      </div></div>
    </div>
  )
}

function IngredientRow({ item, qty, onOpen }: { item: Ingredient; qty: number; onOpen: () => void }) {
  const lv = level(item, qty)
  return (
    <button className="card stock-row" onClick={onOpen}>
      <span className="grow">
        <span className="t">{item.name}</span>
        <span className="s">{fmtQty(qty, item.unit)}{item.minQty != null ? ` · seuil ${fmtQty(item.minQty, item.unit)}` : ''}{item.use ? ` · ${USE_LABEL[item.use].label.toLocaleLowerCase('fr')}` : ''}</span>
      </span>
      <span className={`pill ${pillClass[lv]}`}>{LEVEL_LABEL[lv]}</span>
    </button>
  )
}

/** Écran Stock : ingrédients, quantité calculée et niveau. */
export function Stock({ items, moves, back, open, onShopping, onAdd }: {
  items: Ingredient[]; moves: StockMove[]; back: () => void; open: (id: string) => void; onShopping: () => void
  onAdd: (value: Omit<Ingredient, 'id' | 'createdAt'>, initialQty?: number) => Promise<boolean>
}) {
  const [adding, setAdding] = useState(false)
  const active = items.filter(i => !i.archived).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  const retired = items.filter(i => i.archived).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  return (
    <>
      <Back onClick={back} />
      <div className="head">
        <h1 style={{ fontSize: '1.5rem' }}>Stock</h1>
        {!adding && <button className="fab" aria-label="Nouvel ingrédient" onClick={() => setAdding(true)}><Plus size={24} /></button>}
      </div>
      <button className="link-btn" onClick={onShopping}><ShoppingCart size={16} aria-hidden="true" />Liste de courses</button>
      {adding && <IngredientEditor items={items} onCancel={() => setAdding(false)} onSave={async (v, q) => { if (await onAdd(v, q)) setAdding(false) }} />}
      {items.length === 0 && !adding
        ? <Empty icon={<Package size={40} />} action={<button onClick={() => setAdding(true)}>Ajouter un ingrédient</button>}>Aucun ingrédient.<br />Note ce que tu as (thé, sucre, lait…) : le stock baisse au démarrage des lots et la liste de courses se calcule seule.</Empty>
        : <>
          {active.map(i => <IngredientRow key={i.id} item={i} qty={quantity(i.id, moves)} onOpen={() => open(i.id)} />)}
          {retired.length > 0 && <h2 className="section">Retirés ({retired.length})</h2>}
          {retired.map(i => <IngredientRow key={i.id} item={i} qty={quantity(i.id, moves)} onOpen={() => open(i.id)} />)}
        </>}
    </>
  )
}

const MOVE_TITLE: Record<Exclude<StockMoveReason, 'lot'>, { label: string; field: string; button: string }> = {
  achat: { label: 'Achat', field: 'Quantité achetée', button: 'Enregistrer l’achat' },
  perte: { label: 'Perte', field: 'Quantité perdue ou jetée', button: 'Enregistrer la perte' },
  inventaire: { label: 'Inventaire', field: 'Quantité comptée', button: 'Enregistrer le compte' },
}

/** Fiche d'un ingrédient : historique des mouvements, achat, perte, inventaire. */
export function IngredientDetail({ item, items, moves, lots, back, openLot, onMove, onUpdate }: {
  item: Ingredient; items: Ingredient[]; moves: StockMove[]; lots: Lot[]; back: () => void; openLot: (id: string) => void
  onMove: (reason: Exclude<StockMoveReason, 'lot'>, qty: number, note: string) => Promise<boolean>
  onUpdate: (i: Ingredient) => Promise<void>
}) {
  const [mode, setMode] = useState<Exclude<StockMoveReason, 'lot'> | null>(null)
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [editing, setEditing] = useState(false)
  const mine = moves.filter(m => m.ingredientId === item.id).sort((a, b) => b.at - a.at)
  const q = quantity(item.id, moves)
  const lv = level(item, q)
  const submit = async () => {
    if (!mode) return
    const r = readQty(qty, MOVE_TITLE[mode].field)
    if (r.error) { setErrors([r.error]); return }
    if (mode !== 'inventaire' && r.value === 0) { setErrors([`${MOVE_TITLE[mode].field} : supérieure à zéro.`]); return }
    setErrors([])
    if (await onMove(mode, r.value!, note.trim())) { setMode(null); setQty(''); setNote('') }
  }
  return (
    <>
      <Back onClick={back} />
      <h1 style={{ fontSize: '1.5rem' }}>{item.name}</h1>
      <p className="stock-qty"><b>{fmtQty(q, item.unit)}</b> <span className={`pill ${pillClass[lv]}`}>{LEVEL_LABEL[lv]}</span></p>
      <p className="meta">
        {item.use ? `Décompté au démarrage des lots : ${USE_LABEL[item.use].label.toLocaleLowerCase('fr')}.` : 'Pas de décompte automatique.'}
        {item.minQty != null ? ` Seuil d’alerte : ${fmtQty(item.minQty, item.unit)}.` : ''}
        {item.packSize ? ` Paquet : ${fmtQty(item.packSize, item.unit)}.` : ''}
        {item.archived ? ' Retiré du stock.' : ''}
      </p>
      {editing
        ? <IngredientEditor item={item} items={items} onCancel={() => setEditing(false)} onSave={async v => { await onUpdate({ id: item.id, createdAt: item.createdAt, archived: item.archived, ...v }); setEditing(false) }} />
        : !item.archived && <>
          <div className="seg" role="group" aria-label="Mouvement de stock">
            {(Object.keys(MOVE_TITLE) as (keyof typeof MOVE_TITLE)[]).map(k => (
              <button key={k} className={mode === k ? 'on' : ''} aria-pressed={mode === k} onClick={() => { setMode(mode === k ? null : k); setErrors([]); setQty(k === 'inventaire' ? String(q).replace('.', ',') : '') }}>{MOVE_TITLE[k].label}</button>
            ))}
          </div>
          {mode && <div className="card stock-form">
            <label className="field">{MOVE_TITLE[mode].field} ({item.unit})<input inputMode="decimal" value={qty} onChange={e => setQty(e.target.value)} /></label>
            <label className="field">Note<input value={note} onChange={e => setNote(e.target.value)} placeholder="facultatif" /></label>
            <Errors list={errors} />
            <div className="btns"><button onClick={submit}>{MOVE_TITLE[mode].button}</button></div>
          </div>}
        </>}
      <h2 className="section">Mouvements ({mine.length})</h2>
      {mine.length === 0 && <p className="meta">Aucun mouvement.</p>}
      <ul className="moves">
        {mine.map(m => {
          const lot = m.lotId ? lots.find(l => l.id === m.lotId) : undefined
          return (
            <li key={m.id}>
              <span className="grow">
                <span>{REASON_LABEL[m.reason]} · {fmtDate(m.at)}</span>
                {lot && <button className="link-btn" onClick={() => openLot(lot.id)}>{lot.name}</button>}
                {m.note && <span className="meta">{m.note}</span>}
              </span>
              <b className={m.delta < 0 ? 'neg' : ''}>{m.delta > 0 ? '+' : '−'}{fmtQty(Math.abs(m.delta), item.unit)}</b>
            </li>
          )
        })}
      </ul>
      <div className="btns">
        {!editing && <button className="ghost" onClick={() => setEditing(true)}>Modifier</button>}
        <button className="ghost" onClick={() => onUpdate({ ...item, archived: !item.archived })}>{item.archived ? 'Remettre dans le stock' : 'Retirer du stock'}</button>
      </div>
      <p className="meta" style={{ marginTop: 12 }}>La quantité est la somme des mouvements : rien n’est effacé. Un écart se corrige par un inventaire.</p>
    </>
  )
}

function lineQty(l: ShoppingLine, items: Ingredient[]): string {
  const it = items.find(i => i.id === l.ingredientId)
  return l.packs != null && it?.packSize ? `${l.packs} paquet${l.packs > 1 ? 's' : ''} de ${fmtQty(it.packSize, l.unit)}` : fmtQty(l.need, l.unit)
}

/** Liste de courses : calculée (seuils et lots prévus) et lignes libres. */
export function Shopping({ items, moves, recipes, versions, lots, extra, plan, setPlan, back, openStock, onBought, onAddExtra, onToggleExtra, onClearDone, onShare }: {
  items: Ingredient[]; moves: StockMove[]; recipes: Recipe[]; versions: RecipeVersion[]; lots: Lot[]; extra: ShoppingItem[]
  plan: PlanEntry[]; setPlan: (p: PlanEntry[]) => void; back: () => void; openStock: () => void
  onBought: (line: ShoppingLine, qty: number) => Promise<void>; onAddExtra: (text: string) => Promise<boolean>
  onToggleExtra: (x: ShoppingItem) => Promise<void>; onClearDone: () => Promise<void>; onShare: (lines: ShoppingLine[]) => Promise<void>
}) {
  const [text, setText] = useState('')
  const { lines, unlinked } = shoppingList(items, moves, plan, recipes, versions)
  const choices = startable(recipes, versions, lots)
  const count = (id: string) => plan.find(p => p.recipeId === id)?.count ?? 0
  const setCount = (id: string, n: number) => setPlan([...plan.filter(p => p.recipeId !== id), ...(n > 0 ? [{ recipeId: id, count: n }] : [])])
  const sortedExtra = [...extra].sort((a, b) => Number(!!a.done) - Number(!!b.done) || a.createdAt - b.createdAt)
  const add = async () => {
    const t = text.trim()
    if (!t) return
    setText('')
    if (!await onAddExtra(t)) setText(t)
  }
  return (
    <>
      <Back onClick={back} />
      <div className="head">
        <h1 style={{ fontSize: '1.5rem' }}>Courses</h1>
        <button className="fab" aria-label="Partager la liste" onClick={() => onShare(lines)}><Share2 size={22} /></button>
      </div>
      <button className="link-btn" onClick={openStock}><Package size={16} aria-hidden="true" />Stock</button>

      <h2 className="section">À acheter ({lines.length})</h2>
      {items.filter(i => !i.archived).length === 0 && <p className="meta">Aucun ingrédient dans le stock : seule la liste libre ci-dessous s’applique.</p>}
      {items.some(i => !i.archived) && lines.length === 0 && <p className="meta">Rien à racheter : le stock couvre les seuils et les lots prévus.</p>}
      {lines.map(l => {
        const it = items.find(i => i.id === l.ingredientId)
        const buy = l.packs != null && it?.packSize ? l.packs * it.packSize : l.need
        return (
          <div key={l.ingredientId} className="card shop-line">
            <div className="grow">
              <h2>{l.name} : {lineQty(l, items)}</h2>
              <p>En stock {fmtQty(l.have, l.unit)}{l.planned > 0 ? ` · lots prévus ${fmtQty(l.planned, l.unit)}` : ''}{it?.minQty != null ? ` · seuil ${fmtQty(it.minQty, l.unit)}` : ''}</p>
            </div>
            <button className="ghost" onClick={() => onBought(l, buy)}>J’ai acheté</button>
          </div>
        )
      })}
      {unlinked.length > 0 && <p className="warn" role="status">Non comptés, faute d’ingrédient relié dans le stock : {unlinked.map(u => u.toLocaleLowerCase('fr')).join(', ')}.</p>}

      <h2 className="section">Lots prévus</h2>
      {choices.length === 0
        ? <p className="meta">Aucune recette. Les lots prévus se choisissent parmi tes recettes.</p>
        : <ul className="plan">
          {choices.map(({ recipe }) => {
            const n = count(recipe.id)
            return (
              <li key={recipe.id}>
                <span className="grow">{recipe.name}</span>
                <span className="stepper">
                  <button className="ghost" aria-label={`Un lot de moins : ${recipe.name}`} disabled={n === 0} onClick={() => setCount(recipe.id, n - 1)}>−</button>
                  <output aria-label={`Lots prévus : ${recipe.name}`}>{n}</output>
                  <button className="ghost" aria-label={`Un lot de plus : ${recipe.name}`} disabled={n >= 50} onClick={() => setCount(recipe.id, n + 1)}>+</button>
                </span>
              </li>
            )
          })}
        </ul>}
      <p className="meta">Quantités de la dernière version de chaque recette. Ce plan n’est pas enregistré.</p>

      <h2 className="section">Liste libre</h2>
      <div className="add-row">
        <label className="field grow">Ajouter<input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add() }} placeholder="ex. : bouteilles à bouchon mécanique" /></label>
        <button className="fab" aria-label="Ajouter à la liste" onClick={add} disabled={!text.trim()}><Plus size={22} /></button>
      </div>
      <ul className="plan">
        {sortedExtra.map(x => (
          <li key={x.id}><label className={`check-row ${x.done ? 'done' : ''}`}><input type="checkbox" checked={!!x.done} onChange={() => onToggleExtra(x)} />{x.text}</label></li>
        ))}
      </ul>
      {extra.some(x => x.done) && <div className="btns"><button className="ghost" onClick={onClearDone}><Trash2 size={16} aria-hidden="true" /> Effacer les lignes cochées</button></div>}
    </>
  )
}
