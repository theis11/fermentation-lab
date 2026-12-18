import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bell, ChevronLeft, FlaskConical, Plus, BookOpen, SlidersHorizontal, Home } from 'lucide-react'
import { addEvent, listEvents, listLots, putLot } from './db.ts'
import { CULTURES, PROFILES } from './profiles.ts'
import { computeStatus, formatDuration, lastMeasure, sortByUrgency, type Status } from './status.ts'
import { cancelLotReminders, permissionState, requestPermission, scheduleTest, setupActions, syncLotReminders, type PermState } from './notify.ts'
import { PhChart } from './Chart.tsx'
import type { Culture, Lot, LotEvent, Stage } from './types.ts'

type View = { name: 'today' } | { name: 'lots' } | { name: 'new' } | { name: 'detail'; id: string } | { name: 'science' } | { name: 'settings' }

const uid = () => crypto.randomUUID()
const fmtDate = (t: number) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const num = (s: string) => { const n = parseFloat(s.replace(',', '.')); return Number.isFinite(n) ? n : undefined }

function LotCard({ lot, events, now, onOpen }: { lot: Lot; events: LotEvent[]; now: number; onOpen: () => void }) {
  const st = computeStatus(lot, events, now)
  const c = CULTURES[lot.culture]
  const m = lastMeasure(events)
  const meta = [m?.ph != null ? `pH ${String(m.ph).replace('.', ',')}` : null, m?.tempC != null ? `${m.tempC} °C` : `${lot.tempC} °C`, st.nextAt ? `dans ${formatDuration((st.nextAt - now) / 3_600_000)}` : null].filter(Boolean).join('  ·  ')
  return (
    <button className="card lot" onClick={onOpen}>
      <div className="row">
        <span className="dot" style={{ background: c.color }} />
        <div className="grow"><div className="t">{lot.name}</div><div className="s">{c.label} · {formatDuration(st.elapsedH)}</div></div>
        <span className={`pill ${st.tone}`}>{st.label}</span>
      </div>
      <div className="track"><i style={{ width: `${Math.round(st.progress * 100)}%`, background: c.color }} /></div>
      <div className="meta">{meta}</div>
      {st.flags.includes('ph-high') && <div className="warn">pH au-dessus du seuil : produit peut-être pas assez acide.</div>}
      {st.flags.includes('too-acid') && <div className="warn">pH très bas : produit très acide.</div>}
    </button>
  )
}

function Today({ lots, events, now, open, go }: { lots: Lot[]; events: Map<string, LotEvent[]>; now: number; open: (id: string) => void; go: (v: View) => void }) {
  const active = sortByUrgency(lots.filter(l => l.stage !== 'done').map(l => ({ lot: l, status: computeStatus(l, events.get(l.id) ?? [], now) as Status })))
  const late = active.filter(a => a.status.key === 'late').length
  return (
    <>
      <div className="head">
        <div><p className="date">{new Date(now).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>Aujourd’hui</h1></div>
        <button className="fab" aria-label="Nouveau lot" onClick={() => go({ name: 'new' })}><Plus size={24} /></button>
      </div>
      {active.length === 0 ? (
        <div className="empty">Aucun lot en cours.<br />Appuie sur + pour démarrer ton premier lot.</div>
      ) : (
        <>
          <p className="meta">{active.length} lot{active.length > 1 ? 's' : ''} actif{active.length > 1 ? 's' : ''}{late ? ` · ${late} à contrôler` : ''}</p>
          <div className="section">À faire maintenant</div>
          {active.map(a => <LotCard key={a.lot.id} lot={a.lot} events={events.get(a.lot.id) ?? []} now={now} onOpen={() => open(a.lot.id)} />)}
        </>
      )}
    </>
  )
}

function Lots({ lots, events, now, open }: { lots: Lot[]; events: Map<string, LotEvent[]>; now: number; open: (id: string) => void }) {
  const done = lots.filter(l => l.stage === 'done').sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))
  return (
    <>
      <div className="head"><h1>Lots</h1></div>
      {done.length === 0 ? <div className="empty">Les lots terminés apparaîtront ici.</div> : done.map(l => <LotCard key={l.id} lot={l} events={events.get(l.id) ?? []} now={now} onOpen={() => open(l.id)} />)}
    </>
  )
}

