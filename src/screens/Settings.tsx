import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { ADVANCE_CHOICES } from '../settings.ts'
import { exactAlarmState, openExactAlarmSetting, requestPermission, scheduleTest, type PermState } from '../notify.ts'
import { PermissionBanner } from '../ui.tsx'
import type { Settings as S, ThemeChoice } from '../types.ts'

const THEMES: [ThemeChoice, string][] = [['system', 'Système'], ['light', 'Clair'], ['dark', 'Sombre']]

export function Settings({ settings, perm, onPerm, onChange }: { settings: S; perm: PermState; onPerm: (p: PermState) => void; onChange: (s: S) => Promise<void> }) {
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
        <h2>Thème</h2>
        <div className="seg" role="radiogroup" aria-label="Thème">
          {THEMES.map(([k, l]) => <button key={k} role="radio" aria-checked={settings.theme === k} className={settings.theme === k ? 'on' : ''} onClick={() => onChange({ ...settings, theme: k })}>{l}</button>)}
        </div>
      </div>
      <p className="meta">Durées et seuils de pH : valeurs par défaut indicatives, pas un avis médical.</p>
    </>
  )
}
