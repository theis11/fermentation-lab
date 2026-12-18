import { useEffect, useState, type ReactNode } from 'react'
import { BellOff, BellRing, ChevronLeft, ExternalLink, Info } from 'lucide-react'
import { CULTURES } from './profiles.ts'
import { computeStatus, formatDuration, lastValue } from './status.ts'
import { fmtNum } from './format.ts'
import type { PermState } from './notify.ts'
import type { Lot, LotEvent, Photo } from './types.ts'
import { DISCLAIMER } from './science.ts'

/** URL temporaire d'un Blob, libérée au démontage (pas de fuite mémoire dans les listes). */
export function useBlobUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) { setUrl(undefined); return }
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}

function Cover({ photo }: { photo: Photo }) {
  const url = useBlobUrl(photo.blob)
  return <span className="cover">{url && <img src={url} alt="" width={photo.width} height={photo.height} loading="lazy" decoding="async" />}</span>
}

/** Mention fixe, visible sur chaque page de l'onglet Science. */
export function Disclaimer() {
  return <p className="disclaimer" role="note"><Info size={16} aria-hidden="true" />{DISCLAIMER}</p>
}

/** Lien externe : sur Android, Capacitor ouvre toute adresse hors de l'application dans le navigateur du téléphone. */
export function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className="ext" href={href} target="_blank" rel="noopener noreferrer">{children}<ExternalLink size={14} aria-hidden="true" /></a>
}

export function Back({ onClick }: { onClick: () => void }) {
  return <button className="back" onClick={onClick}><ChevronLeft size={20} aria-hidden="true" />Retour</button>
}

export function Empty({ icon, children, action }: { icon?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return <div className="empty">{icon}<div>{children}</div>{action}</div>
}

export function LotCard({ lot, events, now, onOpen, cover }: { lot: Lot; events: LotEvent[]; now: number; onOpen: () => void; cover?: Photo }) {
  const st = computeStatus(lot, events, now)
  const c = CULTURES[lot.culture]
  // Dernière valeur connue de chaque grandeur (une mesure peut ne porter que le pH).
  const ph = lastValue(events, 'ph')
  const temp = lastValue(events, 'tempC')
  const meta = [
    ph != null ? `pH ${fmtNum(ph)}` : 'pas encore de mesure',
    temp != null ? `${fmtNum(temp)} °C` : `${fmtNum(lot.tempC)} °C prévus`,
    st.nextAt ? `dans ${formatDuration((st.nextAt - now) / 3_600_000)}` : null,
  ].filter(Boolean).join('  ·  ')
  return (
    <button className="card lot" onClick={onOpen}>
      <div className="row">
        {cover ? <Cover photo={cover} /> : <span className="dot" aria-hidden="true" style={{ background: c.color }} />}
        <div className="grow"><div className="t">{lot.name}</div><div className="s">{c.label} · {lot.archived ? `${new Date(lot.endedAt ?? lot.startedAt).toLocaleDateString('fr-FR')}` : formatDuration(st.elapsedH)}</div></div>
        <span className={`pill ${st.tone}`}>{st.label}</span>
      </div>
      {!lot.archived && <div className="track" aria-hidden="true"><i style={{ width: `${Math.round(st.progress * 100)}%`, background: c.color }} /></div>}
      {!lot.archived && <span className="sr-only">Avancement {Math.round(st.progress * 100)} %.</span>}
      <div className="meta">{meta}</div>
      {!lot.archived && st.flags.includes('ph-high') && <div className="warn">pH au-dessus du seuil : produit peut-être pas assez acide.</div>}
      {!lot.archived && st.flags.includes('too-acid') && <div className="warn">pH très bas : produit très acide.</div>}
    </button>
  )
}

/**
 * Bandeau de permission : « pas encore demandée » propose la fenêtre système ;
 * « bloquée » explique le chemin dans les réglages Android (l'application ne peut plus la demander).
 */
export function PermissionBanner({ perm, onAsk }: { perm: PermState; onAsk: () => void }) {
  if (perm === 'prompt') {
    return (
      <div className="banner info" role="status">
        <BellRing size={18} />
        <div className="grow">
          <p>Les rappels ne sont pas encore activés : sans eux, rien ne te préviendra quand un lot est prêt.</p>
          <button onClick={onAsk}>Activer les rappels</button>
        </div>
      </div>
    )
  }
  if (perm === 'denied') {
    return (
      <div className="banner" role="alert">
        <BellOff size={18} />
        <div className="grow">
          <p><b>Notifications bloquées</b> : les rappels ne sonneront pas.</p>
          <p style={{ marginBottom: 0 }}>Pour les réactiver : Paramètres Android › Applications › Fermentation Lab › Notifications.</p>
        </div>
      </div>
    )
  }
  return null
}
