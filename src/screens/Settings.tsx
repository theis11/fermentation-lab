import { useEffect, useRef, useState } from 'react'
import { Bell, Download, FileSpreadsheet, Upload } from 'lucide-react'
import { ADVANCE_CHOICES, Q10_CHOICES } from '../settings.ts'
import { exactAlarmState, openExactAlarmSetting, requestPermission, scheduleTest, type PermState } from '../notify.ts'
import { PermissionBanner } from '../ui.tsx'
import type { Settings as S, ThemeChoice } from '../types.ts'

const THEMES: [ThemeChoice, string][] = [['system', 'Système'], ['light', 'Clair'], ['dark', 'Sombre']]

export interface BackupActions {
  exportJson: () => Promise<string>
  exportCsv: () => Promise<string>
  importFile: (text: string) => Promise<string>
}

export function Settings({ settings, perm, onPerm, onChange, backup }: { settings: S; perm: PermState; onPerm: (p: PermState) => void; onChange: (s: S) => Promise<void>; backup: BackupActions }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [backupMsg, setBackupMsg] = useState<{ text: string; error: boolean } | null>(null)
  async function runBackup(fn: () => Promise<string>) {
    try { setBackupMsg({ text: await fn(), error: false }) } catch (e) { setBackupMsg({ text: e instanceof Error ? e.message : String(e), error: true }) }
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
      <p className="meta">Durées et seuils de pH : valeurs par défaut indicatives, pas un avis médical.</p>
    </>
  )
}
