import { A4, PdfDoc, jpegSize, textWidth, wrap, type Page, type RGB } from './pdf.ts'
import { CULTURES } from './profiles.ts'
import { computeStatus, formatDuration, lastValue } from './status.ts'
import { estimateEnd, formatEstimate } from './estimate.ts'
import { dayAxisMax, domain, measureSeries, niceTicks } from './chart.ts'
import { fmtNum } from './format.ts'
import { ph1 } from './phguide.ts'
import type { EventType, Lot, LotEvent } from './types.ts'

/**
 * Fiche d'un lot en PDF (A4, une ou plusieurs pages) : en-tête, paramètres, résumé, courbe pH et
 * température, mesures, journal, photos (miniatures JPEG). Fonction pure : données → octets.
 * Palette d'impression fixe (le PDF ne lit pas les variables CSS du thème) : noir, gris, une couleur par culture.
 */

export interface ReportPhoto { at: number; jpeg: Uint8Array }
export interface ReportInput {
  lot: Lot
  events: LotEvent[]
  photos?: ReportPhoto[]
  now: number
  q10: number
  /** Format de date (injecté pour des tests stables). */
  fmt: (t: number) => string
}

const INK: RGB = [0.1, 0.09, 0.07]
const MUTED: RGB = [0.42, 0.38, 0.32]
const RULE: RGB = [0.85, 0.82, 0.76]
const DANGER: RGB = [0.76, 0.29, 0.25]
const OK_ZONE: RGB = [0.9, 0.95, 0.88]
const PRINT_COLOR: Record<Lot['culture'], RGB> = { kombucha: [0.69, 0.45, 0.1], kefir: [0.31, 0.45, 0.65], yogurt: [0.25, 0.54, 0.42] }

export const EVENT_LABEL: Record<EventType, string> = {
  demarrage: 'Démarrage', mesure: 'Mesure', note: 'Note', photo: 'Photo', etape: 'Étape',
  nourrissage: 'Nourrissage', recolte: 'Récolte', echec: 'Échec',
}

export const MAX_PHOTOS = 6
const MARGIN = 42
const W = A4.width - 2 * MARGIN
const BOTTOM = A4.height - 54

export function describeEvent(e: LotEvent): string {
  if (e.type !== 'mesure') return e.text ?? (e.type === 'photo' ? 'Photo ajoutée' : '')
  return [
    e.ph != null ? `pH ${fmtNum(e.ph)}` : null,
    e.tempC != null ? `${fmtNum(e.tempC)} °C` : null,
    e.scobyG != null ? `SCOBY ${fmtNum(e.scobyG)} g` : null,
    e.pellicle ? `pellicule : ${e.pellicle}` : null,
    e.text ?? null,
  ].filter(Boolean).join(' · ')
}

/** Mise en page en flux : passe à la page suivante quand la place manque. */
class Flow {
  page: Page
  y = MARGIN
  readonly doc: PdfDoc
  constructor(doc: PdfDoc) { this.doc = doc; this.page = doc.addPage() }
  need(h: number) { if (this.y + h > BOTTOM) { this.page = this.doc.addPage(); this.y = MARGIN } }
  heading(text: string) {
    this.need(40)
    this.y += 10
    this.page.text(MARGIN, this.y, text, { size: 13, bold: true, color: INK })
    this.y += 18
    this.page.line(MARGIN, this.y, MARGIN + W, this.y, RULE, 0.7)
    this.y += 8
  }
  para(text: string, size = 10, color: RGB = INK, bold = false, indent = 0) {
    for (const l of wrap(text, W - indent, size, bold)) {
      this.need(size * 1.4)
      this.page.text(MARGIN + indent, this.y, l, { size, color, bold })
      this.y += size * 1.4
    }
  }
}

