import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, DatabaseZap, FlaskConical, Home, SlidersHorizontal } from 'lucide-react'
import { db } from './db.ts'
import { changeStartDate, markFailed, moveToStage } from './lots.ts'
import { DEFAULT_SETTINGS, resolveTheme } from './settings.ts'
import { permissionState, requestPermission, setupActions, syncAllReminders, syncCultureReminders, syncLotReminders, type PermState } from './notify.ts'
import { fmtDate, fmtDateLong } from './format.ts'
import { backupFileName, buildBackup, measuresCsv, parseBackup, planImport, type BackupData } from './backup.ts'
import { autoBackupIfDue, latest, readSlots, writeAutoBackup } from './autobackup.ts'
import { autoLocation } from './autostore.ts'
import { isShareCancel, shareBinaryFile, shareText, shareTextFile } from './files.ts'
import { Empty, PermissionBanner } from './ui.tsx'
import { Splash } from './Splash.tsx'
import { installInterfaceSounds, sounds } from './audio.ts'
import { Today } from './screens/Today.tsx'
import { Lots } from './screens/Lots.tsx'
import { NewLot } from './screens/NewLot.tsx'
import { Detail } from './screens/Detail.tsx'
import { AddMeasure } from './screens/AddMeasure.tsx'
import { Settings, type AutoActions, type AutoInfo, type BackupActions } from './screens/Settings.tsx'
import { Compare } from './screens/Compare.tsx'
import { Failed } from './screens/Failed.tsx'
import { Calendar } from './screens/Calendar.tsx'
import { suggestDuration } from './suggest.ts'
import { Hotel } from './screens/Hotel.tsx'
import { CultureDetail } from './screens/CultureDetail.tsx'
import { QuickRecipes, RecipeDetail, RecipeEditor, Recipes } from './screens/Recipes.tsx'
import { IngredientDetail, Shopping, Stock } from './screens/Stock.tsx'
import { refillMoves } from './continuous.ts'
import { buildExchange, exchangeFileName } from './exchange.ts'
import { version as APP_VERSION } from '../package.json'
import { consumption, consumptionText, fmtQty, inventoryMove, shoppingList, shoppingText, type PlanEntry } from './stock.ts'
import { createRecipe, formFrom, formFromLot, latestVersion, lotFromRecipe, nextVersion, type VersionContent } from './recipes.ts'
// Chargés à la demande : ni l'onglet Science ni le générateur PDF ne ralentissent le démarrage.
const Science = lazy(() => import('./screens/Science.tsx').then(m => ({ default: m.Science })))
import type { Culture, CultureEvent, CultureStock, Ingredient, Lot, LotEvent, Photo, Recipe, RecipeVersion, Settings as S, ShoppingItem, Stage, StockMove } from './types.ts'
import { checkImageFile, makeImages } from './photos.ts'

type Tab = 'today' | 'lots' | 'science' | 'settings'
type View = { name: Tab } | { name: 'new'; from: Tab } | { name: 'detail'; id: string; from: Tab } | { name: 'measure'; id: string; from: Tab } | { name: 'compare'; ids: string[]; from: Tab } | { name: 'hotel'; from: Tab } | { name: 'failed'; from: Tab } | { name: 'calendar'; from: Tab } | { name: 'culture'; cultureId: string; from: Tab } | { name: 'recipes'; from: Tab } | { name: 'recipe'; recipeId: string; from: Tab } | { name: 'recipeEdit'; recipeId?: string; fromLotId?: string; culture?: Culture; from: Tab } | { name: 'stock'; from: Tab } | { name: 'ingredient'; ingredientId: string; from: Tab } | { name: 'shopping'; from: Tab }

const uid = () => crypto.randomUUID()
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))
const STAGE_TEXT: Record<Stage, string> = { f1: 'première étape', f2: 'seconde fermentation', fridge: 'au frais', done: 'terminé' }

