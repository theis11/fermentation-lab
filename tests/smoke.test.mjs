import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('appId cohérent', () => {
  const cfg = readFileSync('capacitor.config.ts', 'utf8')
  assert.match(cfg, /app\.fermentationlab\.mobile/)
})