function NewLot({ count, onCreate, onCancel }: { count: number; onCreate: (l: Lot) => void; onCancel: () => void }) {
  const [culture, setCulture] = useState<Culture>('kombucha')
  const [name, setName] = useState('')
  const [temp, setTemp] = useState('')
  const [vol, setVol] = useState('')
  const c = CULTURES[culture]
  function submit() {
    const now = Date.now()
    onCreate({
      id: uid(), culture, name: name.trim() || `${c.label} #${count + 1}`, startedAt: now, stage: 'f1', stageStartedAt: now,
      tempC: num(temp) ?? c.defaultTempC, volumeL: num(vol), profile: { ...PROFILES[culture] },
    })
  }
  return (
    <>
      <button className="back" onClick={onCancel}><ChevronLeft size={20} />Retour</button>
      <div className="head"><h1>Nouveau lot</h1></div>
      <div className="pick">
        {(Object.keys(CULTURES) as Culture[]).map(k => (
          <button key={k} className={culture === k ? 'on' : ''} style={{ ['--c' as string]: CULTURES[k].color }} onClick={() => setCulture(k)}>
            {CULTURES[k].label}<small>{CULTURES[k].hint}</small>
          </button>
        ))}
      </div>
      <label className="field">Nom<input value={name} onChange={e => setName(e.target.value)} placeholder={`${c.label} #${count + 1}`} /></label>
      <div className="two">
        <label className="field">Température prévue (°C)<input inputMode="decimal" value={temp} onChange={e => setTemp(e.target.value)} placeholder={String(c.defaultTempC)} /></label>
        <label className="field">Volume (L)<input inputMode="decimal" value={vol} onChange={e => setVol(e.target.value)} placeholder="facultatif" /></label>
      </div>
      <div className="btns"><button onClick={submit}>Démarrer le lot</button></div>
    </>
  )
}

const NEXT: Record<Culture, Partial<Record<Stage, { to: Stage; label: string }>>> = {
  kombucha: { f1: { to: 'f2', label: 'Passer en seconde fermentation' }, f2: { to: 'fridge', label: 'Mettre au frais' }, fridge: { to: 'done', label: 'Marquer comme terminé' } },
  kefir: { f1: { to: 'fridge', label: 'Filtrer et mettre au frais' }, fridge: { to: 'done', label: 'Marquer comme terminé' } },
  yogurt: { f1: { to: 'fridge', label: 'Mettre au frais' }, fridge: { to: 'done', label: 'Marquer comme terminé' } },
}

