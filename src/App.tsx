import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, DatabaseZap, FlaskConical, Home, SlidersHorizontal } from 'lucide-react'
import { db } from './db.ts'
import { changeStartDate, markFailed, moveToStage } from './lots.ts'
import { DEFAULT_SETTINGS, resolveTheme } from './settings.ts'
import { permissionState, requestPermission, setupActions, syncAllReminders, syncCultureReminders, syncLotReminders, type PermState } from './notify.ts'
import { fmtDate } from './format.ts'
import { backupFileName, buildBackup, measuresCsv, parseBackup, planImport, type BackupData } from './backup.ts'
import { autoBackupIfDue, latest, readSlots, writeAutoBackup } from './autobackup.ts'
import { autoLocation } from './autostore.ts'
import { isShareCancel, shareBinaryFile, shareTextFile } from './files.ts'
import { Empty, PermissionBanner } from './ui.tsx'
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
// Chargés à la demande : ni l'onglet Science ni le générateur PDF ne ralentissent le démarrage.
const Science = lazy(() => import('./screens/Science.tsx').then(m => ({ default: m.Science })))
import type { CultureEvent, CultureStock, Lot, LotEvent, Photo, Settings as S, Stage } from './types.ts'
import { checkImageFile, makeImages } from './photos.ts'

