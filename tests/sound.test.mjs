import test from 'node:test'
import assert from 'node:assert/strict'
import { MAX_GAIN, bubbleTones, masterGain, soundDuration, soundForTarget, soundTones } from '../src/sound.ts'
import { createPlayer, scheduleTones } from '../src/audio.ts'

/** Générateur pseudo-aléatoire déterministe. */
function lcg(seed = 1) { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296 }

/** Faux contexte audio qui enregistre ce qui est programmé. */
function fakeCtx(state = 'running') {
  const log = { osc: [], gains: [], resumed: 0 }
  const param = () => ({ value: 0, calls: [], setValueAtTime(v, t) { this.calls.push(['set', v, t]) }, exponentialRampToValueAtTime(v, t) { this.calls.push(['exp', v, t]) } })
  const ctx = {
    currentTime: 10, state, destination: {},
    resume() { log.resumed++; ctx.state = 'running' },
    createOscillator() { const o = { type: '', frequency: param(), connect() {}, start(t) { o.startAt = t }, stop(t) { o.stopAt = t } }; log.osc.push(o); return o },
    createGain() { const g = { gain: param(), connect() {} }; log.gains.push(g); return g },
  }
  return { ctx, log }
}
const names = ['tap', 'tab', 'toggle', 'confirm', 'danger', 'success', 'error', 'bubble', 'splash']

test('chaque son a des notes valides, courtes et sans saturation', () => {
  for (const n of names) {
    const tones = soundTones(n, lcg(7))
    assert.ok(tones.length >= 1, n)
    for (const t of tones) {
      assert.ok(t.t >= 0 && t.d > 0.01 && t.d < 0.5, `${n} durée`)
      assert.ok(t.f >= 100 && t.f <= 2500 && t.f2 >= 100 && t.f2 <= 2500, `${n} fréquence`)
      assert.ok(t.g > 0 && t.g <= 1, `${n} niveau`)
    }
    assert.ok(soundDuration(tones) < 1.2, `${n} : son court`)
  }
})

test('bulles : triées, dans la fenêtre, hauteur qui monte, déterministes', () => {
  const a = bubbleTones(lcg(3), 12, 2)
  assert.equal(a.length, 12)
  assert.deepEqual(a.map(t => t.t), [...a.map(t => t.t)].sort((x, y) => x - y))
  assert.ok(a.every(t => t.t >= 0 && t.t < 2 && t.f2 > t.f && t.type === 'sine'))
  assert.deepEqual(a, bubbleTones(lcg(3), 12, 2))
  assert.ok(bubbleTones(lcg(3), 5, 1, 0.45).every(t => t.g <= 0.45))
})

test('volume général : de 0 à 1, courbe douce et bornée', () => {
  assert.equal(masterGain(0), 0)
  assert.equal(masterGain(1), 1)
  assert.ok(Math.abs(masterGain(0.5) - 0.35355) < 1e-4)
  assert.equal(masterGain(9), 1)
  assert.equal(masterGain(-1), 0)
})

test('son choisi d’après l’élément touché', () => {
  const t = (o) => soundForTarget({ tag: 'button', classes: [], ...o })
  assert.equal(t({}), 'tap')
  assert.equal(t({ classes: ['tab', 'on'] }), 'tab')
  assert.equal(t({ classes: ['back'] }), 'tab')
  assert.equal(t({ role: 'radio' }), 'toggle')
  assert.equal(t({ tag: 'input', inputType: 'checkbox' }), 'toggle')
  assert.equal(t({ classes: ['danger'] }), 'danger')
  assert.equal(t({ classes: ['fab'] }), 'confirm')
  assert.equal(t({ disabled: true }), null)
})

test('lecteur : programme les notes, respecte « sons désactivés » et volume 0', () => {
  const { ctx, log } = fakeCtx()
  const p = createPlayer(() => ctx, lcg(1))
  p.setSettings({ enabled: true, volume: 1, ambience: false })
  p.play('confirm')
  assert.equal(log.osc.length, 3)
  assert.equal(log.osc[0].startAt, 10)
  assert.ok(Math.abs(log.osc[1].startAt - 10.07) < 1e-9)
  p.setSettings({ enabled: false, volume: 1, ambience: false }); p.play('tap')
  p.setSettings({ enabled: true, volume: 0, ambience: false }); p.play('tap')
  assert.equal(log.osc.length, 3, 'rien de plus')
})

test('lecteur : aucun contexte créé avant le premier son ; contexte suspendu repris', () => {
  let made = 0
  const { ctx, log } = fakeCtx('suspended')
  const p = createPlayer(() => { made++; return ctx }, lcg(1))
  p.setSettings({ enabled: true, volume: 0.5, ambience: false })
  assert.equal(made, 0)
  p.play('tap')
  assert.equal(made, 1)
  assert.equal(log.resumed, 1)
  assert.equal(createPlayer(() => { throw new Error('pas d’audio') }).play('tap'), undefined)
})

test('niveau maximal : jamais au-dessus de MAX_GAIN, même au volume maximal', () => {
  for (const n of names) {
    const { ctx, log } = fakeCtx()
    scheduleTones(ctx, soundTones(n, lcg(5)), masterGain(1))
    for (const g of log.gains) {
      const peak = g.gain.calls.filter(c => c[0] === 'exp').map(c => c[1])
      assert.ok(Math.max(...peak) <= MAX_GAIN + 1e-9, `${n} : crête ${Math.max(...peak)}`)
      assert.ok(Math.min(...peak) > 0, 'jamais 0 (rampe exponentielle)')
    }
  }
  const { ctx, log } = fakeCtx()
  scheduleTones(ctx, [{ t: 0, f: 440, f2: 440, d: 0.1, g: 1, type: 'sine' }], 1)
  assert.equal(log.osc[0].frequency.calls.length, 1, 'pas de glissando si f2 = f')
})

test('bulles de fond : démarrent seulement si réglées, s’arrêtent à l’arrêt, sans contexte suspendu', () => {
  const { ctx, log } = fakeCtx()
  const pending = []
  const timers = { set: (fn) => (pending.push(fn), pending.length), clear: () => { pending.length = 0 } }
  const p = createPlayer(() => ctx, lcg(2), timers)
  p.setSettings({ enabled: true, volume: 1, ambience: false })
  p.startAmbience()
  assert.equal(pending.length, 0, 'réglage coupé')
  p.setSettings({ enabled: true, volume: 1, ambience: true })
  assert.equal(pending.length, 1)
  assert.ok(log.osc.length >= 2, 'première salve jouée')
  const n = log.osc.length
  pending.shift()()
  assert.ok(log.osc.length > n && pending.length === 1, 'salve suivante programmée')
  p.stopAmbience()
  assert.equal(pending.length, 0)
})
