import test from 'node:test'
import assert from 'node:assert/strict'
import { estimateEnd, factor, formatEstimate, kineticHours, temperatureSteps } from '../src/estimate.ts'
import { moveToStage, newLot } from '../src/lots.ts'

const H = 3_600_000
const D = 24 * H
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`)
const kombu = (tempC = 24, extra = {}) => ({ ...newLot({ id: 'k', culture: 'kombucha', name: 'K', startedAt: 0, tempC, params: {} }), ...extra })
const t = (at, tempC) => ({ id: 'm' + at, lotId: 'k', at, type: 'mesure', tempC })

test('facteur Q10 : 1 à la référence, Q10 à +10 °C, 1/Q10 à −10 °C', () => {
  near(factor(24, 24, 2.5), 1)
  near(factor(34, 24, 2.5), 2.5)
  near(factor(14, 24, 2.5), 0.4)
  near(factor(29, 24, 2), Math.SQRT2)
})

test('température constante à la référence : fenêtre = durées du profil', () => {
  const e = estimateEnd(kombu(24), [], 0)
  assert.equal(e.state, 'avant')
  near(e.from, 7 * D)
  near(e.to, 10 * D)
  near(e.rate, 1)
})

test('température constante plus chaude : plus rapide d’un facteur Q10', () => {
  const e = estimateEnd(kombu(34), [], 0, 2.5)
  near(e.from, (7 * D) / 2.5)
  near(e.to, (10 * D) / 2.5)
  // Q10 modifiable : avec 2, la même chaleur accélère moins.
  near(estimateEnd(kombu(34), [], 0, 2).from, (7 * D) / 2)
})

test('température constante plus froide : plus lent', () => {
  near(estimateEnd(kombu(14), [], 0, 2.5).from, 7 * D / 0.4)
})

test('températures variables : intégration par morceaux', () => {
  // 2 jours à 34 °C (= 5 jours de référence), puis 24 °C mesurés.
  const evs = [t(0, 34), t(2 * D, 24)]
  const now = 3 * D
  near(kineticHours(temperatureSteps(kombu(24), evs), 0, now, 24, 2.5), (2 * 2.5 + 1) * 24)
  const e = estimateEnd(kombu(24), evs, now)
  assert.equal(e.state, 'avant')
  // 6 j de référence accumulés : il reste 1 j (prêt) et 4 j (fin) à 24 °C.
  near(e.from, now + 1 * D)
  near(e.to, now + 4 * D)
})

test('températures variables : la mesure la plus récente fixe la vitesse à venir', () => {
  const now = 2 * D
  const e = estimateEnd(kombu(24), [t(D, 14)], now)
  // 1 j de référence puis 1 j à 0,4 → 1,4 j ; il reste 5,6 j de référence à la vitesse 0,4.
  near(e.kineticH, 1.4 * 24)
  near(e.from, now + (5.6 / 0.4) * D, 1)
  near(e.currentTempC, 14)
})

test('mesures dans le désordre : même résultat', () => {
  const a = estimateEnd(kombu(24), [t(0, 30), t(D, 20), t(2 * D, 26)], 3 * D)
  const b = estimateEnd(kombu(24), [t(2 * D, 26), t(0, 30), t(D, 20)], 3 * D)
  assert.deepEqual(a, b)
})

test('une mesure ajoutée met à jour l’estimation', () => {
  const before = estimateEnd(kombu(24), [], 3 * D)
  const after = estimateEnd(kombu(24), [t(3 * D, 30)], 3 * D)
  assert.ok(after.from < before.from)
})

test('états : dans la fenêtre, dépassée ; pas d’estimation hors première étape', () => {
  assert.equal(estimateEnd(kombu(24), [], 8 * D).state, 'fenetre')
  assert.equal(estimateEnd(kombu(24), [], 11 * D).state, 'depassee')
  assert.equal(estimateEnd(moveToStage(kombu(), 'f2', D), [], 2 * D), null)
  assert.equal(estimateEnd(kombu(24, { continuous: true }), [], D), null)
})

test('lot de la phase 1 sans température de référence : référence de la culture', () => {
  const old = kombu(24)
  delete old.profile.refTempC
  near(estimateEnd(old, [], 0).from, 7 * D)
})

test('texte de la fourchette', () => {
  assert.equal(formatEstimate(estimateEnd(kombu(24), [], 0), 0), 'dans 7 j à 10 j')
  assert.equal(formatEstimate(estimateEnd(kombu(24), [], 8 * D), 8 * D), 'maintenant, jusqu’à 2 j')
  assert.equal(formatEstimate(estimateEnd(kombu(24), [], 11 * D), 11 * D), 'durée cible dépassée')
})
