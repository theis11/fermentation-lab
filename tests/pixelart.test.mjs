import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gridRects, gridSize, CULTURE_PIXEL, JAR_LOGO, LOGO_KEYS } from '../src/pixelart.ts'
import { prefersReducedMotion, showSplash, SPLASH_MS, VIEW_MS } from '../src/motion.ts'
import { themeTokens } from '../src/contrast.ts'

const url = (p) => new URL(p, import.meta.url)
const css = fs.readFileSync(url('../src/theme.css'), 'utf8')

test('gridRects regroupe les pixels voisins de même couleur', () => {
  assert.deepEqual(gridRects(['##.+', 'o...']), [
    { x: 0, y: 0, w: 2, h: 1, k: '#' }, { x: 3, y: 0, w: 1, h: 1, k: '+' }, { x: 0, y: 1, w: 1, h: 1, k: 'o' },
  ])
  assert.deepEqual(gridRects(['....']), [])
  assert.deepEqual(gridRects(['kkK'], 'kK').map(r => [r.x, r.w, r.k]), [[0, 2, 'k'], [2, 1, 'K']])
})

test('les quatre pictogrammes de culture sont des grilles carrées de 12 pixels, non vides', () => {
  for (const [name, rows] of Object.entries(CULTURE_PIXEL)) {
    assert.equal(gridSize(rows), 12, name)
    assert.ok(gridRects(rows).length > 5, name)
    assert.match(rows.join(''), /^[.#+o]+$/, `${name} : caractère inconnu`)
  }
  assert.equal(new Set(Object.values(CULTURE_PIXEL).map(r => r.join())).size, 4, 'pictogrammes distincts')
})

test('le logo est une grille 16 × 16 qui n’utilise que ses couleurs', () => {
  assert.equal(gridSize(JAR_LOGO), 16)
  for (const ch of JAR_LOGO.join('')) assert.ok(ch === '.' || LOGO_KEYS.includes(ch), ch)
})

test('palette : au plus 16 couleurs distinctes par thème', () => {
  for (const sel of [":root, :root[data-theme='dark']", ":root[data-theme='light']"]) {
    const colors = new Set(Object.values(themeTokens(css, sel)))
    assert.ok(colors.size <= 16, `${sel} : ${colors.size} couleurs`)
    assert.ok(colors.size >= 12, `${sel} : palette trop pauvre (${colors.size})`)
  }
})

test('polices embarquées avec leur licence, sans dépendance npm', () => {
  for (const f of ['pixelify-sans-latin-400-normal.woff2', 'pixelify-sans-latin-700-normal.woff2', 'press-start-2p-latin-400-normal.woff2', 'OFL-pixelify-sans.txt', 'OFL-press-start-2p.txt'])
    assert.ok(fs.statSync(url(`../src/assets/fonts/${f}`)).size > 1000, f)
  for (const f of fs.readdirSync(url('../src/assets/fonts/')).filter(f => f.endsWith('.woff2')))
    assert.ok(css.includes(f), `${f} déclarée dans theme.css`)
  const pkg = JSON.parse(fs.readFileSync(url('../package.json'), 'utf8'))
  assert.ok(!Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).some(n => /fontsource|pixelify|press-start/.test(n)))
})

test('icônes Android : toutes les densités sont présentes et en PNG', () => {
  const res = '../android/app/src/main/res/'
  const png = (p) => fs.readFileSync(url(res + p)).subarray(1, 4).toString() === 'PNG'
  const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 }
  for (const [d, px] of Object.entries(sizes)) {
    for (const n of ['ic_launcher', 'ic_launcher_round']) {
      assert.ok(png(`mipmap-${d}/${n}.png`), `${d}/${n}`)
      const b = fs.readFileSync(url(`${res}mipmap-${d}/${n}.png`))
      assert.equal(b.readUInt32BE(16), px, `${d}/${n} largeur`)
      assert.equal(b.readUInt32BE(20), px, `${d}/${n} hauteur`)
    }
    for (const n of ['ic_launcher_foreground', 'ic_launcher_monochrome']) {
      const b = fs.readFileSync(url(`${res}drawable-${d}/${n}.png`))
      assert.equal(b.readUInt32BE(16), px * 108 / 48, `${d}/${n}`)
    }
  }
  assert.ok(png('drawable-nodpi/ic_splash.png'))
  assert.ok(fs.existsSync(url(res + 'mipmap-anydpi-v26/ic_launcher.xml')))
})

test('animations : réduites sur demande du système', () => {
  const mq = (matches) => ({ matchMedia: () => ({ matches }) })
  assert.equal(prefersReducedMotion(mq(true)), true)
  assert.equal(prefersReducedMotion(mq(false)), false)
  assert.equal(prefersReducedMotion(undefined), false)
  assert.equal(prefersReducedMotion({ matchMedia: () => { throw new Error('x') } }), false)
  assert.equal(showSplash(true), false)
  assert.equal(showSplash(false), true)
  assert.ok(SPLASH_MS <= 1500 && VIEW_MS <= 200)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[^}]*\.view[^}]*animation: none/)
  assert.match(css, new RegExp(`\\.view \\{ animation: view-in ${VIEW_MS}ms`))
})
