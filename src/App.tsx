import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { permissionState, requestPermission, scheduleTest, type PermState } from './notify'

const cultures = [
  { key: 'kombucha', name: 'Kombucha', note: 'Première fermentation : 7 à 10 jours' },
  { key: 'kefir', name: 'Kéfir de lait', note: 'Environ 24 h à température ambiante' },
  { key: 'yogurt', name: 'Yaourt', note: '4 à 6 h autour de 42 °C' },
]

export function App() {
  const [perm, setPerm] = useState<PermState>('prompt')
  const [status, setStatus] = useState('')

  useEffect(() => { permissionState().then(setPerm) }, [])

  async function test() {
    try {
      let p = perm
      if (p !== 'granted' && p !== 'web') p = await requestPermission()
      setPerm(p)
      if (p === 'web') { setStatus('Les notifications ne fonctionnent que dans l’application Android.'); return }
      if (p !== 'granted') { setStatus('Permission refusée.'); return }
      const at = await scheduleTest(60)
      setStatus(`Notification programmée à ${at.toLocaleTimeString('fr-FR')}. Ferme l’application pour tester.`)
    } catch (e) {
      setStatus(`Échec : ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  return (
    <main>
      <h1>Fermentation Lab</h1>
      <p className="sub">Phase 0 : socle et test de notification</p>
      {perm === 'denied' && (
        <div className="banner">Les notifications sont bloquées : active-les dans les réglages Android de l’application.</div>
      )}
      {cultures.map(c => (
        <div key={c.key} className={`card ${c.key}`}>
          <h2>{c.name}</h2>
          <p>{c.note}</p>
        </div>
      ))}
      <button onClick={test}><Bell size={16} style={{ verticalAlign: '-2px', marginRight: 8 }} />Tester une notification dans 1 minute</button>
      <div className="status">{status}</div>
    </main>
  )
}
