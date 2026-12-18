import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PH_GUIDE, SCALE, DIVERGENCE, bandOf, scalePct, appThresholds, divergences } from '../src/phguide.ts'
import { SOURCES } from '../src/sources.ts'
import { PROFILES } from '../src/profiles.ts'

const cultures = ['kombucha', 'kefir', 'waterKefir', 'yogurt']

test('chaque culture : zones contiguës qui couvrent toute l’échelle', () => {
  for (const c of cultures) {
    const b = PH_GUIDE[c].bands
    assert.equal(b[0].min, SCALE.min, c)
    assert.equal(b.at(-1).max, SCALE.max, c)
    for (let i = 1; i < b.length; i++) assert.equal(b[i].min, b[i - 1].max, c)
    assert.equal(b.filter(x => x.tone === 'ok').length, 1, c)
  }
})

test('chaque repère cite au moins une source connue, avec lien https', () => {
  for (const c of cultures) for (const p of PH_GUIDE[c].points) {
    assert.ok(p.sources.length > 0, p.text)
    for (const s of p.sources) assert.equal(new URL(SOURCES[s].url).protocol, 'https:', s)
  }
})

test('zones du kombucha : bornes 2,5 et 4,2 incluses dans la fourchette', () => {
  assert.equal(bandOf('kombucha', 2.4).tone, 'neutral')
  assert.equal(bandOf('kombucha', 2.5).tone, 'ok')
  assert.equal(bandOf('kombucha', 3.4).tone, 'ok')
  assert.equal(bandOf('kombucha', 4.2).tone, 'ok')
  assert.equal(bandOf('kombucha', 4.21).tone, 'danger')
  assert.equal(bandOf('kombucha', 1.5), null)
  assert.equal(bandOf('kombucha', NaN), null)
})

test('zones du kéfir et du yaourt', () => {
  assert.equal(bandOf('kefir', 4.6).tone, 'ok')
  assert.equal(bandOf('kefir', 4.7).label, 'Au-dessus de 4,6 : pas encore au pH de fin')
  assert.equal(bandOf('kefir', 4.1).tone, 'neutral')
  assert.equal(bandOf('yogurt', 4.55).tone, 'ok')
  assert.equal(bandOf('yogurt', 5.0).tone, 'ok')
  assert.equal(bandOf('yogurt', 6.5).label, 'Au-dessus de 5,0 : acidification en cours')
})

test('échelle en pourcentage, bornée', () => {
  assert.equal(scalePct(2), 0)
  assert.equal(scalePct(4.5), 50)
  assert.equal(scalePct(7), 100)
  assert.equal(scalePct(9), 100)
  assert.equal(scalePct(1), 0)
})

test('seuils de l’application repris des profils, divergences signalées', () => {
  assert.deepEqual(appThresholds('kombucha').map(t => t.ph), [PROFILES.kombucha.phMaxReady, PROFILES.kombucha.phTooAcid])
  assert.deepEqual(appThresholds('kefir').map(t => t.ph), [4.6])
  assert.equal(divergences('kombucha').length, 1)
  assert.match(divergences('kombucha')[0], /sous 3,0,/)
  assert.equal(divergences('kefir').length, 0)
  assert.match(DIVERGENCE, /ne donnent pas les mêmes seuils/)
})
