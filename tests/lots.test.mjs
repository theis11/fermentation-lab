import test from 'node:test'
import assert from 'node:assert/strict'
import { changeStartDate, checkMeasure, filterLots, moveToStage, newLot, parseNumber } from '../src/lots.ts'
import { computeStatus, lastMeasure, lastValue } from '../src/status.ts'
import { PROFILES } from '../src/profiles.ts'
import { normalizeSettings, resolveTheme } from '../src/settings.ts'
import { fromLocalInput, toLocalInput } from '../src/format.ts'

const H = 3_600_000
const D = 24 * H
const make = (id, culture, startedAt = 0, params = {}) => newLot({ id, culture, name: id, startedAt, tempC: 24, params })
const input = (o = {}) => ({ ph: '', tempC: '', scobyG: '', pellicle: '', note: '', at: 1 * D, ...o })

test('nouveau lot : profil copié (pas partagé)', () => {
  const l = make('a', 'kombucha')
  assert.deepEqual(l.profile, PROFILES.kombucha)
  assert.notEqual(l.profile, PROFILES.kombucha)
  assert.equal(l.archived, false)
  assert.equal(l.stageStartedAt, l.startedAt)
})

test('chaque culture : statut qui évolue avec l’heure simulée', () => {
  const at = (l, t) => computeStatus(l, [], t).label
  const k = make('k', 'kombucha')
  assert.deepEqual([at(k, 1 * D), at(k, 7 * D), at(k, 10 * D)], ['Première fermentation', 'Prêt à goûter', 'Contrôle en retard'])
  const kf = make('f', 'kefir')
  assert.deepEqual([at(kf, 10 * H), at(kf, 18 * H), at(kf, 31 * H)], ['En fermentation', 'À filtrer', 'Contrôle en retard'])
  const y = make('y', 'yogurt')
  assert.deepEqual([at(y, 2 * H), at(y, 4 * H), at(y, 9 * H)], ['Incubation', 'Prêt à refroidir', 'Contrôle en retard'])
  assert.equal(at(moveToStage(k, 'f2', 8 * D), 9 * D), 'Seconde fermentation')
  assert.equal(at(moveToStage(kf, 'fridge', D), 2 * D), 'Au frais')
  assert.equal(at(moveToStage(y, 'done', D), 2 * D), 'Terminé')
})

test('lot sans mesure : statut par la durée, aucun signal pH', () => {
  const st = computeStatus(make('k', 'kombucha'), [], 9 * D)
  assert.equal(st.key, 'ready')
  assert.deepEqual(st.flags, [])
  assert.equal(lastMeasure([]), undefined)
  assert.equal(lastValue([], 'ph'), undefined)
})

test('mesures saisies dans le désordre : la plus récente par date l’emporte', () => {
  const l = make('k', 'kombucha')
  const evs = [
    { id: '3', lotId: 'k', at: 9 * D, type: 'mesure', ph: 3.2 },
    { id: '1', lotId: 'k', at: 2 * D, type: 'mesure', ph: 4.8, tempC: 23 },
    { id: '2', lotId: 'k', at: 8 * D, type: 'mesure', tempC: 25 },
  ]
  assert.equal(lastValue(evs, 'ph'), 3.2)
  assert.equal(lastValue(evs, 'tempC'), 25)
  assert.deepEqual(computeStatus(l, evs, 9 * D).flags, [])
  // Mesure tardive saisie avant une ancienne : l'ordre de saisie ne compte pas.
  assert.deepEqual(computeStatus(l, [...evs].reverse(), 9 * D).flags, [])
})

test('pH haut : signalé seulement si la mesure date d’après la durée minimale', () => {
  const l = make('k', 'kombucha')
  assert.deepEqual(computeStatus(l, [{ id: 'a', lotId: 'k', at: 3 * D, type: 'mesure', ph: 4.5 }], 9 * D).flags, [])
  assert.deepEqual(computeStatus(l, [{ id: 'a', lotId: 'k', at: 8 * D, type: 'mesure', ph: 4.5 }], 9 * D).flags, ['ph-high'])
  // En seconde fermentation (étape récente), une mesure tardive reste signalée.
  const f2 = moveToStage(l, 'f2', 8 * D)
  assert.deepEqual(computeStatus(f2, [{ id: 'a', lotId: 'k', at: 8 * D + H, type: 'mesure', ph: 4.5 }], 8 * D + 2 * H).flags, ['ph-high'])
})

