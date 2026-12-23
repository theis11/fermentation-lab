import { useEffect, useRef, useState } from 'react'
import { PixelArt } from './ui.tsx'
import { JAR_LOGO, LOGO_KEYS } from './pixelart.ts'
import { sounds } from './audio.ts'
import { prefersReducedMotion, showSplash, SPLASH_MS } from './motion.ts'

/**
 * Écran d'accueil court : le bocal de kombucha et le nom de l'application.
 * Il recouvre l'application sans retarder le chargement des données ; un appui le ferme.
 * Absent quand le système demande de réduire les animations.
 */
export function Splash({ ready }: { ready: boolean }) {
  const [open, setOpen] = useState(() => showSplash(prefersReducedMotion()))
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => setOpen(false), SPLASH_MS)
    return () => clearTimeout(t)
  }, [open])
  // Les réglages de son sont lus en base : on attend qu'ils le soient (le son est ignoré si l'écran est déjà fermé).
  const played = useRef(false)
  useEffect(() => { if (open && ready && !played.current) { played.current = true; sounds.play('splash') } }, [open, ready])
  if (!open) return null
  return (
    <div className="splash" data-theme="dark" onClick={() => setOpen(false)} role="presentation">
      <PixelArt rows={JAR_LOGO} size={128} keys={LOGO_KEYS} className="splash-jar" />
      <p className="splash-title">Fermentation Lab</p>
    </div>
  )
}
