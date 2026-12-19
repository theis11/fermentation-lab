import { useEffect, useRef, useState } from 'react'
import { Camera, Image as ImageIcon, Trash2, X } from 'lucide-react'
import { db } from '../db.ts'
import { useBlobUrl } from '../ui.tsx'
import { CULTURES } from '../profiles.ts'
import { fmtDate } from '../format.ts'
import type { Lot, Photo } from '../types.ts'

function Thumb({ p, onOpen }: { p: Photo; onOpen: () => void }) {
  const url = useBlobUrl(p.blob)
  return <button className="thumb" onClick={onOpen} aria-label={`Photo du ${fmtDate(p.at)}`}>{url && <img src={url} alt="" width={p.width} height={p.height} loading="lazy" decoding="async" />}</button>
}

function Viewer({ id, onClose, onDelete }: { id: string; onClose: () => void; onDelete: () => void }) {
  const [photo, setPhoto] = useState<Photo | null | undefined>(undefined)
  useEffect(() => { db().getPhoto(id).then(p => setPhoto(p ?? null)).catch(() => setPhoto(null)) }, [id])
  const url = useBlobUrl(photo?.blob)
  return (
    <div className="viewer" role="dialog" aria-label="Photo" onClick={onClose}>
      <div className="viewer-bar" onClick={e => e.stopPropagation()}>
        <span>{photo ? fmtDate(photo.at) : ''}</span>
        <button className="icon-btn" aria-label="Supprimer la photo" onClick={() => { if (confirm('Supprimer cette photo ?')) onDelete() }}><Trash2 size={18} /></button>
        <button className="icon-btn" aria-label="Fermer" onClick={onClose}><X size={18} /></button>
      </div>
      {photo === null ? <p className="meta">Photo introuvable.</p> : url ? <img src={url} alt="" onClick={e => e.stopPropagation()} /> : <p className="meta">Chargement…</p>}
    </div>
  )
}

/** Photos d'un lot : miniatures seulement ; l'image réduite n'est lue qu'à l'ouverture. */
export function LotPhotos({ lot, version, onAdd, onDelete }: { lot: Lot; version: number; onAdd: (f: File) => Promise<void>; onDelete: (id: string) => Promise<void> }) {
  const [thumbs, setThumbs] = useState<Photo[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const cam = useRef<HTMLInputElement>(null)
  const gal = useRef<HTMLInputElement>(null)
  useEffect(() => { db().listThumbs(lot.id).then(t => setThumbs(t.reverse())).catch(() => setThumbs([])) }, [lot.id, version])

  async function pick(f: File | undefined, input: HTMLInputElement | null) {
    if (input) input.value = ''
    if (!f) return
    setBusy(true)
    try { await onAdd(f) } finally { setBusy(false) }
  }

  return (
    <div className="card" style={{ borderLeftColor: CULTURES[lot.culture].color }}>
      <h2>Photos{thumbs.length ? ` (${thumbs.length})` : ''}</h2>
      {thumbs.length > 0 && <div className="thumbs">{thumbs.map(p => <Thumb key={p.id} p={p} onOpen={() => setOpen(p.id)} />)}</div>}
      {thumbs.length === 0 && <p>Aucune photo.</p>}
      {!lot.archived && (
        <div className="two" style={{ marginTop: 10 }}>
          <button className="ghost" disabled={busy} onClick={() => cam.current?.click()}><Camera size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />Photo</button>
          <button className="ghost" disabled={busy} onClick={() => gal.current?.click()}><ImageIcon size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />Galerie</button>
        </div>
      )}
      {busy && <p className="meta" style={{ marginTop: 6 }}>Préparation de la photo…</p>}
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden aria-label="Prendre une photo" onChange={e => pick(e.target.files?.[0], e.target)} />
      <input ref={gal} type="file" accept="image/*" hidden aria-label="Choisir une photo" onChange={e => pick(e.target.files?.[0], e.target)} />
      {open && <Viewer id={open} onClose={() => setOpen(null)} onDelete={async () => { await onDelete(open); setOpen(null) }} />}
    </div>
  )
}