function Detail({ lot, events, now, back, onStage, onFail, onMeasure }: {
  lot: Lot; events: LotEvent[]; now: number; back: () => void
  onStage: (to: Stage) => void; onFail: () => void
  onMeasure: (ph?: number, tempC?: number, text?: string) => void
}) {
  const st = computeStatus(lot, events, now)
  const c = CULTURES[lot.culture]
  const m = lastMeasure(events)
  const [ph, setPh] = useState('')
  const [temp, setTemp] = useState('')
  const [note, setNote] = useState('')
  const next = NEXT[lot.culture][lot.stage]
  const sorted = [...events].sort((a, b) => b.at - a.at)
  function save() {
    const p = num(ph), t = num(temp)
    if (p == null && t == null && !note.trim()) return
    onMeasure(p, t, note.trim() || undefined)
    setPh(''); setTemp(''); setNote('')
  }
  return (
    <>
      <button className="back" onClick={back}><ChevronLeft size={20} />Retour</button>
      <div className="head"><div><h1 style={{ fontSize: '1.5rem' }}>{lot.name}</h1><p className="date">{c.label} · démarré le {fmtDate(lot.startedAt)}</p></div><span className={`pill ${st.tone}`}>{st.label}</span></div>
      <div className="tiles">
        <div className="tile"><small>pH</small><b>{m?.ph != null ? String(m.ph).replace('.', ',') : '—'}</b></div>
        <div className="tile"><small>Température</small><b>{m?.tempC ?? lot.tempC} °C</b></div>
        <div className="tile"><small>{st.nextAt ? 'Prochain palier' : 'Durée'}</small><b>{st.nextAt ? formatDuration((st.nextAt - now) / 3_600_000) : formatDuration(st.elapsedH)}</b></div>
      </div>
      {st.flags.includes('ph-high') && <p className="warn">pH au-dessus de {lot.profile.phMaxReady} : produit peut-être pas assez acide. Ne pas consommer dans le doute.</p>}
      {st.flags.includes('too-acid') && <p className="warn">pH sous {lot.profile.phTooAcid} : produit très acide.</p>}
      <div className="card" style={{ borderLeftColor: c.color }}>
        <h2>Évolution du pH</h2>
        <PhChart events={events} startedAt={lot.startedAt} threshold={lot.profile.phMaxReady} target={lot.profile.phTooAcid} />
      </div>
      {lot.stage !== 'done' && (
        <div className="card" style={{ borderLeftColor: c.color }}>
          <h2>Ajouter une mesure</h2>
          <div className="two" style={{ marginTop: 8 }}>
            <label className="field">pH<input inputMode="decimal" value={ph} onChange={e => setPh(e.target.value)} placeholder="3,4" /></label>
            <label className="field">Température (°C)<input inputMode="decimal" value={temp} onChange={e => setTemp(e.target.value)} placeholder={String(lot.tempC)} /></label>
          </div>
          <label className="field">Note<input value={note} onChange={e => setNote(e.target.value)} placeholder="goût, odeur, pellicule…" /></label>
          <button onClick={save}>Enregistrer</button>
        </div>
      )}
      {sorted.length > 0 && (
        <div className="card" style={{ borderLeftColor: c.color }}>
          <h2>Journal</h2>
          {sorted.map(e => (
            <div className="ev" key={e.id}>
              <span>{e.type === 'etape' ? e.text : [e.ph != null ? `pH ${String(e.ph).replace('.', ',')}` : null, e.tempC != null ? `${e.tempC} °C` : null, e.type !== 'mesure' || e.text ? e.text : null].filter(Boolean).join(' · ')}</span>
              <span>{fmtDate(e.at)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="btns">
        {next && <button onClick={() => onStage(next.to)}>{next.label}</button>}
        {lot.stage !== 'done' && <button className="danger" onClick={() => { if (confirm('Marquer ce lot comme raté ?')) onFail() }}>Marquer comme raté</button>}
      </div>
    </>
  )
}

function Settings() {
  const [perm, setPerm] = useState<PermState>('prompt')
  const [msg, setMsg] = useState('')
  useEffect(() => { permissionState().then(setPerm) }, [])
  async function test() {
    try {
      let p = perm
      if (p !== 'granted' && p !== 'web') p = await requestPermission()
      setPerm(p)
      if (p === 'web') return setMsg('Les notifications ne fonctionnent que dans l’application Android.')
      if (p !== 'granted') return setMsg('Permission refusée.')
      const at = await scheduleTest(60)
      setMsg(`Notification programmée à ${at.toLocaleTimeString('fr-FR')}. Ferme l’application pour tester.`)
    } catch (e) { setMsg(`Échec : ${e instanceof Error ? e.message : String(e)}`) }
  }
  return (
    <>
      <div className="head"><h1>Réglages</h1></div>
      {perm === 'denied' && <div className="banner">Les notifications sont bloquées : active-les dans les réglages Android de l’application.</div>}
      <div className="card"><h2>Notifications</h2><p>Les rappels de fin d’étape sont programmés sur le téléphone, sans connexion.</p></div>
      <button onClick={test}><Bell size={16} style={{ verticalAlign: '-2px', marginRight: 8 }} />Tester une notification dans 1 minute</button>
      <div className="status">{msg}</div>
    </>
  )
}

export function App() {
  const [lots, setLots] = useState<Lot[]>([])
  const [events, setEvents] = useState<LotEvent[]>([])
  const [view, setView] = useState<View>({ name: 'today' })
  const [now, setNow] = useState(Date.now())
  const [perm, setPerm] = useState<PermState>('prompt')

  const reload = useCallback(async () => { setLots(await listLots()); setEvents(await listEvents()) }, [])
  useEffect(() => { reload(); setupActions().catch(() => {}); permissionState().then(setPerm) }, [reload])
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t) }, [])

  const byLot = useMemo(() => {
    const m = new Map<string, LotEvent[]>()
    for (const e of events) m.set(e.lotId, [...(m.get(e.lotId) ?? []), e])
    return m
  }, [events])

  async function create(lot: Lot) {
    await putLot(lot)
    if (perm !== 'granted' && perm !== 'web') setPerm(await requestPermission())
    await syncLotReminders(lot)
    await reload()
    setView({ name: 'detail', id: lot.id })
  }
  async function change(lot: Lot, patch: Partial<Lot>, text: string) {
    const next = { ...lot, ...patch }
    await putLot(next)
    await addEvent({ id: uid(), lotId: lot.id, at: Date.now(), type: patch.failed ? 'echec' : 'etape', text })
    if (next.stage === 'f1') await syncLotReminders(next); else await cancelLotReminders(next.id)
    await reload()
  }

  const detail = view.name === 'detail' ? lots.find(l => l.id === view.id) : undefined
  const tab = view.name === 'detail' || view.name === 'new' ? 'today' : view.name
  const go = (v: View) => setView(v)
  const open = (id: string) => setView({ name: 'detail', id })

  return (
    <div className="app">
      <main>
        {perm === 'denied' && view.name !== 'settings' && <div className="banner">Notifications bloquées : les rappels ne sonneront pas. Active-les dans les réglages Android.</div>}
        {view.name === 'today' && <Today lots={lots} events={byLot} now={now} open={open} go={go} />}
        {view.name === 'lots' && <Lots lots={lots} events={byLot} now={now} open={open} />}
        {view.name === 'new' && <NewLot count={lots.length} onCreate={create} onCancel={() => go({ name: 'today' })} />}
        {view.name === 'science' && <><div className="head"><h1>Science</h1></div><div className="empty">La bibliothèque de références arrive en phase 3.</div></>}
        {view.name === 'settings' && <Settings />}
        {detail && (
          <Detail lot={detail} events={byLot.get(detail.id) ?? []} now={now} back={() => go({ name: 'today' })}
            onStage={to => change(detail, { stage: to, stageStartedAt: Date.now(), ...(to === 'done' ? { endedAt: Date.now() } : {}) }, `Étape : ${to === 'f2' ? 'seconde fermentation' : to === 'fridge' ? 'au frais' : 'terminé'}`)}
            onFail={() => change(detail, { stage: 'done', failed: true, endedAt: Date.now() }, 'Lot raté')}
            onMeasure={async (ph, tempC, text) => { await addEvent({ id: uid(), lotId: detail.id, at: Date.now(), type: ph != null || tempC != null ? 'mesure' : 'note', ph, tempC, text }); await reload() }} />
        )}
      </main>
      <nav className="tabs"><div>
        {([['today', 'Aujourd’hui', Home], ['lots', 'Lots', FlaskConical], ['science', 'Science', BookOpen], ['settings', 'Réglages', SlidersHorizontal]] as const).map(([k, l, Icon]) => (
          <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => go({ name: k })}><Icon size={22} />{l}</button>
        ))}
      </div></nav>
    </div>
  )
}
