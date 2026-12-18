import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SHEETS, checkSheets, partsFor, sourcedShare } from '../src/sheets.ts'
import { SOURCES } from '../src/sources.ts'

test('trois fiches : démarrage, contamination, conservation', () => {
  assert.deepEqual(SHEETS.map(s => s.id), ['demarrage', 'contamination', 'conservation'])
  for (const s of SHEETS) assert.ok(s.title && s.intro && s.parts.length, s.id)
})

test('chaque point a une source connue ou la mention « non sourcé »', () => {
  assert.deepEqual(checkSheets(), [])
  const bad = [{ id: 'x', title: 't', intro: 'i', parts: [{ culture: 'kefir', heading: 'h', items: [{ text: 'sans rien du tout' }, { text: 'source inconnue', sources: ['nope'] }] }] }]
  assert.equal(checkSheets(bad).length, 2)
})

test('chaque culture a sa partie dans chaque fiche', () => {
  for (const s of SHEETS) for (const c of ['kombucha', 'kefir', 'waterKefir', 'yogurt']) {
    assert.ok(s.parts.some(p => p.culture === c), `${s.id} ${c}`)
  }
})

test('filtre par culture : les parties générales restent', () => {
  const cont = SHEETS.find(s => s.id === 'contamination')
  const k = partsFor(cont, 'kefir')
  assert.deepEqual(k.map(p => p.heading), ['Kéfir de lait', 'Dans l’application'])
  assert.equal(partsFor(cont, 'all').length, cont.parts.length)
})

test('part sourcée signalée ; toutes les sources sont des liens https', () => {
  const d = sourcedShare(SHEETS[0])
  assert.equal(d.sourced, 13)
  assert.equal(d.unsourced, 2)
  for (const s of Object.values(SOURCES)) assert.equal(new URL(s.url).protocol, 'https:')
})