export function lotPdf(input: ReportInput): Uint8Array {
  const { lot, events, now, q10, fmt } = input
  const doc = new PdfDoc({ title: `Fiche de lot : ${lot.name}`, created: new Date(now) })
  const f = new Flow(doc)
  const c = CULTURES[lot.culture]
  const st = computeStatus(lot, events, now)

  // En-tête
  f.page.rect(MARGIN, f.y, 6, 44, PRINT_COLOR[lot.culture])
  f.page.text(MARGIN + 14, f.y, 'FERMENTATION LAB · FICHE DE LOT', { size: 8, bold: true, color: MUTED })
  f.page.text(MARGIN + 14, f.y + 12, lot.name || 'Lot sans nom', { size: 20, bold: true, color: INK })
  f.y += 50
  f.para(`${c.label} · démarré le ${fmt(lot.startedAt)} · état : ${st.label}${lot.archived ? ' (archivé)' : ''}`, 10, MUTED)
  f.para(`Fiche générée le ${fmt(now)}.`, 8, MUTED)

  // Résumé
  f.heading('Résumé')
  const ph = lastValue(events, 'ph')
  const temp = lastValue(events, 'tempC')
  const est = st.key === 'over' ? null : estimateEnd(lot, events, now, q10)
  const summary: [string, string][] = [
    ['Dernier pH', ph != null ? fmtNum(ph) : '—'],
    ['Dernière température', `${fmtNum(temp ?? lot.tempC)} °C${temp == null ? ' (prévue)' : ''}`],
    [lot.endedAt ? 'Durée totale' : 'Durée écoulée', formatDuration(((lot.endedAt ?? now) - lot.startedAt) / 3_600_000)],
  ]
  if (est) summary.push(['Fin estimée (indicatif)', formatEstimate(est, now)])
  if (lot.failReason) summary.push(['Lot raté', lot.failReason + (lot.failNote ? ` : ${lot.failNote}` : '')])
  if (st.flags.includes('ph-high')) summary.push(['Alerte', `pH au-dessus de ${fmtNum(lot.profile.phMaxReady!)} après la durée minimale`])
  if (st.key === 'over') summary.push(['Alerte', `pH sous ${fmtNum(lot.profile.phTooAcid!)} : trop fermenté`])
  keyValues(f, summary)

  // Paramètres
  f.heading('Paramètres')
  const p = lot.params
  const params: [string, string][] = [['Température prévue', `${fmtNum(lot.tempC)} °C`]]
  if (p.volumeL != null) params.push(['Volume', `${fmtNum(p.volumeL)} L`])
  if (p.teaG != null) params.push(['Thé', `${fmtNum(p.teaG)} g`])
  if (p.sugarG != null) params.push(['Sucre', `${fmtNum(p.sugarG)} g`])
  if (p.scobyG != null) params.push(['SCOBY au départ', `${fmtNum(p.scobyG)} g`])
  if (p.grainsG != null) params.push(['Grains', `${fmtNum(p.grainsG)} g`])
  if (p.milkMl != null) params.push(['Lait', `${fmtNum(p.milkMl)} mL`])
  params.push(['Durée cible', lot.continuous ? 'en continu' : `${formatDuration(lot.profile.minHours)} à ${formatDuration(lot.profile.maxHours)}`])
  if (lot.profile.phMaxReady != null) params.push(['Seuil de pH (prêt)', ph1(lot.profile.phMaxReady)])
  if (lot.profile.phTooAcid != null) params.push(['Seuil de pH (trop acide)', ph1(lot.profile.phTooAcid)])
  keyValues(f, params)

  // Courbe
  const phs = measureSeries(events, lot.startedAt, 'ph')
  const temps = measureSeries(events, lot.startedAt, 'tempC')
  if (phs.length || temps.length) {
    f.heading('Courbe')
    f.need(200)
    chart(f.page, f.y, lot, phs, temps)
    f.y += 196
  }

  // Mesures
  const measures = events.filter(e => e.type === 'mesure').sort((a, b) => a.at - b.at)
  f.heading(`Mesures (${measures.length})`)
  if (!measures.length) f.para('Aucune mesure.', 10, MUTED)
  else {
    const cols = [0, 110, 150, 195, 245, 300]
    const head = ['Date', 'Jour', 'pH', '°C', 'SCOBY', 'Note']
    const row = (vals: string[], bold = false, color = INK) => {
      const noteLines = wrap(vals[5], W - cols[5], 9)
      const h = Math.max(1, noteLines.length) * 12.6 + 2
      f.need(h)
      vals.slice(0, 5).forEach((v, i) => f.page.text(MARGIN + cols[i], f.y, v, { size: 9, bold, color }))
      noteLines.forEach((l, i) => f.page.text(MARGIN + cols[5], f.y + i * 12.6, l, { size: 9, bold, color }))
      f.y += h
    }
    row(head, true, MUTED)
    for (const m of measures) {
      row([fmt(m.at), fmtNum(Math.round(((m.at - lot.startedAt) / 86_400_000) * 10) / 10), m.ph != null ? fmtNum(m.ph) : '', m.tempC != null ? fmtNum(m.tempC) : '', m.scobyG != null ? `${fmtNum(m.scobyG)} g` : '', [m.pellicle, m.text].filter(Boolean).join(' · ')])
    }
  }

  // Journal
  const journal = events.filter(e => e.type !== 'mesure').sort((a, b) => a.at - b.at)
  if (journal.length) {
    f.heading('Journal')
    for (const e of journal) {
      const text = `${fmt(e.at)} · ${EVENT_LABEL[e.type]}${describeEvent(e) ? ` : ${describeEvent(e)}` : ''}`
      f.para(text, 9.5)
      f.y += 2
    }
  }

  // Photos (miniatures, les plus récentes)
  const photos = (input.photos ?? []).slice().sort((a, b) => a.at - b.at).slice(-MAX_PHOTOS)
  if (photos.length) {
    f.heading(`Photos${(input.photos?.length ?? 0) > MAX_PHOTOS ? ` (${MAX_PHOTOS} plus récentes sur ${input.photos!.length})` : ''}`)
    const cell = (W - 2 * 12) / 3, imgH = cell * 0.75
    photos.forEach((ph, i) => {
      if (i % 3 === 0) { f.need(imgH + 20); if (i) f.y += imgH + 20 }
      const x = MARGIN + (i % 3) * (cell + 12)
      // Photo ajustée dans la case sans déformation (portrait ou paysage).
      const sz = jpegSize(ph.jpeg)
      const k = sz ? Math.min(cell / sz.width, imgH / sz.height) : 1
      const w = sz ? sz.width * k : cell, hh = sz ? sz.height * k : imgH
      if (!f.page.jpeg(ph.jpeg, x + (cell - w) / 2, f.y + (imgH - hh) / 2, w, hh)) f.page.rect(x, f.y, cell, imgH, undefined, RULE)
      f.page.text(x, f.y + imgH + 4, fmt(ph.at), { size: 8, color: MUTED })
    })
    f.y += imgH + 20
  }

  // Pied de page
  const n = doc.pages.length
  doc.pages.forEach((pg, i) => {
    pg.line(MARGIN, A4.height - 40, MARGIN + W, A4.height - 40, RULE, 0.5)
    pg.text(MARGIN, A4.height - 34, 'Valeurs indicatives (durées, seuils, estimation), pas un avis médical.', { size: 7.5, color: MUTED })
    const right = `${lot.name} · page ${i + 1}/${n}`
    pg.text(MARGIN + W - measure(right, 7.5), A4.height - 34, right, { size: 7.5, color: MUTED })
  })
  return doc.toBytes()
}

