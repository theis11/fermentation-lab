import { computeStatus, formatDuration, lastValue } from './status.ts'
import { estimateEnd, formatEstimate } from './estimate.ts'
import { fmtNum } from './format.ts'
import { ph1 } from './phguide.ts'
import { continuousRows, describeContinuous, isContinuousKombucha } from './continuous.ts'
import type { EventType, Lot, LotEvent } from './types.ts'

/**
 * Contenu commun aux fiches d'un lot (PDF et Markdown) : mêmes libellés, mêmes valeurs.
 * Fonctions pures, sans mise en page.
 */

export const EVENT_LABEL: Record<EventType, string> = {
  demarrage: 'Démarrage', mesure: 'Mesure', note: 'Note', photo: 'Photo', etape: 'Étape',
  nourrissage: 'Réapprovisionnement', recolte: 'Prélèvement', echec: 'Échec',
}

export function describeEvent(e: LotEvent): string {
  const c = describeContinuous(e)
  if (c != null) return c
  if (e.type !== 'mesure') return e.text ?? (e.type === 'photo' ? 'Photo ajoutée' : '')
  return [
    e.ph != null ? `pH ${fmtNum(e.ph)}` : null,
    e.tempC != null ? `${fmtNum(e.tempC)} °C` : null,
    e.scobyG != null ? `SCOBY ${fmtNum(e.scobyG)} g` : null,
    e.pellicle ? `pellicule : ${e.pellicle}` : null,
    e.text ?? null,
  ].filter(Boolean).join(' · ')
}

/** Résumé : dernier pH, dernière température, durée, estimation indicative, échec, alertes. */
export function summaryRows(lot: Lot, events: LotEvent[], now: number, q10: number): [string, string][] {
  const st = computeStatus(lot, events, now)
  const ph = lastValue(events, 'ph')
  const temp = lastValue(events, 'tempC')
  const est = st.key === 'over' ? null : estimateEnd(lot, events, now, q10)
  const rows: [string, string][] = [
    ['Dernier pH', ph != null ? fmtNum(ph) : '—'],
    ['Dernière température', `${fmtNum(temp ?? lot.tempC)} °C${temp == null ? ' (prévue)' : ''}`],
    [lot.endedAt ? 'Durée totale' : 'Durée écoulée', formatDuration(((lot.endedAt ?? now) - lot.startedAt) / 3_600_000)],
  ]
  if (est) rows.push(['Fin estimée (indicatif)', formatEstimate(est, now)])
  if (isContinuousKombucha(lot) && lot.stage === 'f1') rows.push(...continuousRows(lot, events, now))
  if (lot.failReason) rows.push(['Lot raté', lot.failReason + (lot.failNote ? ` : ${lot.failNote}` : '')])
  if (st.flags.includes('ph-high')) rows.push(['Alerte', `pH au-dessus de ${fmtNum(lot.profile.phMaxReady!)} après la durée minimale`])
  if (st.key === 'over') rows.push(['Alerte', `pH sous ${fmtNum(lot.profile.phTooAcid!)} : trop fermenté`])
  return rows
}

/** Paramètres du lot : température prévue, quantités renseignées, durée cible, seuils de pH. */
export function paramRows(lot: Lot): [string, string][] {
  const p = lot.params
  const rows: [string, string][] = [['Température prévue', `${fmtNum(lot.tempC)} °C`]]
  if (p.volumeL != null) rows.push(['Volume', `${fmtNum(p.volumeL)} L`])
  if (p.teaG != null) rows.push(['Thé', `${fmtNum(p.teaG)} g`])
  if (p.sugarG != null) rows.push(['Sucre', `${fmtNum(p.sugarG)} g`])
  if (p.scobyG != null) rows.push(['SCOBY au départ', `${fmtNum(p.scobyG)} g`])
  if (p.grainsG != null) rows.push(['Grains', `${fmtNum(p.grainsG)} g`])
  if (p.milkMl != null) rows.push(['Lait', `${fmtNum(p.milkMl)} mL`])
  rows.push(['Durée cible', lot.continuous ? 'en continu' : `${formatDuration(lot.profile.minHours)} à ${formatDuration(lot.profile.maxHours)}`])
  if (lot.profile.phMaxReady != null) rows.push(['Seuil de pH (prêt)', ph1(lot.profile.phMaxReady)])
  if (lot.profile.phTooAcid != null) rows.push(['Seuil de pH (trop acide)', ph1(lot.profile.phTooAcid)])
  return rows
}

/** Jour depuis le démarrage, au dixième (« 2,5 »). */
export const dayOf = (lot: Lot, at: number) => fmtNum(Math.round(((at - lot.startedAt) / 86_400_000) * 10) / 10)
