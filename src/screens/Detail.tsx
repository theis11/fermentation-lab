import { useState } from 'react'
import { BookMarked, FileDown, FileText, Plus } from 'lucide-react'
import { CULTURES } from '../profiles.ts'
import { computeStatus, formatDuration, lastValue } from '../status.ts'
import { fmtDate, fmtNum, fromLocalInput, toLocalInput } from '../format.ts'
import { estimateEnd, formatEstimate } from '../estimate.ts'
import { Back, CultureIcon } from '../ui.tsx'
import { LotChart } from '../Chart.tsx'
import { FAIL_REASONS } from '../lots.ts'
import { QuickEntry } from './QuickEntry.tsx'
import { ContinuousPanel } from './Continuous.tsx'
import { describeContinuous, isContinuousKombucha } from '../continuous.ts'
import { LotPhotos } from './Photos.tsx'
import type { Culture, Lot, LotEvent, Stage } from '../types.ts'

const NEXT: Record<Culture, Partial<Record<Stage, { to: Stage; label: string }>>> = {
  kombucha: { f1: { to: 'f2', label: 'Passer en seconde fermentation' }, f2: { to: 'fridge', label: 'Mettre au frais' }, fridge: { to: 'done', label: 'Marquer comme terminé' } },
  kefir: { f1: { to: 'fridge', label: 'Filtrer et mettre au frais' }, fridge: { to: 'done', label: 'Marquer comme terminé' } },
  waterKefir: { f1: { to: 'f2', label: 'Filtrer et mettre en bouteille' }, f2: { to: 'fridge', label: 'Mettre au frais' }, fridge: { to: 'done', label: 'Marquer comme terminé' } },
  yogurt: { f1: { to: 'fridge', label: 'Mettre au frais' }, fridge: { to: 'done', label: 'Marquer comme terminé' } },
}

function describe(e: LotEvent): string {
  const c = describeContinuous(e)
  if (c != null) return c
  if (e.type === 'photo') return e.text ?? 'Photo ajoutée'
  if (e.type !== 'mesure') return e.text ?? ''
  return [
    e.ph != null ? `pH ${fmtNum(e.ph)}` : null,
    e.tempC != null ? `${fmtNum(e.tempC)} °C` : null,
    e.scobyG != null ? `SCOBY ${fmtNum(e.scobyG)} g` : null,
    e.pellicle ? `pellicule : ${e.pellicle}` : null,
    e.text ?? null,
  ].filter(Boolean).join(' · ')
}