const measure = (s: string, size: number) => Math.ceil(textWidth(s, size))

function keyValues(f: Flow, rows: [string, string][]) {
  for (const [k, v] of rows) {
    const lines = wrap(v, W - 170, 10)
    f.need(lines.length * 14)
    f.page.text(MARGIN, f.y, k, { size: 10, color: MUTED })
    lines.forEach((l, i) => f.page.text(MARGIN + 170, f.y + i * 14, l, { size: 10, color: INK }))
    f.y += lines.length * 14
  }
}

/** Courbe pH (axe gauche, trait plein) et température (axe droit, pointillés), zone cible et seuil. */
function chart(pg: Page, top: number, lot: Lot, phs: { x: number; y: number }[], temps: { x: number; y: number }[]) {
  const left = MARGIN + 30, right = MARGIN + W - 34, h = 150, bottom = top + h
  const xMax = dayAxisMax([...phs, ...temps].map(p => p.x))
  const sx = (x: number) => left + (x / xMax) * (right - left)
  pg.rect(left, top, right - left, h, undefined, RULE)
  const p = lot.profile
  if (phs.length) {
    const dom = domain(phs.map(q => q.y), [p.phMaxReady, p.phTooAcid])
    const sy = (y: number) => top + ((dom[1] - y) / (dom[1] - dom[0])) * h
    if (p.phMaxReady != null) {
      const lo = Math.max(dom[0], p.phTooAcid ?? dom[0])
      pg.rect(left, sy(p.phMaxReady), right - left, sy(lo) - sy(p.phMaxReady), OK_ZONE)
    }
    if (p.phTooAcid != null) pg.line(left, sy(p.phTooAcid), right, sy(p.phTooAcid), DANGER, 0.8, [4, 3])
    for (const t of niceTicks(dom[0], dom[1], 4)) {
      if (t < dom[0] || t > dom[1]) continue
      pg.line(left - 3, sy(t), left, sy(t), MUTED, 0.5)
      pg.text(left - 28, sy(t) - 4, fmtNum(t), { size: 7.5, color: MUTED })
    }
    pg.polyline(phs.map(q => [sx(q.x), sy(q.y)]), PRINT_COLOR[lot.culture], 1.6)
    for (const q of phs) pg.circle(sx(q.x), sy(q.y), 2, PRINT_COLOR[lot.culture])
  }
  if (temps.length) {
    const dom = domain(temps.map(q => q.y), [], 0.1, 4)
    const sy = (y: number) => top + ((dom[1] - y) / (dom[1] - dom[0])) * h
    for (const t of niceTicks(dom[0], dom[1], 4)) {
      if (t < dom[0] || t > dom[1]) continue
      pg.line(right, sy(t), right + 3, sy(t), MUTED, 0.5)
      pg.text(right + 6, sy(t) - 4, fmtNum(t), { size: 7.5, color: MUTED })
    }
    pg.polyline(temps.map(q => [sx(q.x), sy(q.y)]), MUTED, 1, [2, 2])
  }
  for (const t of niceTicks(0, xMax, 6)) {
    if (!Number.isInteger(t)) continue
    pg.line(sx(t), bottom, sx(t), bottom + 3, MUTED, 0.5)
    pg.text(sx(t) - 6, bottom + 5, `J${t}`, { size: 7.5, color: MUTED })
  }
  // Légende
  let x = left
  const ly = bottom + 22
  const item = (draw: () => void, label: string) => { draw(); pg.text(x + 22, ly - 4, label, { size: 8, color: MUTED }); x += 30 + measure(label, 8) }
  if (phs.length) item(() => pg.line(x, ly, x + 16, ly, PRINT_COLOR[lot.culture], 1.6), 'pH (axe gauche)')
  if (temps.length) item(() => pg.line(x, ly, x + 16, ly, MUTED, 1, [2, 2]), 'température °C (axe droit)')
  if (phs.length && p.phMaxReady != null) item(() => pg.rect(x, ly - 5, 16, 10, OK_ZONE), 'zone cible')
  if (phs.length && p.phTooAcid != null) item(() => pg.line(x, ly, x + 16, ly, DANGER, 0.8, [4, 3]), 'seuil trop acide')
}

export const pdfFileName = (lot: Lot, now: number) => {
  const slug = (lot.name || 'lot').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'lot'
  return `fiche-${slug}-${new Date(now).toISOString().slice(0, 10)}.pdf`
}