export function App() {
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [lots, setLots] = useState<Lot[]>([])
  const [events, setEvents] = useState<LotEvent[]>([])
  const [stocks, setStocks] = useState<CultureStock[]>([])
  const [stockEvents, setStockEvents] = useState<CultureEvent[]>([])
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [recipeVersions, setRecipeVersions] = useState<RecipeVersion[]>([])
  const [ingredients, setIngredients] = useState<Ingredient[]>([])
  const [stockMoves, setStockMoves] = useState<StockMove[]>([])
  const [shopping, setShopping] = useState<ShoppingItem[]>([])
  // Lots prévus de la liste de courses : en mémoire seulement (un brouillon, pas une donnée de suivi).
  const [plan, setPlan] = useState<PlanEntry[]>([])
  const [covers, setCovers] = useState<Map<string, Photo>>(new Map())
  const [photoVersion, setPhotoVersion] = useState(0)
  const [settings, setSettings] = useState<S>(DEFAULT_SETTINGS)
  const [view, setView] = useState<View>({ name: 'today' })
  const [now, setNow] = useState(Date.now())
  const [perm, setPerm] = useState<PermState>('web')
  const [toast, setToast] = useState('')
  const [auto, setAuto] = useState<AutoInfo>({ location: '', survivesUninstall: false, last: null })
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const advance = () => settingsRef.current.reminderAdvanceH

  /** Lecture de la base ; en cas d'échec, l'écran d'erreur remplace le contenu (aucune donnée n'est écrasée). */
  const reload = useCallback(async () => {
    try {
      const [l, e, s, c, ce, r, rv, ig, sm, sh] = await Promise.all([db().listLots(), db().listEvents(), db().getSettings(), db().listCultures(), db().listCultureEvents(), db().listRecipes(), db().listRecipeVersions(), db().listIngredients(), db().listStockMoves(), db().listShopping()])
      setLots(l); setEvents(e); setSettings(s); setStocks(c); setStockEvents(ce); setRecipes(r); setRecipeVersions(rv); setIngredients(ig); setStockMoves(sm); setShopping(sh); setLoadError(null)
      // Listes : seulement la dernière miniature de chaque lot (jamais les images complètes).
      db().latestThumbs(l.map(x => x.id)).then(setCovers).catch(() => setCovers(new Map()))
      return { lots: l, settings: s }
    } catch (err) {
      setLoadError(errText(err))
      return null
    } finally { setLoading(false) }
  }, [])

  /** Reprogramme tous les rappels (lots et nourrissages) depuis la base. */
  const syncAll = useCallback(async (advanceH?: number) => {
    const [l, s, c, ce] = await Promise.all([db().listLots(), db().getSettings(), db().listCultures(), db().listCultureEvents()])
    return syncAllReminders(l, advanceH ?? s.reminderAdvanceH, c, ce)
  }, [])

  /** Écriture protégée : un échec est signalé, l'état affiché est relu depuis la base. */
  const guard = useCallback(async (label: string, fn: () => Promise<unknown>) => {
    let ok = true
    try { await fn() } catch (err) { ok = false; setToast(`${label} : ${errText(err)}`); sounds.play('error') }
    await reload()
    return ok
  }, [reload])

  // Lancement : lecture, actions de notification, reprogrammation complète (filet de sécurité après redémarrage).
  useEffect(() => {
    let alive = true
    ;(async () => {
      const data = await reload()
      setPerm(await permissionState().catch(() => 'web' as const))
      await setupActions(async (target, at) => {
        if ('lotId' in target) await db().addEvent({ id: uid(), lotId: target.lotId, at, type: 'note', text: 'Contrôle fait (depuis la notification)' })
        else {
          await db().addCultureEvent({ id: uid(), cultureId: target.cultureId, at, type: 'nourrissage', text: 'Depuis la notification' })
          const c = (await db().listCultures()).find(x => x.id === target.cultureId)
          if (c) await syncCultureReminders(c, await db().listCultureEvents())
        }
        if (alive) await reload()
      }).catch(() => {})
      if (data) await syncAll().catch(err => setToast(`Rappels non reprogrammés : ${errText(err)}`))
    })()
    return () => { alive = false }
  }, [reload])

  // Permission accordée après coup (bandeau, réglages) : les lots déjà créés reçoivent leurs rappels.
  const prevPerm = useRef<PermState>(perm)
  useEffect(() => {
    if (perm === 'granted' && prevPerm.current !== 'granted' && prevPerm.current !== 'web') {
      syncAll().catch(err => setToast(`Rappels non programmés : ${errText(err)}`))
    }
    prevPerm.current = perm
  }, [perm]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t) }, [])
  // Retour dans l'application (par exemple depuis les réglages Android) : heure et permission à jour.
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'visible') { setNow(Date.now()); permissionState().then(setPerm).catch(() => {}) } }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 5000); return () => clearTimeout(t) } }, [toast])

  // Thème : choix manuel ou suivi du système.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    const apply = () => { document.documentElement.dataset.theme = resolveTheme(settings.theme, mq.matches) }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings.theme])

  // Sons : un écouteur pour tous les appuis de l'interface, réglages appliqués dès leur lecture.
  useEffect(() => installInterfaceSounds(), [])
  useEffect(() => { sounds.setSettings(settings.sound) }, [settings.sound])

  const byLot = useMemo(() => {
    const m = new Map<string, LotEvent[]>()
    for (const e of events) m.set(e.lotId, [...(m.get(e.lotId) ?? []), e])
    return m
  }, [events])

  async function create(lot: Lot, text = 'Démarrage du lot') {
    let ok = false
    await guard('Création impossible', async () => {
      await db().putLot(lot)
      await db().addEvent({ id: uid(), lotId: lot.id, at: lot.startedAt, type: 'demarrage', text })
      ok = true
      // Stock : sortie des quantités du lot reliées à un ingrédient (le lot existe déjà si ceci échoue).
      const used = consumption(lot, ingredients, uid)
      if (used.length) {
        try { await db().addStockMoves(used); setToast(consumptionText(used, ingredients)) } catch (err) { setToast(`Lot créé, stock non décompté : ${errText(err)}`) }
      }
      let p = perm
      if (p === 'prompt') { p = await requestPermission(); setPerm(p) }
      await syncLotReminders(lot, advance())
    })
    if (ok) { sounds.play('success'); setView({ name: 'detail', id: lot.id, from: 'today' }) }
  }

  /** Démarrage en un geste : dernière version de la recette, maintenant. */
  async function startRecipe(recipeId: string) {
    const recipe = recipes.find(r => r.id === recipeId)
    const v = latestVersion(recipeVersions, recipeId)
    if (!recipe || !v) { setToast('Recette introuvable.'); return }
    const lot = lotFromRecipe(recipe, v, { id: uid(), now: Date.now(), lots })
    await create(lot, `Démarrage du lot (recette « ${recipe.name} », version ${v.n})`)
  }

  /** Nouvelle recette, ou nouvelle version / renommage d'une recette existante. Renvoie un message d'erreur ou null. */
  async function saveRecipe(target: { recipeId?: string; fromLotId?: string }, input: { culture: Culture; name: string; content: VersionContent }, from: Tab): Promise<string | null> {
    try {
      const now = Date.now()
      const existing = target.recipeId ? recipes.find(r => r.id === target.recipeId) : undefined
      let id: string
      if (!existing) {
        const { recipe, version } = createRecipe({ id: uid(), versionId: uid(), culture: input.culture, name: input.name, now, content: input.content, fromLotId: target.fromLotId })
        await db().addRecipe(recipe, version)
        id = recipe.id
      } else {
        id = existing.id
        const name = input.name.trim()
        const renamed = name && name !== existing.name
        let v: RecipeVersion | null = null
        try { v = nextVersion(recipeVersions, existing.id, { id: uid(), now, content: input.content, fromLotId: target.fromLotId }) } catch (err) { if (!renamed) throw err }
        if (renamed) await db().putRecipe({ ...existing, name })
        if (v) await db().addRecipeVersion(v)
      }
      await reload()
      go({ name: 'recipe', recipeId: id, from })
      return null
    } catch (err) { return errText(err) }
  }

  async function update(next: Lot, text: string, type: LotEvent['type'] = 'etape') {
    const ok = await guard('Modification impossible', async () => {
      await db().putLot(next)
      await db().addEvent({ id: uid(), lotId: next.id, at: Date.now(), type, text })
      await syncLotReminders(next, advance())
    })
    if (ok) sounds.play('bubble')
  }

  async function saveSettings(s: S) {
    const prevAdvance = settings.reminderAdvanceH
    setSettings(s)
    await guard('Réglage non enregistré', async () => {
      await db().putSettings(s)
      if (s.reminderAdvanceH !== prevAdvance) await syncAll(s.reminderAdvanceH)
    })
  }

  async function syncStock(id: string) {
    const c = (await db().listCultures()).find(x => x.id === id)
    if (c) await syncCultureReminders(c, await db().listCultureEvents())
  }
  async function createStock(c: CultureStock, weightG?: number) {
    await guard('Culture non enregistrée', async () => {
      await db().putCulture(c)
      await db().addCultureEvent({ id: uid(), cultureId: c.id, at: c.createdAt, type: 'creation', ...(weightG != null ? { weightG } : {}) })
      if (perm === 'prompt' && c.feedEveryDays) setPerm(await requestPermission())
      await syncStock(c.id)
    })
  }
  async function updateStock(c: CultureStock) {
    await guard('Culture non enregistrée', async () => { await db().putCulture(c); await syncStock(c.id) })
  }
  async function stockEvent(cultureId: string, e: Omit<CultureEvent, 'id' | 'cultureId'>) {
    await guard('Événement non enregistré', async () => { await db().addCultureEvent({ ...e, id: uid(), cultureId }); await syncStock(cultureId) })
  }

  /* ---- stock et liste de courses ---- */
  async function addIngredient(value: Omit<Ingredient, 'id' | 'createdAt'>, initialQty?: number) {
    let ok = false
    const now = Date.now()
    const item: Ingredient = { ...value, id: uid(), createdAt: now }
    await guard('Ingrédient non enregistré', async () => {
      await db().addIngredient(item, initialQty ? { id: uid(), ingredientId: item.id, at: now, delta: initialQty, reason: 'inventaire', note: 'Quantité de départ' } : null)
      ok = true
    })
    return ok
  }
  async function stockMove(item: Ingredient, reason: 'achat' | 'perte' | 'inventaire', qty: number, note: string) {
    let ok = false
    await guard('Mouvement non enregistré', async () => {
      const at = Date.now()
      const m = reason === 'inventaire' ? inventoryMove(item, stockMoves, qty, { id: uid(), at }) : { id: uid(), ingredientId: item.id, at, delta: reason === 'achat' ? qty : -qty, reason }
      if (m && note) m.note = m.note ? `${m.note} ${note}` : note
      if (m) await db().addStockMoves([m])
      else setToast('Compte identique au stock : rien à corriger.')
      ok = true
    })
    return ok
  }
  async function shareShopping(lines: ReturnType<typeof shoppingList>['lines']) {
    try {
      const how = await shareText(shoppingText(lines, shopping, ingredients), 'Courses Fermentation Lab')
      if (how === 'copie') setToast('Liste copiée dans le presse-papiers.')
    } catch (err) { if (!isShareCancel(err)) setToast(`Partage impossible : ${errText(err)}`) }
  }
  const restock = useMemo(() => shoppingList(ingredients, stockMoves, [], recipes, recipeVersions).lines.length, [ingredients, stockMoves, recipes, recipeVersions])

  const backup: BackupActions = {
    async exportJson() {
      const now = Date.now()
      const data = await loadAll()
      try {
        await shareTextFile(backupFileName(now, 'json'), JSON.stringify(buildBackup(data, now), null, 1), 'application/json', 'Sauvegarde Fermentation Lab')
      } catch (err) { if (isShareCancel(err)) return 'Export annulé.'; throw err }
      const nl = data.lots.length, ne = data.events.length, nr = data.recipes.length, ni = data.ingredients.length
      return `Export prêt : ${nl} lot${nl > 1 ? 's' : ''}, ${ne} événement${ne > 1 ? 's' : ''}${nr ? `, ${nr} recette${nr > 1 ? 's' : ''}` : ''}${ni ? `, ${ni} ingrédient${ni > 1 ? 's' : ''}` : ''}.`
    },
    async exportCsv() {
      const now = Date.now()
      const [l, e] = await Promise.all([db().listLots(), db().listEvents()])
      const n = e.filter(x => x.type === 'mesure').length
      if (!n) return 'Aucune mesure à exporter.'
      try { await shareTextFile(backupFileName(now, 'csv'), '\uFEFF' + measuresCsv(l, e), 'text/csv', 'Mesures Fermentation Lab') } catch (err) { if (isShareCancel(err)) return 'Export annulé.'; throw err }
      return `Export CSV prêt : ${n} mesure${n > 1 ? 's' : ''}.`
    },
    async exportTrainingLab() {
      const now = Date.now()
      const [l, e] = await Promise.all([db().listLots(), db().listEvents()])
      if (!l.length) return 'Aucun lot à exporter.'
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      const x = buildExchange(l, e, now, tz, APP_VERSION)
      try { await shareTextFile(exchangeFileName(now), JSON.stringify(x, null, 1), 'application/json', 'Fermentation Lab pour Training Lab') } catch (err) { if (isShareCancel(err)) return 'Export annulé.'; throw err }
      const nb = x.batches.length, nv = x.volumes.length
      return `Export Training Lab prêt : ${nb} lot${nb > 1 ? 's' : ''}, ${nv} volume${nv > 1 ? 's' : ''} disponible${nv > 1 ? 's' : ''}.`
    },
    importFile: async text => applyImport(parseBackup(text)),
  }

  /** Import en ajout seul (fichier choisi ou sauvegarde automatique). */
  async function applyImport(data: BackupData): Promise<string> {
    const [l, e, c, ce, r, rv, ig, sm, sh, fv] = await Promise.all([db().listLots(), db().listEvents(), db().listCultures(), db().listCultureEvents(), db().listRecipes(), db().listRecipeVersions(), db().listIngredients(), db().listStockMoves(), db().listShopping(), db().listFavorites()])
    const plan = planImport(data, { lotIds: l.map(x => x.id), eventIds: e.map(x => x.id), cultureIds: c.map(x => x.id), cultureEventIds: ce.map(x => x.id), recipeIds: r.map(x => x.id), recipeVersionIds: rv.map(x => x.id), ingredientIds: ig.map(x => x.id), stockMoveIds: sm.map(x => x.id), shoppingIds: sh.map(x => x.id), favoriteIds: fv.map(x => x.id) })
    await db().importData(plan.lots, plan.events, plan.cultures, plan.cultureEvents, plan.recipes, plan.recipeVersions, { ingredients: plan.ingredients, stockMoves: plan.stockMoves, shopping: plan.shopping, favorites: plan.favorites })
    // Installation vide : les réglages de la sauvegarde sont repris aussi.
    if (l.length === 0) await db().putSettings(data.settings)
    const fresh = await reload()
    if (fresh) await syncAll().catch(() => {})
    const skipped = plan.skippedLots ? ` ${plan.skippedLots} lot${plan.skippedLots > 1 ? 's' : ''} déjà présent${plan.skippedLots > 1 ? 's' : ''}, ignoré${plan.skippedLots > 1 ? 's' : ''}.` : ''
    const hotel = (plan.cultures.length ? `, ${plan.cultures.length} culture${plan.cultures.length > 1 ? 's' : ''}` : '')
      + (plan.recipes.length ? `, ${plan.recipes.length} recette${plan.recipes.length > 1 ? 's' : ''}` : '')
      + (plan.ingredients.length ? `, ${plan.ingredients.length} ingrédient${plan.ingredients.length > 1 ? 's' : ''}` : '')
      + (plan.favorites.length ? `, ${plan.favorites.length} favori${plan.favorites.length > 1 ? 's' : ''}` : '')
    return `Import réussi : ${plan.lots.length} lot${plan.lots.length > 1 ? 's' : ''}${hotel} et ${plan.events.length} événement${plan.events.length > 1 ? 's' : ''} ajoutés.${skipped}`
  }

  /* ---- sauvegarde automatique quotidienne (deux fichiers alternés) ---- */
  const loadAll = async (): Promise<BackupData> => {
    const [l, e, st, c, ce, r, rv, ig, sm, sh, fv] = await Promise.all([db().listLots(), db().listEvents(), db().getSettings(), db().listCultures(), db().listCultureEvents(), db().listRecipes(), db().listRecipeVersions(), db().listIngredients(), db().listStockMoves(), db().listShopping(), db().listFavorites()])
    return { lots: l, events: e, settings: st, cultures: c, cultureEvents: ce, recipes: r, recipeVersions: rv, ingredients: ig, stockMoves: sm, shopping: sh, favorites: fv }
  }
  const refreshAuto = useCallback(async (extra?: Partial<AutoInfo>) => {
    try {
      const loc = await autoLocation()
      const best = latest(await readSlots(loc.store))
      setAuto(a => ({ ...a, location: loc.label, survivesUninstall: loc.survivesUninstall, last: best ? { seq: best.seq, savedAt: best.savedAt, file: best.name, lots: best.lots } : null, ...extra }))
    } catch (err) { setAuto(a => ({ ...a, error: errText(err) })) }
  }, [])
  const autoRunning = useRef(false)
  const runAuto = useCallback(async (force = false) => {
    if (autoRunning.current) return
    autoRunning.current = true
    try {
      const loc = await autoLocation()
      const r = force ? await writeAutoBackup(loc.store, await loadAll(), Date.now()) : await autoBackupIfDue(loc.store, loadAll, Date.now())
      await refreshAuto({ error: undefined })
      return r
    } catch (err) {
      setAuto(a => ({ ...a, error: errText(err) }))
      throw err
    } finally { autoRunning.current = false }
  }, [refreshAuto])
  const autoActions: AutoActions = {
    async now() {
      const r = await runAuto(true)
      return r ? `Sauvegarde n° ${r.seq} écrite (${r.name}).` : 'Sauvegarde déjà en cours.'
    },
    async restore() {
      const loc = await autoLocation()
      const best = latest(await readSlots(loc.store))
      if (!best) throw new Error(`Aucune sauvegarde automatique lisible (emplacement : ${loc.label}). Utilise « Importer une sauvegarde » et choisis le fichier fermentation-lab-auto-a.json ou -b.json.`)
      const msg = `Sauvegarde n° ${best.seq} du ${fmtDate(Date.parse(best.savedAt))}. ${await applyImport(best.data)}`
      await refreshAuto({ error: undefined })
      return msg
    },
  }
  // Au lancement, au retour dans l'application et toutes les heures : sauvegarde si la dernière date d'un autre jour.
  useEffect(() => {
    if (loading || loadError) return
    const tick = () => { runAuto().catch(() => {}) }
    tick()
    const t = setInterval(tick, 3_600_000)
    const onVis = () => { if (document.visibilityState === 'visible') tick() }
    document.addEventListener('visibilitychange', onVis)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis) }
  }, [loading, loadError, runAuto])

  const tab: Tab = 'from' in view ? view.from : view.name
  const go = (v: View) => { setView(v); window.scrollTo(0, 0) }
  // TalkBack : à chaque changement d'écran, le focus passe sur le titre (sinon il reste sur un bouton disparu).
  const viewKey = view.name + ('id' in view ? `:${view.id}` : 'recipeId' in view ? `:${view.recipeId}` : 'ingredientId' in view ? `:${view.ingredientId}` : '')
  const firstView = useRef(true)
  useEffect(() => {
    if (firstView.current) { firstView.current = false; return }
    const h = document.querySelector<HTMLElement>('main h1')
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }) }
  }, [viewKey])
  const open = (id: string) => go({ name: 'detail', id, from: tab })
  const newLot = () => go({ name: 'new', from: tab })
  const current = 'id' in view ? lots.find(l => l.id === view.id) : undefined

  let content
  if (loading) content = <div className="loading">Chargement…</div>
  else if (loadError) {
    content = (
      <div className="error-state" role="alert">
        <DatabaseZap size={36} />
        <h2>Lecture des données impossible</h2>
        <p className="meta">Tes lots ne sont pas effacés : la base n’a pas pu être ouverte.</p>
        <code>{loadError}</code>
        <button onClick={() => { setLoading(true); reload() }}>Réessayer</button>
      </div>
    )
  } else if ((view.name === 'detail' || view.name === 'measure') && !current) {
    content = <Empty action={<button onClick={() => go({ name: tab })}>Retour</button>}>Ce lot est introuvable.</Empty>
  } else if (view.name === 'detail' && current) {
    content = (
      <Detail lot={current} events={byLot.get(current.id) ?? []} now={now} q10={settings.q10} back={() => go({ name: view.from })}
        onAddMeasure={() => go({ name: 'measure', id: current.id, from: view.from })}
        photoVersion={photoVersion}
        onAddPhoto={async f => {
          const bad = checkImageFile(f)
          if (bad) { setToast(bad); return }
          await guard('Photo non enregistrée', async () => {
            const { full, thumb } = await makeImages(f)
            const id = uid(), at = Date.now()
            await db().addPhoto({ id, lotId: current.id, at, blob: full.blob, width: full.width, height: full.height },
              { id, lotId: current.id, at, blob: thumb.blob, width: thumb.width, height: thumb.height },
              { id: uid(), lotId: current.id, at, type: 'photo', photoId: id, text: 'Photo ajoutée' })
          })
          setPhotoVersion(v => v + 1)
        }}
        onDeletePhoto={async id => {
          await guard('Suppression impossible', async () => {
            await db().deletePhoto(id)
            await db().addEvent({ id: uid(), lotId: current.id, at: Date.now(), type: 'note', text: 'Photo supprimée' })
          })
          setPhotoVersion(v => v + 1)
        }}
        onQuickSave={async e => {
          let ok = false
          await guard('Mesure non enregistrée', async () => { await db().addEvent({ ...e, id: uid() }); ok = true })
          return ok
        }}
        onStage={to => update(moveToStage(current, to, Date.now()), `Étape : ${STAGE_TEXT[to]}`)}
        onFail={(reason, note) => update(markFailed(current, Date.now(), reason, note), `Lot raté : ${reason}${note.trim() ? ` · ${note.trim()}` : ''}`, 'echec')}
        onExportPdf={async () => {
          const at = Date.now()
          const thumbs = await db().listThumbs(current.id).catch(() => [] as Photo[])
          const { lotPdf, MAX_PHOTOS, pdfFileName } = await import('./lotReport.ts')
          const photos = await Promise.all(thumbs.slice(-MAX_PHOTOS).map(async t => ({ at: t.at, jpeg: new Uint8Array(await t.blob.arrayBuffer()) })))
          const bytes = lotPdf({ lot: current, events: byLot.get(current.id) ?? [], photos, now: at, q10: settings.q10, fmt: fmtDate })
          try { await shareBinaryFile(pdfFileName(current, at), bytes, 'application/pdf', `Fiche ${current.name}`) } catch (err) { if (isShareCancel(err)) return 'Export annulé.'; throw err }
          return `Fiche PDF prête (${Math.max(1, Math.round(bytes.length / 1024))} Ko).`
        }}
        onExportMarkdown={async () => {
          const at = Date.now()
          const { lotMarkdown, markdownFileName } = await import('./lotMarkdown.ts')
          const r = recipes.find(x => x.id === current.recipeId)
          const v = recipeVersions.find(x => x.id === current.recipeVersionId)
          const cult = stocks.find(x => x.id === current.cultureId)
          const stock = stockMoves.filter(m => m.lotId === current.id && m.reason === 'lot').flatMap(m => {
            const it = ingredients.find(i => i.id === m.ingredientId)
            return it ? [{ name: it.name, qty: fmtQty(-m.delta, it.unit) }] : []
          })
          const photoCount = await db().listThumbs(current.id).then(t => t.length).catch(() => 0)
          const text = lotMarkdown({ lot: current, events: byLot.get(current.id) ?? [], now: at, q10: settings.q10, fmt: fmtDateLong,
            recipe: r && v ? { name: r.name, n: v.n, change: v.change } : null, culture: cult ? { name: cult.name } : null, stock, photoCount })
          try { await shareTextFile(markdownFileName(current, at), text, 'text/markdown', `Fiche ${current.name}`) } catch (err) { if (isShareCancel(err)) return 'Export annulé.'; throw err }
          return `Fiche Markdown prête (${text.split('\n').length} lignes).`
        }}
        recipe={(() => {
          const r = recipes.find(x => x.id === current.recipeId)
          const v = recipeVersions.find(x => x.id === current.recipeVersionId)
          return r ? { name: r.name, n: v?.n ?? null } : null
        })()}
        onContinuous={async draft => {
          let ok = false
          await guard(draft.type === 'recolte' ? 'Prélèvement non enregistré' : 'Réapprovisionnement non enregistré', async () => {
            const e: LotEvent = { ...draft, id: uid(), lotId: current.id, at: Date.now() }
            await db().addEvent(e)
            ok = true
            const used = refillMoves(e, ingredients, uid)
            if (used.length) {
              try { await db().addStockMoves(used); setToast(consumptionText(used, ingredients)) } catch (err) { setToast(`Ajout enregistré, stock non décompté : ${errText(err)}`) }
            }
          })
          return ok
        }}
        onOpenRecipe={() => current.recipeId && go({ name: 'recipe', recipeId: current.recipeId, from: view.from })}
        onSaveAsRecipe={() => go({ name: 'recipeEdit', fromLotId: current.id, recipeId: recipes.some(r => r.id === current.recipeId) ? current.recipeId : undefined, from: view.from })}
        onStartDate={async t => {
          try {
            const next = changeStartDate(current, t, Date.now())
            await update(next, `Date de démarrage modifiée : ${fmtDate(current.startedAt)} → ${fmtDate(t)}`, 'note')
            return null
          } catch (err) { return errText(err) }
        }} />
    )
  } else if (view.name === 'measure' && current) {
    content = (
      <AddMeasure lot={current} back={() => go({ name: 'detail', id: current.id, from: view.from })}
        onSave={async e => {
          let ok = false
          await guard('Mesure non enregistrée', async () => { await db().addEvent({ ...e, id: uid() }); ok = true })
          if (ok) { sounds.play('success'); go({ name: 'detail', id: current.id, from: view.from }) }
        }} />
    )
  } else if (view.name === 'recipes') content = <Recipes recipes={recipes} versions={recipeVersions} lots={lots} back={() => go({ name: view.from })} open={id => go({ name: 'recipe', recipeId: id, from: view.from })} onNew={() => go({ name: 'recipeEdit', from: view.from })} onStart={startRecipe}
    onStock={() => go({ name: 'stock', from: view.from })} onShopping={() => go({ name: 'shopping', from: view.from })} />
  else if (view.name === 'stock') content = <Stock items={ingredients} moves={stockMoves} back={() => go({ name: 'recipes', from: view.from })} open={id => go({ name: 'ingredient', ingredientId: id, from: view.from })} onShopping={() => go({ name: 'shopping', from: view.from })} onAdd={addIngredient} />
  else if (view.name === 'ingredient') {
    const it = ingredients.find(x => x.id === view.ingredientId)
    content = !it ? <Empty action={<button onClick={() => go({ name: 'stock', from: view.from })}>Retour</button>}>Cet ingrédient est introuvable.</Empty> : (
      <IngredientDetail key={it.id} item={it} items={ingredients} moves={stockMoves} lots={lots} back={() => go({ name: 'stock', from: view.from })} openLot={id => go({ name: 'detail', id, from: view.from })}
        onMove={(reason, qty, note) => stockMove(it, reason, qty, note)} onUpdate={async i => { await guard('Ingrédient non enregistré', () => db().putIngredient(i)) }} />
    )
  } else if (view.name === 'shopping') content = <Shopping items={ingredients} moves={stockMoves} recipes={recipes} versions={recipeVersions} lots={lots} extra={shopping} plan={plan} setPlan={setPlan}
    back={() => go(view.from === 'today' ? { name: 'today' } : { name: 'recipes', from: view.from })} openStock={() => go({ name: 'stock', from: view.from })}
    onBought={async (line, qty) => { const it = ingredients.find(x => x.id === line.ingredientId); if (it) await stockMove(it, 'achat', qty, 'Depuis la liste de courses') }}
    onAddExtra={async text => { let ok = false; await guard('Ligne non enregistrée', async () => { await db().putShopping({ id: uid(), text, createdAt: Date.now() }); ok = true }); return ok }}
    onToggleExtra={async x => { setShopping(list => list.map(y => (y.id === x.id ? { ...y, done: !x.done } : y))); await guard('Ligne non enregistrée', () => db().putShopping({ ...x, done: !x.done })) }}
    onClearDone={async () => { await guard('Effacement impossible', () => db().deleteShopping(shopping.filter(x => x.done).map(x => x.id))) }}
    onShare={shareShopping} />
  else if (view.name === 'recipe') {
    const r = recipes.find(x => x.id === view.recipeId)
    content = !r ? <Empty action={<button onClick={() => go({ name: 'recipes', from: view.from })}>Retour</button>}>Cette recette est introuvable.</Empty> : (
      <RecipeDetail recipe={r} versions={recipeVersions} lots={lots} events={byLot} covers={covers} now={now} back={() => go({ name: 'recipes', from: view.from })}
        onStart={startRecipe} onEdit={() => go({ name: 'recipeEdit', recipeId: r.id, from: view.from })}
        onArchive={async archived => { await guard('Recette non enregistrée', () => db().putRecipe({ ...r, archived })) }}
        openLot={id => go({ name: 'detail', id, from: view.from })} />
    )
  } else if (view.name === 'recipeEdit') {
    const r = view.recipeId ? recipes.find(x => x.id === view.recipeId) : undefined
    const lot = view.fromLotId ? lots.find(x => x.id === view.fromLotId) : undefined
    const last = r ? latestVersion(recipeVersions, r.id) : undefined
    const initial = lot ? formFromLot(lot) : r && last ? formFrom(r.culture, last) : undefined
    const back = () => go(lot ? { name: 'detail', id: lot.id, from: view.from } : r ? { name: 'recipe', recipeId: r.id, from: view.from } : { name: 'recipes', from: view.from })
    content = <RecipeEditor key={`${view.recipeId}:${view.fromLotId}`} recipe={r} initial={initial} culture={view.culture} fromLot={lot} back={back} onSave={input => saveRecipe({ recipeId: r?.id, fromLotId: lot?.id }, input, view.from)} />
  } else if (view.name === 'new') content = <NewLot count={lots.length} stocks={stocks} suggest={c => suggestDuration(lots, byLot, c)} onCreate={create} onCancel={() => go({ name: view.from })}
    quick={<QuickRecipes recipes={recipes} versions={recipeVersions} lots={lots} onStart={startRecipe} onAll={() => go({ name: 'recipes', from: view.from })} />} />
  else if (view.name === 'today') content = <Today lots={lots} events={byLot} now={now} open={open} onNew={newLot} covers={covers} stocks={stocks} stockEvents={stockEvents} openHotel={() => go({ name: 'hotel', from: 'today' })} openStock={id => go({ name: 'culture', cultureId: id, from: 'today' })} restock={restock} openShopping={() => go({ name: 'shopping', from: 'today' })} />
  else if (view.name === 'hotel') content = <Hotel stocks={stocks} events={stockEvents} now={now} back={() => go({ name: view.from })} open={id => go({ name: 'culture', cultureId: id, from: view.from })} onCreate={createStock} />
  else if (view.name === 'culture') {
    const c = stocks.find(x => x.id === view.cultureId)
    content = !c ? <Empty action={<button onClick={() => go({ name: 'hotel', from: view.from })}>Retour</button>}>Cette culture est introuvable.</Empty> : (
      <CultureDetail c={c} events={stockEvents.filter(e => e.cultureId === c.id)} lots={lots} now={now} back={() => go({ name: 'hotel', from: view.from })}
        openLot={id => go({ name: 'detail', id, from: view.from })}
        onEvent={e => stockEvent(c.id, e)} onUpdate={updateStock} />
    )
  }
  else if (view.name === 'lots') content = <Lots lots={lots} events={byLot} now={now} open={open} onNew={newLot} covers={covers} onCompare={ids => go({ name: 'compare', ids, from: 'lots' })} onFailed={() => go({ name: 'failed', from: 'lots' })} onCalendar={() => go({ name: 'calendar', from: 'lots' })} onRecipes={() => go({ name: 'recipes', from: 'lots' })} />
  else if (view.name === 'calendar') content = <Calendar lots={lots} events={events} stocks={stocks} stockEvents={stockEvents} now={now} back={() => go({ name: view.from })} openLot={id => go({ name: 'detail', id, from: 'lots' })} openStock={id => go({ name: 'culture', cultureId: id, from: 'lots' })} />
  else if (view.name === 'failed') content = <Failed lots={lots} back={() => go({ name: view.from })} open={id => go({ name: 'detail', id, from: 'lots' })} />
  else if (view.name === 'compare') content = <Compare lots={view.ids.map(id => lots.find(l => l.id === id)).filter((l): l is Lot => !!l)} events={byLot} back={() => go({ name: view.from })} />
  else if (view.name === 'science') content = <Suspense fallback={<p className="meta" role="status">Chargement…</p>}><Science now={now} /></Suspense>
  else content = <Settings settings={settings} perm={perm} onPerm={setPerm} onChange={saveSettings} backup={backup} auto={auto} autoActions={autoActions} />

  const showBanner = !loading && !loadError && view.name !== 'settings' && (view.name === 'today' || view.name === 'lots' || view.name === 'detail')
  return (
    <div className="app">
      <Splash ready={!loading} />
      <main>
        {showBanner && <PermissionBanner perm={perm} onAsk={async () => setPerm(await requestPermission())} />}
        <div className="view" key={loading ? 'loading' : viewKey}>{content}</div>
      </main>
      {toast && <div className="toast" role="alert" onClick={() => setToast('')}>{toast}</div>}
      <nav className="tabs"><div>
        {([['today', 'Aujourd’hui', Home], ['lots', 'Lots', FlaskConical], ['science', 'Science', BookOpen], ['settings', 'Réglages', SlidersHorizontal]] as const).map(([k, l, Icon]) => (
          <button key={k} className={`tab ${tab === k ? 'on' : ''}`} aria-current={tab === k ? 'page' : undefined} onClick={() => go({ name: k })}><Icon size={22} />{l}</button>
        ))}
      </div></nav>
    </div>
  )
}
