import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildExchange, exchangeFileName, localDate, parseExchange, EXCHANGE_FORMAT, EXCHANGE_VERSION } from '../src/exchange.ts'
import { newLot, moveToStage, markFailed } from '../src/lots.ts'

const H = 3_600_000, D = 24 * H
const T0 = Date.UTC(2026, 11, 1, 8) // 1er décembre 2026, 9 h à Paris
const TZ = 'Europe/Paris'

const kombucha = () => newLot({ id: 'k1', culture: 'kombucha', name: 'Classique', startedAt: T0, tempC: 24, params: { volumeL: 3, teaG: 30, sugarG: 210 } })
const fut = () => ({ ...newLot({ id: 'f1', culture: 'kombucha', name: 'Fût', startedAt: T0, tempC: 24, params: { volumeL: 5, sugarG: 350 } }), continuous: true })
const kefir = () => newLot({ id: 'm1', culture: 'kefir', name: 'Kéfir', startedAt: T0 + H, tempC: 22, params: { grainsG: 20, milkMl: 500 } })
const yaourt = () => newLot({ id: 'y1', culture: 'yogurt', name: 'Yaourt', startedAt: T0 + 2 * H, tempC: 42, params: { volumeL: 1 } })
const eau = () => newLot({ id: 'w1', culture: 'waterKefir', name: 'Eau', startedAt: T0 + 3 * H, tempC: 22, params: { volumeL: 1.5, sugarG: 80 } })

test('jour local dans le fuseau de l’export (convention dayKey de Training Lab)', () => {
  // 23 h 30 UTC le 31 décembre = 0 h 30 le 1er janvier à Paris.
  const t = Date.UTC(2026, 11, 31, 23, 30)
  assert.equal(localDate(t, TZ), '2027-01-01')
  assert.equal(localDate(t, 'UTC'), '2026-12-31')
  assert.equal(localDate(t, 'America/New_York'), '2026-12-31')
})

test('en-tête versionné, lots et cultures renommées pour l’échange', () => {
  const x = buildExchange([eau(), kombucha(), kefir(), yaourt()], [], T0 + D, TZ, '1.0.0')
  assert.equal(x.format, EXCHANGE_FORMAT)
  assert.equal(x.version, EXCHANGE_VERSION)
  assert.equal(x.exportedAt, new Date(T0 + D).toISOString())
  assert.equal(x.timeZone, TZ)
  assert.deepEqual(x.app, { name: 'Fermentation Lab', version: '1.0.0' })
  assert.deepEqual(x.batches.map(b => [b.id, b.culture, b.drink, b.state]), [
    ['k1', 'kombucha', true, 'running'], ['m1', 'milkKefir', true, 'running'], ['y1', 'yogurt', false, 'running'], ['w1', 'waterKefir', true, 'running'],
  ])
  const k = x.batches[0]
  assert.deepEqual(k, { id: 'k1', name: 'Classique', culture: 'kombucha', drink: true, state: 'running', continuous: false, startedAt: new Date(T0).toISOString(), startDate: '2026-12-01', startVolumeMl: 3000, sugarAddedG: 210 })
  assert.equal(x.batches[1].milkMl, 500)
  assert.equal(x.batches[1].startVolumeMl, undefined)
  // Lots en cours : aucun volume disponible.
  assert.deepEqual(x.volumes, [])
})

test('aucune donnée de consommation ni de nutriment dans le fichier', () => {
  const x = buildExchange([kombucha(), fut()], [], T0 + D, TZ, '1.0.0')
  const text = JSON.stringify(x)
  for (const k of ['calories', 'kcal', 'carbs', 'water', 'consumed', 'drunk', 'residual', '"ph"']) assert.ok(!text.includes(k), k)
})

test('fin de lot : volume de départ, daté du jour local de fin ; lots ratés et yaourt sans volume', () => {
  const done = moveToStage(kombucha(), 'done', T0 + 12 * D)
  const failed = markFailed(eau(), T0 + D, 'contamination', '')
  const y = moveToStage(yaourt(), 'done', T0 + D)
  const x = buildExchange([done, failed, y], [], T0 + 20 * D, TZ, '1.0.0')
  assert.deepEqual(x.batches.map(b => [b.id, b.state, b.endDate]), [['k1', 'done', '2026-12-13'], ['y1', 'done', '2026-12-02'], ['w1', 'failed', '2026-12-02']])
  assert.deepEqual(x.volumes, [{ id: 'k1:fin', batchId: 'k1', type: 'batchEnd', at: new Date(T0 + 12 * D).toISOString(), date: '2026-12-13', volumeMl: 3000 }])
})

