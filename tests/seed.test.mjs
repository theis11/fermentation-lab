import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seedData } from '../src/seed.ts'
import { parseBackup } from '../src/backup.ts'

const NOW = Date.UTC(2026, 11, 18, 10)

test('jeu de test : 200 lots importables, dont 20 actifs, reproductible', () => {
  const b = seedData(200, NOW)
  const back = parseBackup(JSON.stringify(b))
  assert.equal(back.lots.length, 200)
  assert.equal(back.lots.filter(l => !l.archived).length, 20)
  assert.ok(back.events.length > 200 * 4)
  assert.equal(new Set(back.lots.map(l => l.id)).size, 200)
  assert.equal(new Set(back.events.map(e => e.id)).size, back.events.length)
  assert.ok(back.events.every(e => back.lots.some(l => l.id === e.lotId)))
  assert.ok(back.lots.every(l => l.startedAt <= NOW && (l.endedAt ?? 0) <= NOW))
  assert.deepEqual(seedData(200, NOW), b)
})
