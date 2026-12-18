import test from 'node:test'
import assert from 'node:assert/strict'
import { PdfDoc, textWidth, wrap, winAnsiByte, jpegSize } from '../src/pdf.ts'
import { lotPdf, pdfFileName, describeEvent, MAX_PHOTOS } from '../src/lotReport.ts'
import { newLot } from '../src/lots.ts'

const latin1 = bytes => Array.from(bytes, b => String.fromCharCode(b)).join('')
const H = 3_600_000, D = 24 * H

/** Contrôle de structure : en-tête, fin, et chaque entrée de la table xref pointe sur son objet. */
function checkStructure(bytes) {
  const s = latin1(bytes)
  assert.ok(s.startsWith('%PDF-1.4\n'))
  assert.ok(s.endsWith('%%EOF\n'))
  const startxref = Number(s.match(/startxref\n(\d+)\n%%EOF\n$/)[1])
  assert.equal(s.slice(startxref, startxref + 4), 'xref')
  const [, count] = s.slice(startxref).match(/^xref\n0 (\d+)\n/)
  const entries = s.slice(startxref).split('\n').slice(3, 2 + Number(count))
  entries.forEach((e, i) => assert.equal(s.slice(Number(e.slice(0, 10)), Number(e.slice(0, 10)) + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`, `objet ${i + 1}`))
  // Longueurs des flux exactes.
  for (const m of s.matchAll(/\/Length (\d+)[^\n]*>>\nstream\n/g)) {
    const start = m.index + m[0].length
    assert.equal(s.slice(start + Number(m[1]), start + Number(m[1]) + 10), '\nendstream')
  }
  return s
}

test('encodage WinAnsi : accents, apostrophe typographique, guillemets, caractère inconnu', () => {
  assert.equal(winAnsiByte('é'), 0xe9)
  assert.equal(winAnsiByte('’'), 0x92)
  assert.equal(winAnsiByte('«'), 0xab)
  assert.equal(winAnsiByte('œ'), 0x9c)
  assert.equal(winAnsiByte('€'), 0x80)
  assert.equal(winAnsiByte('\u202f'), 0xa0)
  assert.equal(winAnsiByte('😀'), 63)
})

test('métriques Helvetica et coupure des lignes', () => {
  assert.equal(textWidth('a', 10), 5.56)
  assert.equal(textWidth('W', 10, true), 9.44)
  assert.ok(textWidth('Mmm', 12, true) > textWidth('Mmm', 12))
  const lines = wrap('Le kombucha se pilote surtout au pH et à la température, sur plusieurs jours.', 120, 10)
  assert.ok(lines.length > 1)
  for (const l of lines) assert.ok(textWidth(l, 10) <= 120, l)
  assert.deepEqual(wrap('un\ndeux', 500, 10), ['un', 'deux'])
  const long = wrap('x'.repeat(100), 50, 10)
  assert.ok(long.every(l => textWidth(l, 10) <= 50))
  assert.equal(long.join(''), 'x'.repeat(100))
})

test('dimensions JPEG lues dans le marqueur SOF', () => {
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 240, 1, 64, 3, 1, 0x22, 0, 0xff, 0xd9])
  assert.deepEqual(jpegSize(jpg), { width: 320, height: 240, components: 3 })
  assert.equal(jpegSize(new Uint8Array([0x89, 0x50])), null)
})

test('document minimal valide, texte échappé', () => {
  const doc = new PdfDoc({ title: 'Essai (1)', created: new Date(Date.UTC(2026, 11, 18)) })
  doc.addPage().text(40, 40, 'Kéfir (lait) \\ fin', { size: 12 })
  const s = checkStructure(doc.toBytes())
  assert.ok(s.includes('(K\xe9fir \\(lait\\) \\\\ fin) Tj'))
  assert.ok(s.includes('/Title (Essai \\(1\\))'))
  assert.ok(s.includes('/CreationDate (D:20261218000000Z)'))
})

const fmt = t => `J+${Math.round(t / H)}h`
const lot = newLot({ id: 'k', culture: 'kombucha', name: 'Kombucha « été »', startedAt: 0, tempC: 24, params: { volumeL: 2, teaG: 20, sugarG: 140 } })
const measures = n => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, lotId: 'k', at: (i + 1) * 12 * H, type: 'mesure', ph: 4.5 - i * 0.05, tempC: 24 + (i % 3), text: i % 5 === 0 ? 'Goût encore sucré, voile qui s’épaissit doucement sur toute la surface du bocal.' : undefined }))

test('fiche de lot : sections, valeurs, alerte et pied de page', () => {
  const events = [{ id: 'd', lotId: 'k', at: 0, type: 'demarrage', text: 'Démarrage du lot' }, ...measures(4), { id: 'n', lotId: 'k', at: 50 * H, type: 'note', text: 'Odeur vinaigrée' }]
  const s = checkStructure(lotPdf({ lot, events, now: 60 * H, q10: 2.5, fmt }))
  for (const t of ['FERMENTATION LAB', 'R\xe9sum\xe9', 'Param\xe8tres', 'Courbe', 'Mesures \\(4\\)', 'Journal', 'Odeur vinaigr\xe9e', 'pas un avis m\xe9dical', 'page 1/1', 'Fin estim\xe9e \\(indicatif\\)']) {
    assert.ok(s.includes(t), t)
  }
  assert.ok(s.includes('Kombucha \xab \xe9t\xe9 \xbb'))
  assert.equal((s.match(/\/Type \/Page /g) || []).length, 1)
})

test('fiche longue : plusieurs pages, numérotées', () => {
  const s = checkStructure(lotPdf({ lot, events: measures(80), now: 41 * D, q10: 2.5, fmt }))
  const pages = (s.match(/\/Type \/Page /g) || []).length
  assert.ok(pages >= 3, `${pages} pages`)
  assert.ok(s.includes(`page ${pages}/${pages}`))
})

test('photos : miniatures JPEG embarquées (6 au plus), image illisible remplacée par un cadre', () => {
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 3, 0, 4, 3, 1, 0x22, 0, 0xff, 0xd9])
  const photos = Array.from({ length: 8 }, (_, i) => ({ at: i * H, jpeg: jpg }))
  photos.push({ at: 99 * H, jpeg: new Uint8Array([1, 2, 3]) })
  const s = checkStructure(lotPdf({ lot, events: measures(2), photos, now: 100 * H, q10: 2.5, fmt }))
  assert.equal((s.match(/\/Subtype \/Image/g) || []).length, MAX_PHOTOS - 1)
  assert.ok(s.includes('/Filter /DCTDecode'))
  assert.ok(s.includes('6 plus r\xe9centes sur 9'))
})

test('lot sans mesure ni photo ; nom de fichier', () => {
  const s = checkStructure(lotPdf({ lot: { ...lot, name: '' }, events: [], now: H, q10: 2.5, fmt }))
  assert.ok(s.includes('Aucune mesure.'))
  assert.ok(!s.includes('Courbe'))
  assert.equal(pdfFileName(lot, Date.UTC(2026, 11, 18)), 'fiche-kombucha-ete-2026-12-18.pdf')
  assert.equal(describeEvent({ type: 'mesure', ph: 3.4, tempC: 24.5, text: 'ok' }), 'pH 3,4 · 24,5 °C · ok')
})