test('kombucha continu : chaque prélèvement est un volume daté ; sucre des réapprovisionnements ajouté ; reste du fût à l’arrêt', () => {
  const ev = [
    { id: 'd1', lotId: 'f1', at: T0 + 8 * D, type: 'recolte', volumeL: 1.5 },
    { id: 'r1', lotId: 'f1', at: T0 + 8 * D + H, type: 'nourrissage', volumeL: 1.5, sugarG: 105, teaG: 7 },
    { id: 'd2', lotId: 'f1', at: T0 + 12 * D, type: 'recolte', volumeL: 2 },
    { id: 'n', lotId: 'f1', at: T0 + 9 * D, type: 'mesure', ph: 4 },
  ]
  let x = buildExchange([fut()], ev, T0 + 13 * D, TZ, '1.0.0')
  assert.equal(x.batches[0].continuous, true)
  assert.equal(x.batches[0].sugarAddedG, 455)
  assert.deepEqual(x.volumes.map(v => [v.id, v.type, v.date, v.volumeMl]), [['d1', 'draw', '2026-12-09', 1500], ['d2', 'draw', '2026-12-13', 2000]])
  // Arrêt : ce qui reste dans le fût (5 + 1,5 − 1,5 − 2 = 3 L).
  const stopped = moveToStage(fut(), 'done', T0 + 14 * D)
  x = buildExchange([stopped], ev, T0 + 15 * D, TZ, '1.0.0')
  assert.deepEqual(x.volumes.map(v => [v.id, v.type, v.volumeMl]), [['d1', 'draw', 1500], ['d2', 'draw', 2000], ['f1:fin', 'batchEnd', 3000]])
})

test('identifiants stables d’un export à l’autre ; nom de fichier', () => {
  const ev = [{ id: 'd1', lotId: 'f1', at: T0 + 8 * D, type: 'recolte', volumeL: 1 }]
  const a = buildExchange([fut()], ev, T0 + 9 * D, TZ, '1.0.0')
  const b = buildExchange([fut()], ev, T0 + 30 * D, TZ, '1.0.0')
  assert.deepEqual(a.volumes, b.volumes)
  assert.deepEqual(a.batches, b.batches)
  assert.equal(exchangeFileName(T0), 'fermentation-lab-training-lab-2026-12-01.json')
})

test('lecture : aller-retour, champs inconnus ignorés, erreurs claires', () => {
  const done = moveToStage(kombucha(), 'done', T0 + 12 * D)
  const x = buildExchange([done, kefir()], [], T0 + 20 * D, TZ, '1.0.0')
  assert.deepEqual(parseExchange(JSON.stringify(x)), x)
  // Ajout compatible (champ inconnu) : accepté.
  assert.deepEqual(parseExchange(JSON.stringify({ ...x, future: 1 })), x)
  const bad = (patch, re) => assert.throws(() => parseExchange(JSON.stringify({ ...x, ...patch })), re)
  assert.throws(() => parseExchange('{'), /pas du JSON/)
  bad({ format: 'fermentation-lab' }, /pas un export Fermentation Lab pour Training Lab/)
  bad({ version: 2 }, /Version 2 non prise en charge/)
  bad({ timeZone: '' }, /En-tête incomplet/)
  bad({ volumes: [{ ...x.volumes[0], batchId: 'zz' }] }, /lot inconnu/)
  bad({ volumes: [{ ...x.volumes[0], volumeMl: -1 }] }, /volume invalide/)
  bad({ volumes: [{ ...x.volumes[0], date: '13/12/2026' }] }, /date invalide/)
  bad({ batches: [{ ...x.batches[0], culture: 'kefir' }, x.batches[1]] }, /culture inconnue/)
  bad({ batches: [x.batches[0], x.batches[0]] }, /en double/)
  bad({ batches: [{ ...x.batches[0], endDate: undefined }, x.batches[1]] }, /date de fin invalide/)
})

test('exemple de la documentation : conforme au lecteur et au schéma (champs requis)', () => {
  const ex = readFileSync(new URL('../docs/echange-training-lab.exemple.json', import.meta.url), 'utf8')
  const x = parseExchange(ex)
  assert.ok(x.volumes.length >= 2)
  const schema = JSON.parse(readFileSync(new URL('../docs/echange-training-lab.schema.json', import.meta.url), 'utf8'))
  assert.equal(schema.properties.format.const, EXCHANGE_FORMAT)
  assert.equal(schema.properties.version.const, EXCHANGE_VERSION)
  const raw = JSON.parse(ex)
  for (const k of schema.required) assert.ok(k in raw, k)
  for (const b of raw.batches) for (const k of schema.$defs.batch.required) assert.ok(k in b, k)
  for (const v of raw.volumes) for (const k of schema.$defs.volume.required) assert.ok(k in v, k)
  // Le schéma interdit les champs de consommation.
  assert.ok(!('calories' in schema.$defs.batch.properties))
})
