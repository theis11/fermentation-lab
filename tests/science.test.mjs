import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  REFERENCES, LIBRARY, THEMES, LEVELS, DISCLAIMER, validateLibrary, missingFields, filterReferences,
  countByTheme, citation, identifierText, fmtVerified, needsReview,
} from '../src/science.ts'

test('bibliothèque : 14 références du cadrage, valides', () => {
  assert.equal(LIBRARY.format, 'fermentation-lab-science')
  assert.equal(LIBRARY.version, 1)
  assert.equal(REFERENCES.length, 14)
  assert.deepEqual(validateLibrary(LIBRARY), [])
})

test('chaque référence a un lien https et une date de vérification', () => {
  for (const r of REFERENCES) {
    assert.equal(new URL(r.url).protocol, 'https:', r.id)
    assert.match(r.verifiedAt, /^\d{4}-\d{2}-\d{2}$/, r.id)
    assert.ok(r.summary.length > 10, r.id)
    assert.ok(r.levelLabel, r.id)
  }
})

test('répartition par thème : 2 généraux, 4 kombucha, 4 kéfir, 4 yaourt', () => {
  assert.deepEqual(countByTheme(REFERENCES), { all: 14, fermentes: 2, kombucha: 4, kefir: 4, yaourt: 4 })
})

test('rien d’inventé : aucun titre (absent du cadrage), champs manquants signalés', () => {
  for (const r of REFERENCES) assert.ok(missingFields(r).includes('title'), r.id)
  const r = REFERENCES.find(x => x.id === 'isapp-2021-marco')
  assert.deepEqual(missingFields(r), ['title', 'limits'])
  const anon = REFERENCES.find(x => x.id === 'kombucha-sante-mentale')
  assert.deepEqual(missingFields(anon), ['title', 'authors', 'year', 'journal', 'limits'])
})

test('identifiant cohérent avec le lien', () => {
  for (const r of REFERENCES) if (r.identifier) assert.ok(r.url.includes(r.identifier.value), r.id)
})

test('fichier JSON lisible tel quel (sans code) et sans lien externe autre que les références', () => {
  const text = readFileSync(new URL('../src/data/science.json', import.meta.url), 'utf8')
  const urls = text.match(/https?:\/\/[^"]+/g)
  assert.equal(urls.length, 14)
})

test('validation : erreurs claires', () => {
  const ref = { ...REFERENCES[0] }
  const lib = refs => ({ ...LIBRARY, references: refs })
  assert.deepEqual(validateLibrary(lib([{ ...ref, url: 'http://x.org' }])), [`${ref.id} : lien absent ou non https.`])
  assert.deepEqual(validateLibrary(lib([{ ...ref, url: '' }])), [`${ref.id} : lien absent ou non https.`])
  assert.deepEqual(validateLibrary(lib([{ ...ref, verifiedAt: '' }])), [`${ref.id} : date de vérification invalide.`])
  assert.deepEqual(validateLibrary(lib([ref, ref])), [`${ref.id} : identifiant en double.`])
  assert.deepEqual(validateLibrary(lib([{ ...ref, theme: 'vin' }])), [`${ref.id} : thème inconnu.`])
})

test('filtre par thème et par niveau', () => {
  assert.equal(filterReferences(REFERENCES).length, 14)
  const k = filterReferences(REFERENCES, 'kombucha')
  assert.equal(k.length, 4)
  assert.ok(k.every(r => r.theme === 'kombucha'))
  assert.deepEqual(k.map(r => r.year), [2019, 2003, null, null])
  const obs = filterReferences(REFERENCES, 'all', 'observationnel')
  assert.deepEqual(obs.map(r => r.id), ['yaourt-phn-2023', 'yaourt-colorectal'])
  assert.deepEqual(filterReferences(REFERENCES, 'kefir', 'consensus'), [])
  assert.deepEqual(Object.keys(THEMES), ['fermentes', 'kombucha', 'kefir', 'yaourt'])
  for (const r of REFERENCES) assert.ok(LEVELS[r.level].label)
})

test('textes : citation, identifiant, date, mention', () => {
  const marco = REFERENCES.find(x => x.id === 'isapp-2021-marco')
  assert.equal(citation(marco), 'Marco et al. · Nat Rev Gastroenterol Hepatol · 2021')
  assert.equal(identifierText(marco), 'PMC7925329')
  const anon = REFERENCES.find(x => x.id === 'kombucha-sante-mentale')
  assert.equal(citation(anon), anon.label)
  assert.equal(identifierText(REFERENCES.find(x => x.id === 'kombucha-kapp-2019')), 'PMID 30527803')
  assert.equal(identifierText(REFERENCES.find(x => x.id === 'kombucha-fraiz')), '')
  assert.equal(fmtVerified('2026-12-18'), '18 décembre 2026')
  assert.equal(fmtVerified('2027-03-01'), '1er mars 2027')
  assert.equal(DISCLAIMER, 'Information générale, pas un avis médical.')
})

test('relecture tous les six mois', () => {
  assert.equal(needsReview('2026-12-18', new Date(2027, 5, 17).getTime()), false)
  assert.equal(needsReview('2026-12-18', new Date(2027, 5, 18).getTime()), true)
})
