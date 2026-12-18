import test from 'node:test'
import assert from 'node:assert/strict'
import { lotMarkdown, markdownFileName, mdText, MARKDOWN_VERSION } from '../src/lotMarkdown.ts'
import { lotPdf } from '../src/lotReport.ts'
import { paramRows, summaryRows } from '../src/lotFacts.ts'
import { markFailed, newLot } from '../src/lots.ts'

const H = 3_600_000, D = 24 * H
const fmt = t => `J+${Math.round(t / H)}h`
const lot = newLot({ id: 'k', culture: 'kombucha', name: 'Kombucha « été » #3', startedAt: 0, tempC: 24, params: { volumeL: 2, teaG: 10, sugarG: 140 } })
const events = [
  { id: 'd', lotId: 'k', at: 0, type: 'demarrage', text: 'Démarrage du lot (recette « Classique », version 2)' },
  { id: 'm1', lotId: 'k', at: D, type: 'mesure', ph: 4.1, tempC: 23.5 },
  { id: 'm2', lotId: 'k', at: 3 * D + 12 * H, type: 'mesure', ph: 3.6, text: 'goût *doux* | léger' },
  { id: 'n', lotId: 'k', at: 2 * D, type: 'note', text: 'Pellicule fine\n- pas de moisissure' },
]
const md = (extra = {}) => lotMarkdown({ lot, events, now: 4 * D, q10: 2.5, fmt, ...extra })

test('fiche Markdown : en-tête YAML, titre, rubriques dans l’ordre', () => {
  const s = md()
  const lines = s.split('\n')
  assert.equal(lines[0], '---')
  assert.ok(s.includes(`version: ${MARKDOWN_VERSION}\n`))
  assert.ok(s.includes('lot: "Kombucha « été » #3"\n'))
  assert.ok(s.includes('culture: kombucha\ndemarre: 1970-01-01T00:00:00.000Z\n'))
  assert.ok(s.includes('# Kombucha « été » \\#3\n'))
  const order = ['## Résumé', '## Paramètres', '## Mesures (2)', '## Journal'].map(h => s.indexOf(h))
  assert.ok(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), order.join(','))
  assert.ok(!s.includes('## Ingrédients sortis du stock'))
  assert.ok(s.trimEnd().endsWith('pas un avis médical.*'))
})

test('fiche Markdown : mêmes résumé et paramètres que la fiche PDF', () => {
  const s = md()
  for (const [k, v] of [...summaryRows(lot, events, 4 * D, 2.5), ...paramRows(lot)]) assert.ok(s.includes(`- **${k}** : ${v}\n`), `${k} : ${v}`)
  assert.ok(s.includes('- **Thé** : 10 g\n'))
  assert.ok(s.includes('- **Dernier pH** : 3,6\n'))
  // La fiche PDF se construit toujours avec les fonctions partagées.
  assert.ok(lotPdf({ lot, events, now: 4 * D, q10: 2.5, fmt }).length > 1000)
})

test('fiche Markdown : tableau des mesures et journal, textes libres échappés', () => {
  const s = md()
  assert.ok(s.includes('| Date | Jour | pH | °C | Note |\n| --- | --- | --- | --- | --- |\n'))
  assert.ok(s.includes('| J+24h | 1 | 4,1 | 23,5 |  |\n'))
  assert.ok(s.includes('| J+84h | 3,5 | 3,6 |  | goût \\*doux\\* \\| léger |\n'))
  // Pas de colonne SCOBY sans pesée.
  assert.ok(!s.includes('SCOBY |'))
  // Une note sur plusieurs lignes reste une seule puce.
  assert.ok(s.includes('- J+48h · **Note** : Pellicule fine \\- pas de moisissure\n'))
  assert.equal(mdText('a_b [x](y) <script>'), 'a\\_b \\[x\\](y) \\<script\\>')
  assert.equal(mdText('1. premier\n+ plus'), '1\\. premier\n\\+ plus')
})

test('fiche Markdown : recette, culture, stock, photos, lot raté', () => {
  const failed = markFailed(lot, 3 * D, 'Moisissure', 'tache verte')
  const s = lotMarkdown({ lot: failed, events, now: 4 * D, q10: 2.5, fmt, recipe: { name: 'Classique', n: 2, change: 'plus de sucre' }, culture: { name: 'Mère 2025' }, stock: [{ name: 'Thé noir', qty: '10 g' }, { name: 'Sucre', qty: '140 g' }], photoCount: 3 })
  assert.ok(s.includes('recette: "Classique"\nrecette_version: 2\n'))
  assert.ok(s.includes('rate: true\n'))
  assert.ok(s.includes('Recette « Classique », version 2 (plus de sucre) · Culture : Mère 2025\n'))
  assert.ok(s.includes('## Ingrédients sortis du stock\n\n- Thé noir : 10 g\n- Sucre : 140 g\n'))
  assert.ok(s.includes('- **Lot raté** : Moisissure : tache verte\n'))
  assert.ok(s.includes('3 photos dans l’application, non incluses dans cette fiche.'))
  const scoby = lotMarkdown({ lot, events: [{ id: 's', lotId: 'k', at: D, type: 'mesure', scobyG: 160 }], now: 2 * D, q10: 2.5, fmt })
  assert.ok(scoby.includes('| Date | Jour | pH | °C | SCOBY | Note |') && scoby.includes('| 160 g |'))
})

test('fiche Markdown : lot sans mesure ni nom, guillemets dans le YAML', () => {
  const bare = newLot({ id: 'y', culture: 'yogurt', name: '', startedAt: 0, tempC: 42, params: {} })
  const s = lotMarkdown({ lot: bare, events: [], now: H, q10: 2.5, fmt })
  assert.ok(s.includes('# Lot sans nom\n'))
  assert.ok(s.includes('Aucune mesure.'))
  assert.ok(!s.includes('## Journal'))
  const q = lotMarkdown({ lot: { ...bare, name: 'Le "bon" \\ lot' }, events: [], now: H, q10: 2.5, fmt })
  assert.ok(q.includes('lot: "Le \\"bon\\" \\\\ lot"\n'))
})

test('nom de fichier Markdown', () => {
  assert.equal(markdownFileName(lot, Date.UTC(2026, 11, 18)), 'fiche-kombucha-ete-3-2026-12-18.md')
})
