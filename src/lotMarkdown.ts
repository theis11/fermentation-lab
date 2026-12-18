import { CULTURES } from './profiles.ts'
import { computeStatus } from './status.ts'
import { fmtNum } from './format.ts'
import { dayOf, describeEvent, EVENT_LABEL, paramRows, summaryRows } from './lotFacts.ts'
import type { Lot, LotEvent } from './types.ts'

/**
 * Fiche de production d'un lot en Markdown : texte lisible tel quel, collable dans une application
 * de notes, versionnable. Fonction pure : données → texte. Mêmes rubriques que la fiche PDF, plus la
 * recette, la culture de l'hôtel et les sorties de stock ; les photos sont comptées, pas incluses.
 */

export interface MarkdownInput {
  lot: Lot
  events: LotEvent[]
  now: number
  q10: number
  /** Format de date avec l'année (injecté pour des tests stables). */
  fmt: (t: number) => string
  /** Recette d'origine : nom, numéro de version et « ce qui change » de cette version. */
  recipe?: { name: string; n: number; change?: string } | null
  /** Culture de l'hôtel utilisée (SCOBY, grains…). */
  culture?: { name: string } | null
  /** Sorties de stock liées au lot, déjà formatées (« Thé noir », « 10 g »). */
  stock?: { name: string; qty: string }[]
  photoCount?: number
}

export const MARKDOWN_VERSION = 1

/** Échappe ce qui changerait le rendu d'un texte libre (emphase, liens, titres, HTML, tableaux). */
export function mdText(s: string): string {
  return s.replace(/\r\n?/g, '\n').replace(/[\\`*_[\]<>|#~]/g, c => `\\${c}`).replace(/^(\s*)([-+]|\d+\.)(\s)/gm, (_, a: string, b: string, c: string) => `${a}${b.replace(/[-+.]/, (m: string) => `\\${m}`)}${c}`)
}

/** Cellule de tableau : une seule ligne, barres verticales échappées. */
const cell = (s: string) => mdText(s).replace(/\n+/g, ' ').trim()

/** Valeur d'en-tête YAML : toujours entre guillemets doubles. */
const yaml = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ')}"`

function table(head: string[], rows: string[][]): string[] {
  return [`| ${head.join(' | ')} |`, `|${head.map(() => ' --- ').join('|')}|`, ...rows.map(r => `| ${r.map(cell).join(' | ')} |`)]
}

const keyValues = (rows: [string, string][]) => rows.map(([k, v]) => `- **${cell(k)}** : ${cell(v)}`)

export function lotMarkdown(input: MarkdownInput): string {
  const { lot, events, now, q10, fmt } = input
  const st = computeStatus(lot, events, now)
  const c = CULTURES[lot.culture]
  const name = lot.name || 'Lot sans nom'
  const out: string[] = []

  // En-tête YAML : lisible par les applications de notes (Obsidian, Logseq…), ignoré ailleurs.
  out.push('---')
  out.push(`fiche: "fermentation-lab/lot"`)
  out.push(`version: ${MARKDOWN_VERSION}`)
  out.push(`lot: ${yaml(name)}`)
  out.push(`culture: ${lot.culture}`)
  out.push(`demarre: ${new Date(lot.startedAt).toISOString()}`)
  if (lot.endedAt) out.push(`termine: ${new Date(lot.endedAt).toISOString()}`)
  out.push(`etat: ${yaml(st.label)}`)
  if (lot.failed) out.push('rate: true')
  if (input.recipe) out.push(`recette: ${yaml(input.recipe.name)}`, `recette_version: ${input.recipe.n}`)
  out.push(`genere: ${new Date(now).toISOString()}`)
  out.push('---', '')

  out.push(`# ${mdText(name)}`, '')
  out.push(`${c.label} · démarré le ${fmt(lot.startedAt)} · état : ${mdText(st.label)}${lot.archived ? ' (archivé)' : ''}`, '')
  const origin: string[] = []
  if (input.recipe) origin.push(`Recette « ${mdText(input.recipe.name)} », version ${input.recipe.n}${input.recipe.change ? ` (${mdText(input.recipe.change)})` : ''}`)
  if (input.culture) origin.push(`Culture : ${mdText(input.culture.name)}`)
  if (origin.length) out.push(origin.join(' · '), '')

  out.push('## Résumé', '', ...keyValues(summaryRows(lot, events, now, q10)), '')
  out.push('## Paramètres', '', ...keyValues(paramRows(lot)), '')

  if (input.stock?.length) {
    out.push('## Ingrédients sortis du stock', '', ...input.stock.map(s => `- ${mdText(s.name)} : ${mdText(s.qty)}`), '')
  }

  const measures = events.filter(e => e.type === 'mesure').sort((a, b) => a.at - b.at)
  out.push(`## Mesures (${measures.length})`, '')
  if (!measures.length) out.push('Aucune mesure.', '')
  else {
    const withScoby = measures.some(m => m.scobyG != null)
    const head = ['Date', 'Jour', 'pH', '°C', ...(withScoby ? ['SCOBY'] : []), 'Note']
    out.push(...table(head, measures.map(m => [
      fmt(m.at), dayOf(lot, m.at), m.ph != null ? fmtNum(m.ph) : '', m.tempC != null ? fmtNum(m.tempC) : '',
      ...(withScoby ? [m.scobyG != null ? `${fmtNum(m.scobyG)} g` : ''] : []),
      [m.pellicle, m.text].filter(Boolean).join(' · '),
    ])), '')
  }

  const journal = events.filter(e => e.type !== 'mesure').sort((a, b) => a.at - b.at)
  if (journal.length) {
    out.push('## Journal', '')
    for (const e of journal) {
      const d = describeEvent(e)
      out.push(`- ${fmt(e.at)} · **${EVENT_LABEL[e.type]}**${d ? ` : ${cell(d)}` : ''}`)
    }
    out.push('')
  }

  if (input.photoCount) out.push(`${input.photoCount} photo${input.photoCount > 1 ? 's' : ''} dans l’application, non incluse${input.photoCount > 1 ? 's' : ''} dans cette fiche.`, '')

  out.push('---', '', `*Fiche générée par Fermentation Lab le ${fmt(now)}. Valeurs indicatives (durées, seuils, estimation), pas un avis médical.*`, '')
  return out.join('\n')
}

export const markdownFileName = (lot: Lot, now: number) => {
  const slug = (lot.name || 'lot').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'lot'
  return `fiche-${slug}-${new Date(now).toISOString().slice(0, 10)}.md`
}