export function Detail({ lot, events, now, q10, back, onAddMeasure, onQuickSave, photoVersion, onAddPhoto, onDeletePhoto, onStage, onFail, onStartDate, onExportPdf, onExportMarkdown, recipe, onOpenRecipe, onSaveAsRecipe, onContinuous }: {
  lot: Lot; events: LotEvent[]; now: number; q10: number; back: () => void
  onAddMeasure: () => void
  photoVersion: number
  onAddPhoto: (f: File) => Promise<void>
  onDeletePhoto: (id: string) => Promise<void>
  onQuickSave: (e: Omit<LotEvent, 'id'>) => Promise<boolean>
  onStage: (to: Stage) => Promise<void>
  onFail: (reason: string, note: string) => Promise<void>
  onStartDate: (t: number) => Promise<string | null>
  onExportPdf: () => Promise<string>
  onExportMarkdown: () => Promise<string>
  /** Recette d'origine (nom, numéro de version) ou null. */
  recipe: { name: string; n: number | null } | null
  onOpenRecipe: () => void
  onSaveAsRecipe: () => void
  /** Kombucha continu : prélèvement ou réapprovisionnement. */
  onContinuous: (e: Omit<LotEvent, 'id' | 'lotId' | 'at'>) => Promise<boolean>
}) {
  const [pdfMsg, setPdfMsg] = useState<{ text: string; error: boolean } | null>(null)
  const [pdfBusy, setPdfBusy] = useState<'pdf' | 'md' | null>(null)
  async function exportSheet(kind: 'pdf' | 'md') {
    setPdfBusy(kind); setPdfMsg(null)
    try { setPdfMsg({ text: await (kind === 'pdf' ? onExportPdf() : onExportMarkdown()), error: false }) } catch (e) { setPdfMsg({ text: `${kind === 'pdf' ? 'PDF' : 'Fiche Markdown'} non créé${kind === 'pdf' ? '' : 'e'} : ${e instanceof Error ? e.message : String(e)}`, error: true }) } finally { setPdfBusy(null) }
  }
  const st = computeStatus(lot, events, now)
  // Trop fermenté : une fin « à venir » n'a plus de sens, l'estimation est masquée.
  const est = st.key === 'over' ? null : estimateEnd(lot, events, now, q10)
  const c = CULTURES[lot.culture]
  const ph = lastValue(events, 'ph')
  const temp = lastValue(events, 'tempC')
  const scoby = lastValue(events, 'scobyG') ?? lot.params.scobyG
  const pellicle = lastValue(events, 'pellicle') ?? lot.params.pellicleNote
  const cont = isContinuousKombucha(lot)
  // Kombucha continu : pas de seconde fermentation du fût ; on arrête le continu quand on vide le fût.
  const next = cont && lot.stage === 'f1' ? { to: 'done' as Stage, label: 'Arrêter la fermentation continue' } : NEXT[lot.culture][lot.stage]
  const sorted = [...events].sort((a, b) => b.at - a.at)
  const [editing, setEditing] = useState(false)
  const [start, setStart] = useState(toLocalInput(lot.startedAt))
  const [err, setErr] = useState('')
  const [failing, setFailing] = useState(false)
  const [reason, setReason] = useState('')
  const [failNote, setFailNote] = useState('')
  const [failErr, setFailErr] = useState('')

  async function saveStart() {
    const t = fromLocalInput(start)
    const e = await onStartDate(t)
    if (e) setErr(e)
    else { setErr(''); setEditing(false) }
  }

  const p = lot.params
  const params: [string, string][] = [
    ['Température prévue', `${fmtNum(lot.tempC)} °C`],
    ...(p.volumeL != null ? [['Volume', `${fmtNum(p.volumeL)} L`] as [string, string]] : []),
    ...(p.teaG != null ? [['Thé', `${fmtNum(p.teaG)} g`] as [string, string]] : []),
    ...(p.sugarG != null ? [['Sucre', `${fmtNum(p.sugarG)} g`] as [string, string]] : []),
    ...(p.grainsG != null ? [['Grains', `${fmtNum(p.grainsG)} g`] as [string, string]] : []),
    ...(p.milkMl != null ? [['Lait', `${fmtNum(p.milkMl)} mL`] as [string, string]] : []),
    ['Durée cible', lot.continuous ? (cont ? `en continu (première fermentation : ${formatDuration(lot.profile.minHours)} à ${formatDuration(lot.profile.maxHours)})` : 'en continu') : `${formatDuration(lot.profile.minHours)} à ${formatDuration(lot.profile.maxHours)}`],
    ...(lot.profile.phMaxReady != null ? [['Seuil de pH', `${fmtNum(lot.profile.phMaxReady)}`] as [string, string]] : []),
  ]

  return (
    <>
      <Back onClick={back} />
      <div className="head"><div><h1 style={{ fontSize: '1.5rem' }}>{lot.name}</h1><p className="date"><CultureIcon culture={lot.culture} small />{c.label} · démarré le {fmtDate(lot.startedAt)}</p>{recipe && <button className="link-btn" onClick={onOpenRecipe}><BookMarked size={14} aria-hidden="true" />Recette « {recipe.name} »{recipe.n != null ? `, version ${recipe.n}` : ''}</button>}</div><span className={`pill ${st.tone}`}>{st.label}</span></div>
      <div className="tiles" role="group" aria-label="Dernières valeurs">
        <div className="tile"><small>pH</small><b style={st.flags.length ? { color: 'var(--danger)' } : undefined}>{ph != null ? fmtNum(ph) : '—'}</b></div>
        <div className="tile"><small>Température</small><b>{fmtNum(temp ?? lot.tempC)} °C</b></div>
        <div className="tile"><small>{st.nextAt ? 'Prochain palier' : 'Durée'}</small><b>{st.nextAt ? formatDuration((st.nextAt - now) / 3_600_000) : formatDuration(st.elapsedH)}</b></div>
      </div>
      {est && (
        <div className="tile estimate" style={{ marginBottom: 12 }}>
          <small>Fin estimée · <span className="pill" style={{ padding: '0 6px', fontSize: '.65rem' }}>indicatif</span></small>
          <b style={{ color: est.state === 'depassee' ? 'var(--danger)' : 'var(--ok)' }}>{formatEstimate(est, now)}</b>
          <p className="meta" style={{ margin: '4px 0 0' }}>
            D’après la température ({fmtNum(Math.round(est.currentTempC * 10) / 10)} °C, référence {fmtNum(est.refTempC)} °C, Q10 {fmtNum(q10)}) : {est.rate >= 1.05 ? `environ ${fmtNum(Math.round(est.rate * 10) / 10)} fois plus vite` : est.rate <= 0.95 ? `environ ${fmtNum(Math.round((1 / est.rate) * 10) / 10)} fois plus lentement` : 'vitesse de référence'}. Estimation approximative : goûte et mesure.
          </p>
        </div>
      )}
      {lot.culture === 'kombucha' && (scoby != null || pellicle) && (
        <div className="tiles" style={{ gridTemplateColumns: '1fr 2fr' }}>
          <div className="tile"><small>SCOBY</small><b>{scoby != null ? `${fmtNum(scoby)} g` : '—'}</b></div>
          <div className="tile"><small>Pellicule</small><span>{pellicle ?? '—'}</span></div>
        </div>
      )}
      {st.flags.includes('ph-high') && <p className="warn">pH au-dessus de {fmtNum(lot.profile.phMaxReady!)} : produit peut-être pas assez acide. Dans le doute, ne pas consommer.</p>}
      {st.flags.includes('too-acid') && <p className="warn">pH sous {fmtNum(lot.profile.phTooAcid!)} : produit très acide.</p>}
      {ph == null && !lot.archived && <p className="meta">Aucune mesure pour l’instant. Le statut suit la durée écoulée.</p>}

      {cont && lot.stage === 'f1' && !lot.archived && <ContinuousPanel lot={lot} events={events} now={now} color={c.color} onSave={onContinuous} />}

      <div className="card" style={{ borderLeftColor: c.color }}>
        <h2>Évolution</h2>
        <LotChart lot={lot} events={events} now={now} />
      </div>

      {!lot.archived && <QuickEntry lot={lot} onSave={onQuickSave} />}
      {!lot.archived && <div className="btns" style={{ marginBottom: 12 }}><button onClick={onAddMeasure}><Plus size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />Ajouter une mesure</button></div>}

      <LotPhotos lot={lot} version={photoVersion} onAdd={onAddPhoto} onDelete={onDeletePhoto} />

      <div className="card" style={{ borderLeftColor: c.color }}>
        <h2>Paramètres</h2>
        <div className="params">{params.flatMap(([k, v]) => [<span key={k}>{k}</span>, <span key={k + ':v'}>{v}</span>])}</div>
        {!lot.archived && !editing && <button className="ghost" style={{ marginTop: 12, background: 'var(--surface-2)', color: 'var(--text)' }} onClick={() => setEditing(true)}>Modifier la date de démarrage</button>}
        {editing && (
          <div style={{ marginTop: 12 }}>
            <label className="field">Démarrage<input type="datetime-local" value={start} max={toLocalInput(now)} onChange={e => setStart(e.target.value)} /></label>
            {err && <p className="warn" role="alert">{err}</p>}
            <p className="meta" style={{ marginBottom: 8 }}>Les rappels du lot seront recalculés et remplacés.</p>
            <button onClick={saveStart}>Enregistrer la date</button>
            <button onClick={() => { setEditing(false); setErr(''); setStart(toLocalInput(lot.startedAt)) }}>Annuler</button>
          </div>
        )}
      </div>

      <div className="card" style={{ borderLeftColor: c.color }}>
        <h2>Journal</h2>
        {sorted.length === 0 ? <p>Rien pour l’instant.</p> : sorted.map(e => (
          <div className="ev" key={e.id}><span>{describe(e)}</span><span>{fmtDate(e.at)}</span></div>
        ))}
      </div>

      <div className="btns">
        {next && <button onClick={() => onStage(next.to)}>{next.label}</button>}
        <button className="ghost" onClick={onSaveAsRecipe}><BookMarked size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} aria-hidden="true" />{recipe ? 'Nouvelle version de la recette depuis ce lot' : 'Enregistrer comme recette'}</button>
        <button className="ghost" onClick={() => exportSheet('pdf')} disabled={!!pdfBusy} aria-busy={pdfBusy === 'pdf'}><FileText size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} aria-hidden="true" />{pdfBusy === 'pdf' ? 'Création du PDF…' : 'Exporter la fiche en PDF'}</button>
        <button className="ghost" onClick={() => exportSheet('md')} disabled={!!pdfBusy} aria-busy={pdfBusy === 'md'}><FileDown size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} aria-hidden="true" />{pdfBusy === 'md' ? 'Création de la fiche…' : 'Exporter la fiche en Markdown'}</button>
        {!lot.archived && !failing && <button className="danger" onClick={() => setFailing(true)}>Marquer comme raté</button>}
      </div>
      <p className={pdfMsg?.error ? 'warn' : 'meta'} role="status" style={{ marginTop: pdfMsg ? 8 : 0 }}>{pdfMsg?.text}</p>
      {failing && (
        <div className="confirm" style={{ marginTop: 12 }}>
          <h2 style={{ margin: '0 0 8px', fontSize: '1rem' }}>Lot raté</h2>
          <label className="field">Raison
            <select value={reason} onChange={e => setReason(e.target.value)}>
              <option value="">Choisir…</option>
              {FAIL_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <label className="field">Note<textarea rows={3} value={failNote} onChange={e => setFailNote(e.target.value)} placeholder="ce qui s’est passé, ce que tu changeras la prochaine fois…" /></label>
          {failErr && <p className="warn" role="alert">{failErr}</p>}
          <p className="meta" style={{ marginBottom: 8 }}>Le lot rejoindra l’archive des lots ratés. Dans le doute (moisissure, odeur), ne pas consommer.</p>
          <div className="btns">
            <button className="danger" onClick={async () => { if (!reason) return setFailErr('Choisis une raison.'); await onFail(reason, failNote) }}>Archiver comme raté</button>
            <button onClick={() => { setFailing(false); setFailErr('') }}>Annuler</button>
          </div>
        </div>
      )}
      {lot.failed && (
        <div className="card" style={{ borderLeftColor: 'var(--danger)' }}>
          <h2>Lot raté</h2>
          <p><b>{lot.failReason ?? 'Raison non précisée'}</b>{lot.failNote ? ` · ${lot.failNote}` : ''}</p>
        </div>
      )}
    </>
  )
}
