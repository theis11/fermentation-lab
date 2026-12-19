import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { contrast, themeTokens, auditTheme, TEXT_TOKENS } from '../src/contrast.ts'

const css = fs.readFileSync(new URL('../src/theme.css', import.meta.url), 'utf8')

test('contraste WCAG : valeurs de référence', () => {
  assert.equal(Math.round(contrast('#000000', '#ffffff') * 10) / 10, 21)
  assert.equal(contrast('#777777', '#777777'), 1)
  assert.ok(Math.abs(contrast('#767676', '#ffffff') - 4.54) < 0.01)
})

for (const [name, sel] of [['sombre', ":root, :root[data-theme='dark']"], ['clair', ":root[data-theme='light']"]]) {
  test(`thème ${name} : tous les jetons respectent WCAG AA`, () => {
    const t = themeTokens(css, sel)
    for (const k of [...TEXT_TOKENS, 'bg', 'surface', 'surface-2', 'on-accent']) assert.ok(t[k], `jeton ${k} absent`)
    assert.deepEqual(auditTheme(t), [])
  })
}

test('le document du design system reprend les mêmes valeurs que theme.css', () => {
  const doc = fs.readFileSync(new URL('../docs/design-system.md', import.meta.url), 'utf8')
  const dark = themeTokens(css, ":root, :root[data-theme='dark']")
  const light = themeTokens(css, ":root[data-theme='light']")
  for (const m of doc.matchAll(/^\| ([\w-]+) \| (#[0-9a-f]{6}) \| (#[0-9a-f]{6}) \|/gm)) {
    assert.equal(dark[m[1]], m[2], `sombre ${m[1]}`)
    assert.equal(light[m[1]], m[3], `clair ${m[1]}`)
  }
})

// Pictogrammes de culture (pastille surface-2) : élément graphique, WCAG 1.4.11 exige 3:1.
for (const [name, sel] of [['sombre', ":root, :root[data-theme='dark']"], ['clair', ":root[data-theme='light']"]]) {
  test(`thème ${name} : pictogrammes de culture lisibles (3:1) sur leur pastille`, () => {
    const t = themeTokens(css, sel)
    for (const k of ['kombucha', 'kefir', 'water-kefir', 'yogurt']) {
      const r = contrast(t[k], t['surface-2'])
      assert.ok(r >= 3, `${k} ${t[k]} sur ${t['surface-2']} : ${r.toFixed(2)}`)
      assert.ok(contrast(t[k], t.surface) >= 3, `${k} sur surface`)
    }
  })
}
