import { useEffect, useRef, useState } from 'react'
import { ArrowRightLeft, Bell, Download, FileSpreadsheet, RotateCcw, Save, Upload, Volume2 } from 'lucide-react'
import { sounds } from '../audio.ts'
import { fmtDate } from '../format.ts'
import { ADVANCE_CHOICES, Q10_CHOICES } from '../settings.ts'
import { exactAlarmState, openExactAlarmSetting, requestPermission, scheduleTest, type PermState } from '../notify.ts'
import { PermissionBanner } from '../ui.tsx'
import type { Settings as S, ThemeChoice } from '../types.ts'

const THEMES: [ThemeChoice, string][] = [['system', 'Système'], ['light', 'Clair'], ['dark', 'Sombre']]

export interface BackupActions {
  exportJson: () => Promise<string>
  exportCsv: () => Promise<string>
  exportTrainingLab: () => Promise<string>
  importFile: (text: string) => Promise<string>
}

export interface AutoInfo {
  location: string
  survivesUninstall: boolean
  last: { seq: number; savedAt: string; file: string; lots: number } | null
  error?: string
}
export interface AutoActions {
  now: () => Promise<string>
  restore: () => Promise<string>
}

export function Settings({ settings, perm, onPerm, onChange, backup, auto, autoActions }: { settings: S; perm: PermState; onPerm: (p: PermState) => void; onChange: (s: S) => Promise<void>; backup: BackupActions; auto: AutoInfo; autoActions: AutoActions }) {
  const [confirmRestore, setConfirmRestore] = useState(false)
  const [autoMsg, setAutoMsg] = useState<{ text: string; error: boolean } | null>(null)
  async function runAutoAction(fn: () => Promise<string>) {
    setAutoMsg(null)
    try { setAutoMsg({ text: await fn(), error: false }) } catch (e) { setAutoMsg({ text: e instanceof Error ? e.message : String(e), error: true }) }
  }
  const fileRef = useRef<HTMLInputElement>(null)
  const [backupMsg, setBackupMsg] = useState<{ text: string; error: boolean } | null>(null)
  async function runBackup(fn: () => Promise<string>) {
    try { setBackupMsg({ text: await fn(), error: false }) } catch (e) { setBackupMsg({ text: e instanceof Error ? e.message : String(e), error: true }) }
  }
  const [exchangeMsg, setExchangeMsg] = useState<{ text: string; error: boolean } | null>(null)
  async function runExchange() {
    try { setExchangeMsg({ text: await backup.exportTrainingLab(), error: false }) } catch (e) { setExchangeMsg({ text: e instanceof Error ? e.message : String(e), error: true }) }
  }
  async function onFile(f: File | undefined) {
    if (!f) return
    if (fileRef.current) fileRef.current.value = ''
    if (f.size > 50 * 1024 * 1024) return setBackupMsg({ text: 'Fichier trop volumineux pour une sauvegarde (plus de 50 Mo).', error: true })
    await runBackup(async () => backup.importFile(await f.text()))
  }
  const [msg, setMsg] = useState('')
  const [exact, setExact] = useState<'granted' | 'denied' | 'unknown'>('unknown')
  useEffect(() => { if (perm === 'granted') exactAlarmState().then(setExact) }, [perm])

  async function ask() { onPerm(await requestPermission()) }
  async function test() {
    try {
      let p = perm
      if (p === 'prompt') { p = await requestPermission(); onPerm(p) }
      if (p === 'web') return setMsg('Les notifications ne fonctionnent que dans l’application Android.')
      if (p !== 'granted') return setMsg('Permission refusée : impossible de programmer la notification.')
      const at = await scheduleTest(60)
      setMsg(`Notification programmée à ${at.toLocaleTimeString('fr-FR')}. Ferme l’application pour tester.`)
    } catch (e) { setMsg(`Échec : ${e instanceof Error ? e.message : String(e)}`) }
  }

  return (
    <>
      <div className="head"><h1>Réglages</h1></div>
      <PermissionBanner perm={perm} onAsk={ask} />

      <div className="card">
        <h2>Rappels</h2>
        <p>Programmés sur le téléphone, sans connexion : bientôt prêt, prêt, contrôle en retard.</p>
        <label className="field" style={{ marginTop: 12 }}>Prévenir avant la fin de l’étape
          <select value={settings.reminderAdvanceH} onChange={e => onChange({ ...settings, reminderAdvanceH: Number(e.target.value) })}>
            {ADVANCE_CHOICES.map(h => <option key={h} value={h}>{h === 0 ? 'Pas de rappel anticipé' : `${h} h avant`}</option>)}
          </select>
        </label>
        <p className="meta">Modifier l’avance reprogramme les rappels de tous les lots en cours.</p>
        {exact === 'denied' && (
          <>
            <p className="warn">Alarmes exactes non autorisées : les rappels peuvent arriver en retard.</p>
            <button onClick={() => openExactAlarmSetting().then(() => exactAlarmState().then(setExact))}>Autoriser les alarmes exactes</button>
          </>
        )}
      </div>
      <button onClick={test}><Bell size={16} style={{ verticalAlign: '-2px', marginRight: 8 }} />Tester une notification dans 1 minute</button>
      <div className="status">{msg}</div>

      <div className="card">
        <h2>Estimation de fin</h2>
        <p>Sensibilité à la température (Q10) : de combien la fermentation accélère pour 10 °C de plus. 2,5 par défaut.</p>
        <label className="field" style={{ marginTop: 12 }}>Facteur Q10
          <select value={settings.q10} onChange={e => onChange({ ...settings, q10: Number(e.target.value) })}>
            {Q10_CHOICES.map(q => <option key={q} value={q}>{String(q).replace('.', ',')}{q === 2.5 ? ' (par défaut)' : ''}</option>)}
          </select>
        </label>
        <p className="meta">Estimation indicative : le facteur réel varie selon la température et la culture.</p>
      </div>

      <div className="card">
        <h2>Thème</h2>
        <div className="seg" role="radiogroup" aria-label="Thème">
          {THEMES.map(([k, l]) => <button key={k} role="radio" aria-checked={settings.theme === k} className={settings.theme === k ? 'on' : ''} onClick={() => onChange({ ...settings, theme: k })}>{l}</button>)}
        </div>
      </div>
      <div className="card">
        <h2>Sons</h2>
        <p>Petits sons quand tu touches un bouton, et des bulles quand un lot ou une mesure est enregistré. Ils suivent le volume « multimédia » du téléphone.</p>
        <label className="check-row" style={{ marginBottom: 12 }}><input type="checkbox" checked={settings.sound.enabled} onChange={e => onChange({ ...settings, sound: { ...settings.sound, enabled: e.target.checked } })} />Sons de l’interface</label>
        <label className="field">Volume : {Math.round(settings.sound.volume * 100)} %
          <input type="range" min={0} max={1} step={0.05} value={settings.sound.volume} aria-valuetext={`${Math.round(settings.sound.volume * 100)} %`}
            onChange={e => onChange({ ...settings, sound: { ...settings.sound, volume: Number(e.target.value) } })} />
        </label>
        <label className="check-row" style={{ marginBottom: 12 }}><input type="checkbox" checked={settings.sound.ambience} onChange={e => onChange({ ...settings, sound: { ...settings.sound, ambience: e.target.checked } })} />Bulles de fermentation en fond (tant que l’application est ouverte)</label>
        <div className="btns"><button className="ghost" disabled={!settings.sound.enabled} onClick={() => sounds.play('success')}><Volume2 size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />Écouter un exemple</button></div>
      </div>
      <div className="card">
        <h2>Sauvegarde</h2>
        <p>Export manuel de tes lots et mesures (sans les photos). L’import ajoute ce qui manque, sans rien écraser.</p>
        <div className="btns">
          <button onClick={() => runBackup(backup.exportJson)}><Download size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />Exporter (JSON)</button>
          <button onClick={() => runBackup(backup.exportCsv)}><FileSpreadsheet size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />Exporter les mesures (CSV)</button>
          <button onClick={() => fileRef.current?.click()}><Upload size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />Importer une sauvegarde</button>
        </div>
        <input ref={fileRef} type="file" accept="application/json,.json,text/plain" hidden aria-label="Fichier de sauvegarde" onChange={e => onFile(e.target.files?.[0])} />
        {backupMsg && <p className={backupMsg.error ? 'warn' : 'meta'} role={backupMsg.error ? 'alert' : 'status'} style={{ marginTop: 10 }}>{backupMsg.text}</p>}
      </div>
      <div className="card">
        <h2>Échange avec Training Lab</h2>
        <p>Fichier JSON pour Training Lab : tes lots et les volumes rendus disponibles (prélèvements, fins de lot), datés. Il ne dit pas ce que tu as bu et ne donne ni calories ni sucre restant : le sucre indiqué est celui ajouté au départ.</p>
        <div className="btns">
          <button onClick={() => runExchange()}><ArrowRightLeft size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />Exporter pour Training Lab</button>
        </div>
        {exchangeMsg && <p className={exchangeMsg.error ? 'warn' : 'meta'} role={exchangeMsg.error ? 'alert' : 'status'} style={{ marginTop: 10 }}>{exchangeMsg.text}</p>}
      </div>
      <div className="card">
        <h2>Sauvegarde automatique</h2>
        <p>Chaque jour, à l’ouverture de l’application, une copie (sans les photos) est écrite en alternance dans deux fichiers : si une écriture est interrompue, l’autre reste intacte.</p>
        <dl className="params ref-meta" style={{ marginTop: 10 }}>
          <dt>Dernière</dt><dd>{auto.last ? `n° ${auto.last.seq}, ${fmtDate(Date.parse(auto.last.savedAt))} (${auto.last.lots} lot${auto.last.lots > 1 ? 's' : ''})` : 'aucune pour l’instant'}</dd>
          <dt>Fichier</dt><dd>{auto.last?.file ?? '—'}</dd>
          <dt>Emplacement</dt><dd>{auto.location || '…'}</dd>
        </dl>
        {auto.location && !auto.survivesUninstall && <p className="meta" style={{ marginTop: 8 }}>Ces fichiers sont effacés si l’application est désinstallée : garde aussi un export manuel.</p>}
        {auto.error && <p className="warn" role="alert">Dernière tentative échouée : {auto.error}</p>}
        <div className="btns">
          <button onClick={() => runAutoAction(autoActions.now)}><Save size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />Sauvegarder maintenant</button>
          {!confirmRestore
            ? <button onClick={() => setConfirmRestore(true)}><RotateCcw size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />Restaurer la dernière sauvegarde automatique</button>
            : (
              <div className="confirm" role="group" aria-label="Confirmer la restauration">
                <p>Les lots et événements absents de l’application seront ajoutés depuis la dernière sauvegarde. Rien n’est effacé ni écrasé.</p>
                <div className="btns two">
                  <button className="ghost" onClick={() => setConfirmRestore(false)}>Annuler</button>
                  <button onClick={() => { setConfirmRestore(false); runAutoAction(autoActions.restore) }}>Restaurer</button>
                </div>
              </div>
            )}
        </div>
        {autoMsg && <p className={autoMsg.error ? 'warn' : 'meta'} role={autoMsg.error ? 'alert' : 'status'} style={{ marginTop: 10 }}>{autoMsg.text}</p>}
      </div>
      <p className="meta">Durées et seuils de pH : valeurs par défaut indicatives, pas un avis médical.</p>
    </>
  )
}