test('date de démarrage modifiée : statut recalculé, futur refusé', () => {
  const l = make('k', 'kombucha', 5 * D)
  assert.equal(computeStatus(l, [], 6 * D).key, 'running')
  const moved = changeStartDate(l, -2 * D, 6 * D)
  assert.equal(moved.stageStartedAt, -2 * D)
  assert.equal(computeStatus(moved, [], 6 * D).key, 'ready')
  assert.throws(() => changeStartDate(l, 7 * D, 6 * D), /futur/)
  assert.throws(() => changeStartDate(l, NaN, 6 * D), /invalide/)
  // Après la première étape, l'étape en cours garde sa propre date.
  const f2 = moveToStage(l, 'f2', 13 * D)
  assert.equal(changeStartDate(f2, 4 * D, 14 * D).stageStartedAt, 13 * D)
})

test('fin de lot : terminé ou raté → archivé', () => {
  const done = moveToStage(make('a', 'kefir'), 'done', 5)
  assert.equal(done.archived, true)
  assert.equal(done.endedAt, 5)
  const failed = moveToStage(make('b', 'kefir'), 'done', 6, true)
  assert.equal(failed.failed, true)
  assert.equal(computeStatus(failed, [], 7).label, 'Raté')
})

test('écran Lots : actifs et archivés, filtre par culture', () => {
  const lots = [
    make('k1', 'kombucha', 1), make('k2', 'kombucha', 3), make('f1', 'kefir', 2),
    moveToStage(make('k0', 'kombucha', 0), 'done', 10), moveToStage(make('y0', 'yogurt', 0), 'done', 20),
  ]
  const all = filterLots(lots, 'all')
  assert.deepEqual(all.active.map(l => l.id), ['k2', 'f1', 'k1'])
  assert.deepEqual(all.archived.map(l => l.id), ['y0', 'k0'])
  const k = filterLots(lots, 'kombucha')
  assert.deepEqual([k.active.map(l => l.id), k.archived.map(l => l.id)], [['k2', 'k1'], ['k0']])
  assert.deepEqual(filterLots(lots, 'yogurt').active, [])
})

test('saisie : virgule ou point, vide, illisible', () => {
  assert.equal(parseNumber('3,4'), 3.4)
  assert.equal(parseNumber(' 3.4 '), 3.4)
  assert.equal(parseNumber(''), undefined)
  assert.ok(Number.isNaN(parseNumber('3,4,5')))
  assert.ok(Number.isNaN(parseNumber('abc')))
})

test('mesure : pH au-dessus du seuil → avertissement à confirmer', () => {
  const l = make('k', 'kombucha')
  const late = checkMeasure(l, input({ ph: '4,5', at: 8 * D }), 8 * D)
  assert.deepEqual(late.errors, [])
  assert.equal(late.warnings.length, 1)
  assert.match(late.warnings[0], /pas assez acide/)
  assert.equal(late.event.ph, 4.5)
  const early = checkMeasure(l, input({ ph: '4,5', at: 1 * D }), 1 * D)
  assert.match(early.warnings[0], /début de fermentation/)
  assert.deepEqual(checkMeasure(l, input({ ph: '3,4' }), D).warnings, [])
  assert.match(checkMeasure(l, input({ ph: '2,8' }), D).warnings[0], /très acide/)
  // Seuil copié dans le lot : un lot au seuil modifié suit son propre profil.
  const custom = { ...l, profile: { ...l.profile, phMaxReady: 4.6 } }
  assert.deepEqual(checkMeasure(custom, input({ ph: '4,5', at: 8 * D }), 8 * D).warnings, [])
  // Kéfir : seuil 4,6.
  assert.equal(checkMeasure(make('f', 'kefir'), input({ ph: '4,7', at: D }), D).warnings.length, 1)
})

test('mesure : hors plage, futur, vide, avant démarrage → refus', () => {
  const l = make('k', 'kombucha')
  assert.match(checkMeasure(l, input({ ph: '34' }), D).errors[0], /hors plage/)
  assert.match(checkMeasure(l, input({ tempC: 'abc' }), D).errors[0], /pas un nombre/)
  assert.match(checkMeasure(l, input({ ph: '3', at: 3 * D }), D).errors[0], /futur/)
  assert.match(checkMeasure(l, input({ ph: '3', at: -D }), D).errors[0], /antérieure/)
  assert.match(checkMeasure(l, input(), D).errors[0], /Rien à enregistrer/)
})

