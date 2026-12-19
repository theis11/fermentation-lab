import { useState } from 'react'
import { BookMarked, Package, Play, Plus, ShoppingCart } from 'lucide-react'
import { CULTURES } from '../profiles.ts'
import { changesFromPrevious, DURATION_UNIT, formFrom, PARAM_FIELDS, PARAM_LABEL, readForm, startable, versionsOf, versionStats, versionSummary, type VersionContent, type VersionForm } from '../recipes.ts'
import { fmtDate, fmtNum } from '../format.ts'
import { formatDuration } from '../status.ts'
import { Back, CultureIcon, Empty, LotCard } from '../ui.tsx'
import type { Culture, Lot, LotEvent, Photo, Recipe, RecipeVersion } from '../types.ts'

const vLabel = (v: RecipeVersion) => `version ${v.n}`

/** Bouton « Démarrer » : un seul geste crée le lot avec la dernière version. */
function StartButton({ recipe, version, onStart }: { recipe: Recipe; version: RecipeVersion; onStart: (recipeId: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  return (
    <button className="start-btn" disabled={busy} aria-label={`Démarrer un lot « ${recipe.name} », ${vLabel(version)}`}
      onClick={async e => { e.stopPropagation(); setBusy(true); try { await onStart(recipe.id) } finally { setBusy(false) } }}>
      <Play size={16} aria-hidden="true" />Démarrer
    </button>
  )
}

export function RecipeCard({ recipe, version, uses, onOpen, onStart }: { recipe: Recipe; version: RecipeVersion; uses: number; onOpen: () => void; onStart?: (recipeId: string) => Promise<void> }) {
  const c = CULTURES[recipe.culture]
  return (
    <div className="card recipe" style={{ borderLeftColor: c.color, opacity: recipe.archived ? 0.6 : 1 }}>
      <button className="recipe-open" onClick={onOpen}>
        <span className="t">{recipe.name}</span>
        <span className="s"><CultureIcon culture={recipe.culture} small />{c.label} · {vLabel(version)} · {uses} lot{uses > 1 ? 's' : ''}{recipe.archived ? ' · retirée' : ''}</span>
        <span className="meta">{versionSummary(recipe.culture, version)}</span>
      </button>
      {onStart && !recipe.archived && <StartButton recipe={recipe} version={version} onStart={onStart} />}
    </div>
  )
}

/** Recettes proposées en tête de « Nouveau lot » : démarrage en un geste. */
export function QuickRecipes({ recipes, versions, lots, onStart, onAll }: { recipes: Recipe[]; versions: RecipeVersion[]; lots: Lot[]; onStart: (recipeId: string) => Promise<void>; onAll: () => void }) {
  const list = startable(recipes, versions, lots)
  if (!list.length) return null
  return (
    <section aria-labelledby="quick-recipes">
      <h2 className="section" id="quick-recipes">Depuis une recette</h2>
      {list.slice(0, 4).map(({ recipe, version }) => (
        <RecipeCard key={recipe.id} recipe={recipe} version={version} uses={lots.filter(l => l.recipeId === recipe.id).length} onOpen={onAll} onStart={onStart} />
      ))}
      {list.length > 4 && <button className="ghost" onClick={onAll}>Toutes les recettes ({list.length})</button>}
      <h2 className="section">Ou saisis un lot</h2>
    </section>
  )
}

/** Liste des recettes. */
export function Recipes({ recipes, versions, lots, back, open, onNew, onStart, onStock, onShopping }: {
  recipes: Recipe[]; versions: RecipeVersion[]; lots: Lot[]; back: () => void; open: (id: string) => void; onNew: () => void; onStart: (recipeId: string) => Promise<void>
  onStock: () => void; onShopping: () => void
}) {
  const active = startable(recipes, versions, lots)
  const retired = recipes.filter(r => r.archived).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  const latest = (id: string) => versionsOf(versions, id).pop()
  const uses = (id: string) => lots.filter(l => l.recipeId === id).length
  return (
    <>
      <Back onClick={back} />
      <div className="head">
        <h1 style={{ fontSize: '1.5rem' }}>Recettes</h1>
        <button className="fab" aria-label="Nouvelle recette" onClick={onNew}><Plus size={24} /></button>
      </div>
      <div className="link-row">
        <button className="link-btn" onClick={onStock}><Package size={16} aria-hidden="true" />Stock</button>
        <button className="link-btn" onClick={onShopping}><ShoppingCart size={16} aria-hidden="true" />Liste de courses</button>
      </div>
      {recipes.length === 0
        ? <Empty icon={<BookMarked size={40} />} action={<button onClick={onNew}>Créer une recette</button>}>Aucune recette.<br />Une recette garde tes quantités, ta température et ta durée cible ; chaque modification crée une nouvelle version, et chaque lot retient la version utilisée.</Empty>
        : <>
          {active.map(({ recipe, version }) => <RecipeCard key={recipe.id} recipe={recipe} version={version} uses={uses(recipe.id)} onOpen={() => open(recipe.id)} onStart={onStart} />)}
          {retired.length > 0 && <h2 className="section">Retirées ({retired.length})</h2>}
          {retired.map(r => { const v = latest(r.id); return v ? <RecipeCard key={r.id} recipe={r} version={v} uses={uses(r.id)} onOpen={() => open(r.id)} /> : null })}
          <p className="meta" style={{ marginTop: 12 }}>Durées et quantités : tes valeurs, pas des recommandations. Les seuils de pH restent ceux par défaut de chaque culture.</p>
        </>}
    </>
  )
}

function ParamsList({ culture, v }: { culture: Culture; v: RecipeVersion }) {
  const u = DURATION_UNIT[culture]
  const rows: [string, string][] = [
    ['Température', `${fmtNum(v.tempC)} °C`],
    ...PARAM_FIELDS[culture].filter(k => v.params[k] != null).map(k => [PARAM_LABEL[k].label, `${fmtNum(v.params[k]!)} ${PARAM_LABEL[k].unit}`] as [string, string]),
    ['Durée cible', v.continuous ? (culture === 'kombucha' ? `continue, après une première fermentation de ${fmtNum(Math.round((v.minHours / u.hours) * 100) / 100)} à ${fmtNum(Math.round((v.maxHours / u.hours) * 100) / 100)} ${u.label}` : 'continue (sans fin)') : `${fmtNum(Math.round((v.minHours / u.hours) * 100) / 100)} à ${fmtNum(Math.round((v.maxHours / u.hours) * 100) / 100)} ${u.label}`],
  ]
  return <div className="params">{rows.flatMap(([k, x]) => [<span key={k}>{k}</span>, <span key={k + ':v'}>{x}</span>])}</div>
}

/** Fiche d'une recette : version actuelle, démarrage, historique des versions avec bilan, lots. */
export function RecipeDetail({ recipe, versions, lots, events, covers, now, back, onStart, onEdit, onArchive, openLot }: {
  recipe: Recipe; versions: RecipeVersion[]; lots: Lot[]; events: Map<string, LotEvent[]>; covers: Map<string, Photo>; now: number
  back: () => void; onStart: (recipeId: string) => Promise<void>; onEdit: () => void; onArchive: (archived: boolean) => Promise<void>; openLot: (id: string) => void
}) {
  const vs = versionsOf(versions, recipe.id)
  const cur = vs[vs.length - 1]
  const mine = lots.filter(l => l.recipeId === recipe.id).sort((a, b) => b.startedAt - a.startedAt)
  const c = CULTURES[recipe.culture]
  if (!cur) return <Empty action={<button onClick={back}>Retour</button>}>Cette recette n’a aucune version.</Empty>
  return (
    <>
      <Back onClick={back} />
      <div className="head"><div><h1 style={{ fontSize: '1.5rem' }}>{recipe.name}</h1><p className="date"><CultureIcon culture={recipe.culture} small />{c.label} · {vLabel(cur)} du {fmtDate(cur.createdAt)}{recipe.archived ? ' · retirée' : ''}</p></div></div>
      <div className="card" style={{ borderLeftColor: c.color }}>
        <h2>Version actuelle</h2>
        <ParamsList culture={recipe.culture} v={cur} />
        {cur.steps && <p className="steps">{cur.steps}</p>}
      </div>
      {!recipe.archived && <div className="btns" style={{ marginBottom: 12 }}><StartButton recipe={recipe} version={cur} onStart={onStart} /></div>}
      <div className="btns" style={{ marginBottom: 12 }}>
        <button className="ghost" onClick={onEdit}>Modifier (crée la version {cur.n + 1})</button>
        <button className="ghost" onClick={() => onArchive(!recipe.archived)}>{recipe.archived ? 'Remettre dans les recettes' : 'Retirer la recette'}</button>
      </div>

      <h2 className="section">Versions ({vs.length})</h2>
      {[...vs].reverse().map(v => {
        const st = versionStats(v.id, lots, events)
        const changes = changesFromPrevious(versions, v)
        return (
          <div className="card version" key={v.id} style={{ borderLeftColor: v.id === cur.id ? c.color : 'var(--border)' }}>
            <h3>Version {v.n} <span className="meta">· {fmtDate(v.createdAt)}{v.fromLotId ? ` · d’après « ${lots.find(l => l.id === v.fromLotId)?.name ?? 'un lot'} »` : ''}</span></h3>
            {v.change && <p className="change">« {v.change} »</p>}
            {changes.length > 0 && <ul className="diff">{changes.map(x => <li key={x}>{x}</li>)}</ul>}
            {v.n === 1 && <p className="meta">{versionSummary(recipe.culture, v)}</p>}
            <p className="meta">
              {st.lots === 0 ? 'Aucun lot avec cette version.'
                : `${st.lots} lot${st.lots > 1 ? 's' : ''} : ${st.done} réussi${st.done > 1 ? 's' : ''}, ${st.failed} raté${st.failed > 1 ? 's' : ''}${st.active ? `, ${st.active} en cours` : ''}`
                + (st.medianH != null ? ` · durée médiane ${formatDuration(st.medianH)}` : '')
                + (st.medianPh != null ? ` · pH final médian ${fmtNum(st.medianPh)}` : '')}
            </p>
          </div>
        )
      })}

      <h2 className="section">Lots de cette recette ({mine.length})</h2>
      {mine.length === 0 ? <p className="meta">Aucun lot pour l’instant.</p> : mine.map(l => (
        <div key={l.id}>
          <p className="meta lot-version">{vLabel(vs.find(v => v.id === l.recipeVersionId) ?? cur)}</p>
          <LotCard lot={l} events={events.get(l.id) ?? []} now={now} cover={covers.get(l.id)} onOpen={() => openLot(l.id)} />
        </div>
      ))}
    </>
  )
}

/** Création d'une recette, ou nouvelle version (le formulaire part de la dernière version ou d'un lot). */
export function RecipeEditor({ recipe, initial, culture: initialCulture, fromLot, back, onSave }: {
  recipe?: Recipe; initial?: VersionForm; culture?: Culture; fromLot?: Lot; back: () => void
  onSave: (input: { culture: Culture; name: string; content: VersionContent }) => Promise<string | null>
}) {
  const [culture, setCulture] = useState<Culture>(recipe?.culture ?? fromLot?.culture ?? initialCulture ?? 'kombucha')
  const [name, setName] = useState(recipe?.name ?? '')
  const [f, setF] = useState<VersionForm>(() => initial ?? formFrom(culture))
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const u = DURATION_UNIT[culture]
  const setParam = (k: keyof VersionForm['params']) => (e: { target: { value: string } }) => setF(v => ({ ...v, params: { ...v.params, [k]: e.target.value } }))

  async function save() {
    const errs: string[] = []
    if (!name.trim()) errs.push('Donne un nom à la recette.')
    const r = readForm(culture, f)
    errs.push(...r.errors)
    setErrors(errs)
    if (errs.length || !r.content) return
    setBusy(true)
    try { const err = await onSave({ culture, name, content: r.content }); if (err) setErrors([err]) } finally { setBusy(false) }
  }

  return (
    <>
      <Back onClick={back} />
      <div className="head"><h1 style={{ fontSize: '1.5rem' }}>{recipe ? 'Nouvelle version' : 'Nouvelle recette'}</h1></div>
      {fromLot && <p className="meta" style={{ marginTop: -8 }}>Valeurs reprises du lot « {fromLot.name} ».</p>}
      {!recipe && !fromLot && (
        <div className="pick" role="radiogroup" aria-label="Culture">
          {(Object.keys(CULTURES) as Culture[]).map(k => (
            <button key={k} role="radio" aria-checked={culture === k} className={culture === k ? 'on' : ''} style={{ ['--c' as string]: CULTURES[k].color }} onClick={() => { setCulture(k); setF(formFrom(k)) }}><CultureIcon culture={k} /><span className="pk-t">{CULTURES[k].label}</span></button>
          ))}
        </div>
      )}
      <label className="field">Nom de la recette<input value={name} onChange={e => setName(e.target.value)} placeholder={`${CULTURES[culture].label} maison`} /></label>
      <div className="two">
        <label className="field">Température (°C)<input inputMode="decimal" value={f.tempC} onChange={e => setF({ ...f, tempC: e.target.value })} /></label>
        {PARAM_FIELDS[culture].slice(0, 1).map(k => <label key={k} className="field">{PARAM_LABEL[k].label} ({PARAM_LABEL[k].unit})<input inputMode="decimal" value={f.params[k] ?? ''} onChange={setParam(k)} placeholder="facultatif" /></label>)}
      </div>
      {PARAM_FIELDS[culture].length > 1 && (
        <div className="two">
          {PARAM_FIELDS[culture].slice(1).map(k => <label key={k} className="field">{PARAM_LABEL[k].label} ({PARAM_LABEL[k].unit})<input inputMode="decimal" value={f.params[k] ?? ''} onChange={setParam(k)} placeholder="facultatif" /></label>)}
        </div>
      )}
      {culture === 'kefir' && <label className="check-row" style={{ marginBottom: 12 }}><input type="checkbox" checked={f.continuous} onChange={e => setF({ ...f, continuous: e.target.checked })} />Fermentation continue (sans limite de durée ni rappel de fin)</label>}
      {culture === 'kombucha' && <label className="check-row" style={{ marginBottom: 12 }}><input type="checkbox" checked={f.continuous} onChange={e => setF({ ...f, continuous: e.target.checked })} />Fermentation continue (fût à robinet : prélèvements et réapprovisionnements, sans seconde fermentation du fût)</label>}
      <div className="two">
        <label className="field">Durée min. ({u.label})<input inputMode="decimal" value={f.minDur} onChange={e => setF({ ...f, minDur: e.target.value })} /></label>
        <label className="field">Durée max. ({u.label})<input inputMode="decimal" value={f.maxDur} onChange={e => setF({ ...f, maxDur: e.target.value })} /></label>
      </div>
      <label className="field">Déroulé<textarea rows={4} value={f.steps} onChange={e => setF({ ...f, steps: e.target.value })} placeholder="étapes, astuces, ordre des ingrédients…" /></label>
      {recipe && <label className="field">Ce qui change<input value={f.change} onChange={e => setF({ ...f, change: e.target.value })} placeholder="ex. : plus de sucre, fermentation plus courte" /></label>}
      {errors.length > 0 && <div role="alert"><ul className="errors">{errors.map(e => <li key={e}>{e}</li>)}</ul></div>}
      <p className="meta">{recipe ? 'Les versions précédentes restent intactes : les lots déjà faits gardent la leur.' : 'Durées et quantités : tes valeurs par défaut, modifiables. Ce n’est pas un avis médical.'}</p>
      <div className="btns"><button onClick={save} disabled={busy}>{recipe ? 'Enregistrer la nouvelle version' : 'Créer la recette'}</button></div>
    </>
  )
}