type Tab = 'today' | 'lots' | 'science' | 'settings'
type View = { name: Tab } | { name: 'new'; from: Tab } | { name: 'detail'; id: string; from: Tab } | { name: 'measure'; id: string; from: Tab } | { name: 'compare'; ids: string[]; from: Tab } | { name: 'hotel'; from: Tab } | { name: 'failed'; from: Tab } | { name: 'calendar'; from: Tab } | { name: 'culture'; cultureId: string; from: Tab }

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
      const [l, e, s, c, ce] = await Promise.all([db().listLots(), db().listEvents(), db().getSettings(), db().listCultures(), db().listCultureEvents()])
      setLots(l); setEvents(e); setSettings(s); setStocks(c); setStockEvents(ce); setLoadError(null)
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
    try { await fn() } catch (err) { setToast(`${label} : ${errText(err)}`) }
    await reload()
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

  const byLot = useMemo(() => {
    const m = new Map<string, LotEvent[]>()
    for (const e of events) m.set(e.lotId, [...(m.get(e.lotId) ?? []), e])
    return m
  }, [events])

  async function create(lot: Lot) {
    let ok = false
    await guard('Création impossible', async () => {
      await db().putLot(lot)
      await db().addEvent({ id: uid(), lotId: lot.id, at: lot.startedAt, type: 'demarrage', text: 'Démarrage du lot' })
      ok = true
      let p = perm
      if (p === 'prompt') { p = await requestPermission(); setPerm(p) }
      await syncLotReminders(lot, advance())
    })
    if (ok) setView({ name: 'detail', id: lot.id, from: 'today' })
  }

  async function update(next: Lot, text: string, type: LotEvent['type'] = 'etape') {
    await guard('Modification impossible', async () => {
      await db().putLot(next)
      await db().addEvent({ id: uid(), lotId: next.id, at: Date.now(), type, text })
      await syncLotReminders(next, advance())
    })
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

  const backup: BackupActions = {
    async exportJson() {
      const now = Date.now()
      const [l, e, st, c, ce] = await Promise.all([db().listLots(), db().listEvents(), db().getSettings(), db().listCultures(), db().listCultureEvents()])
      try {
        await shareTextFile(backupFileName(now, 'json'), JSON.stringify(buildBackup({ lots: l, events: e, cultures: c, cultureEvents: ce, settings: st }, now), null, 1), 'application/json', 'Sauvegarde Fermentation Lab')
      } catch (err) { if (isShareCancel(err)) return 'Export annulé.'; throw err }
      return `Export prêt : ${l.length} lot${l.length > 1 ? 's' : ''}, ${e.length} événement${e.length > 1 ? 's' : ''}.`
    },
    async exportCsv() {
      const now = Date.now()
      const [l, e] = await Promise.all([db().listLots(), db().listEvents()])
      const n = e.filter(x => x.type === 'mesure').length
      if (!n) return 'Aucune mesure à exporter.'
      try { await shareTextFile(backupFileName(now, 'csv'), '\uFEFF' + measuresCsv(l, e), 'text/csv', 'Mesures Fermentation Lab') } catch (err) { if (isShareCancel(err)) return 'Export annulé.'; throw err }
      return `Export CSV prêt : ${n} mesure${n > 1 ? 's' : ''}.`
    },
    importFile: async text => applyImport(parseBackup(text)),
  }

  /** Import en ajout seul (fichier choisi ou sauvegarde automatique). */
  async function applyImport(data: BackupData): Promise<string> {
    const [l, e, c, ce] = await Promise.all([db().listLots(), db().listEvents(), db().listCultures(), db().listCultureEvents()])
    const plan = planImport(data, { lotIds: l.map(x => x.id), eventIds: e.map(x => x.id), cultureIds: c.map(x => x.id), cultureEventIds: ce.map(x => x.id) })
    await db().importData(plan.lots, plan.events, plan.cultures, plan.cultureEvents)
    // Installation vide : les réglages de la sauvegarde sont repris aussi.
    if (l.length === 0) await db().putSettings(data.settings)
    const fresh = await reload()
    if (fresh) await syncAll().catch(() => {})
    const skipped = plan.skippedLots ? ` ${plan.skippedLots} lot${plan.skippedLots > 1 ? 's' : ''} déjà présent${plan.skippedLots > 1 ? 's' : ''}, ignoré${plan.skippedLots > 1 ? 's' : ''}.` : ''
    const hotel = plan.cultures.length ? `, ${plan.cultures.length} culture${plan.cultures.length > 1 ? 's' : ''}` : ''
    return `Import réussi : ${plan.lots.length} lot${plan.lots.length > 1 ? 's' : ''}${hotel} et ${plan.events.length} événement${plan.events.length > 1 ? 's' : ''} ajoutés.${skipped}`
  }

  /* ---- sauvegarde automatique quotidienne (deux fichiers alternés) ---- */
  const loadAll = async (): Promise<BackupData> => {
    const [l, e, st, c, ce] = await Promise.all([db().listLots(), db().listEvents(), db().getSettings(), db().listCultures(), db().listCultureEvents()])
    return { lots: l, events: e, settings: st, cultures: c, cultureEvents: ce }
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
  const viewKey = view.name + ('id' in view ? `:${view.id}` : '')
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
          if (ok) go({ name: 'detail', id: current.id, from: view.from })
        }} />
    )
  } else if (view.name === 'new') content = <NewLot count={lots.length} stocks={stocks} suggest={c => suggestDuration(lots, byLot, c)} onCreate={create} onCancel={() => go({ name: view.from })} />
  else if (view.name === 'today') content = <Today lots={lots} events={byLot} now={now} open={open} onNew={newLot} covers={covers} stocks={stocks} stockEvents={stockEvents} openHotel={() => go({ name: 'hotel', from: 'today' })} openStock={id => go({ name: 'culture', cultureId: id, from: 'today' })} />
  else if (view.name === 'hotel') content = <Hotel stocks={stocks} events={stockEvents} now={now} back={() => go({ name: view.from })} open={id => go({ name: 'culture', cultureId: id, from: view.from })} onCreate={createStock} />
  else if (view.name === 'culture') {
    const c = stocks.find(x => x.id === view.cultureId)
    content = !c ? <Empty action={<button onClick={() => go({ name: 'hotel', from: view.from })}>Retour</button>}>Cette culture est introuvable.</Empty> : (
      <CultureDetail c={c} events={stockEvents.filter(e => e.cultureId === c.id)} lots={lots} now={now} back={() => go({ name: 'hotel', from: view.from })}
        openLot={id => go({ name: 'detail', id, from: view.from })}
        onEvent={e => stockEvent(c.id, e)} onUpdate={updateStock} />
    )
  }
  else if (view.name === 'lots') content = <Lots lots={lots} events={byLot} now={now} open={open} onNew={newLot} covers={covers} onCompare={ids => go({ name: 'compare', ids, from: 'lots' })} onFailed={() => go({ name: 'failed', from: 'lots' })} onCalendar={() => go({ name: 'calendar', from: 'lots' })} />
  else if (view.name === 'calendar') content = <Calendar lots={lots} events={events} stocks={stocks} stockEvents={stockEvents} now={now} back={() => go({ name: view.from })} openLot={id => go({ name: 'detail', id, from: 'lots' })} openStock={id => go({ name: 'culture', cultureId: id, from: 'lots' })} />
  else if (view.name === 'failed') content = <Failed lots={lots} back={() => go({ name: view.from })} open={id => go({ name: 'detail', id, from: 'lots' })} />
  else if (view.name === 'compare') content = <Compare lots={view.ids.map(id => lots.find(l => l.id === id)).filter((l): l is Lot => !!l)} events={byLot} back={() => go({ name: view.from })} />
  else if (view.name === 'science') content = <Suspense fallback={<p className="meta" role="status">Chargement…</p>}><Science now={now} /></Suspense>
  else content = <Settings settings={settings} perm={perm} onPerm={setPerm} onChange={saveSettings} backup={backup} auto={auto} autoActions={autoActions} />

  const showBanner = !loading && !loadError && view.name !== 'settings' && (view.name === 'today' || view.name === 'lots' || view.name === 'detail')
  return (
    <div className="app">
      <main>
        {showBanner && <PermissionBanner perm={perm} onAsk={async () => setPerm(await requestPermission())} />}
        {content}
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