test('mesure kombucha : SCOBY et pellicule ; ignorés pour le kéfir', () => {
  const k = checkMeasure(make('k', 'kombucha'), input({ scobyG: '180', pellicle: 'nouvelle, 3 mm' }), D)
  assert.deepEqual(k.event, { lotId: 'k', at: D, type: 'mesure', scobyG: 180, pellicle: 'nouvelle, 3 mm' })
  const f = checkMeasure(make('f', 'kefir'), input({ scobyG: '180', pellicle: 'x', note: 'goût doux' }), D)
  assert.deepEqual(f.event, { lotId: 'f', at: D, type: 'note', text: 'goût doux' })
})

test('réglages : valeurs par défaut et thème appliqué', () => {
  assert.deepEqual(normalizeSettings(undefined), { theme: 'system', reminderAdvanceH: 2, q10: 2.5, sound: { enabled: true, volume: 0.6, ambience: false } })
  assert.deepEqual(normalizeSettings({ theme: 'dark', reminderAdvanceH: 99, q10: 9, sound: { enabled: true, volume: 0.6, ambience: false } }), { theme: 'dark', reminderAdvanceH: 48, q10: 4, sound: { enabled: true, volume: 0.6, ambience: false } })
  assert.equal(resolveTheme('system', true), 'light')
  assert.equal(resolveTheme('system', false), 'dark')
  assert.equal(resolveTheme('light', false), 'light')
})

test('saisie de date locale : aller-retour, date invalide', () => {
  const t = new Date(2026, 11, 18, 9, 5).getTime()
  assert.equal(toLocalInput(t), '2026-12-18T09:05')
  assert.equal(fromLocalInput('2026-12-18T09:05'), t)
  assert.ok(Number.isNaN(fromLocalInput('2026-02-31T10:00')))
  assert.ok(Number.isNaN(fromLocalInput('')))
})

test('lot raté : raison obligatoire, note facultative, archivé', async () => {
  const { markFailed, failedArchive } = await import('../src/lots.ts')
  const l = make('k', 'kombucha')
  assert.throws(() => markFailed(l, 5, '  '), /raison/)
  const f = markFailed(l, 5, 'Moisissure', '  taches vertes  ')
  assert.deepEqual([f.archived, f.failed, f.stage, f.endedAt, f.failReason, f.failNote], [true, true, 'done', 5, 'Moisissure', 'taches vertes'])
  assert.equal('failNote' in markFailed(l, 5, 'Autre', ''), false)
  assert.equal(f.f1EndedAt, undefined, 'un lot raté ne compte pas comme une première étape terminée')
})

test('archive des ratés : récents d’abord, décompte par raison, filtre', async () => {
  const { markFailed, failedArchive } = await import('../src/lots.ts')
  const lots = [
    markFailed(make('a', 'kombucha'), 1, 'Moisissure'),
    markFailed(make('b', 'kefir'), 3, 'Odeur anormale'),
    markFailed(make('c', 'kombucha'), 2, 'Moisissure', 'encore'),
    moveToStage(make('d', 'kombucha'), 'done', 4),
    { ...moveToStage(make('e', 'yogurt'), 'done', 0, true) },
  ]
  const all = failedArchive(lots)
  assert.deepEqual(all.lots.map(l => l.id), ['b', 'c', 'a', 'e'])
  assert.deepEqual(all.byReason, [{ reason: 'Moisissure', count: 2 }, { reason: 'Non précisée', count: 1 }, { reason: 'Odeur anormale', count: 1 }])
  assert.deepEqual(failedArchive(lots, 'kombucha').lots.map(l => l.id), ['c', 'a'])
})

test('réglages de son : défauts, volume borné, valeurs abîmées ignorées', () => {
  assert.deepEqual(normalizeSettings({}).sound, { enabled: true, volume: 0.6, ambience: false })
  assert.deepEqual(normalizeSettings({ sound: { enabled: false, volume: 7, ambience: true } }).sound, { enabled: false, volume: 1, ambience: true })
  assert.deepEqual(normalizeSettings({ sound: { enabled: 'oui', volume: 'fort', ambience: 1 } }).sound, { enabled: true, volume: 0.6, ambience: false })
  assert.equal(normalizeSettings({ sound: { volume: -3 } }).sound.volume, 0)
})
