import test from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import { authorsText, cleanTitle, epubIso, fmtNewsDate, isoDate, parseSearch, parseSummary, refreshNews, searchUrl, summaryUrl, termFor, NewsError } from '../src/news.ts'
import { checkFavorite, isFavorite, makeNewsFavorite, makeRefFavorite, newsFavId, refFavId, sortFavorites, toggleFavorite } from '../src/favorites.ts'
import { buildBackup, parseBackup, planImport, ImportError } from '../src/backup.ts'
import { createDb } from '../src/db.ts'
import { DEFAULT_SETTINGS } from '../src/settings.ts'
import { migrateLotV1toV2 } from '../src/migrations.ts'
import { PROFILES } from '../src/profiles.ts'

// Réponses au format documenté d'ESearch et d'ESummary (JSON, version 2.0).
const search = { header: { type: 'esearch' }, esearchresult: { count: '3', idlist: ['300', '200', '100'] } }
const summary = {
  header: { type: 'esummary' },
  result: {
    uids: ['300', '200', '100'],
    300: { uid: '300', pubdate: '2026 Dec 15', epubdate: '2026 Dec 15', sortpubdate: '2026/12/15 00:00', source: 'J Dairy Sci', fulljournalname: 'Journal of Dairy Science', authors: [{ name: 'Martin A' }, { name: 'Durand B' }, { name: 'Petit C' }, { name: 'Roux D' }], title: 'Kefir and <i>Lactobacillus</i> &amp; gut health.', pubtype: ['Journal Article'], articleids: [{ idtype: 'pubmed', value: '300' }, { idtype: 'doi', value: '10.1000/xyz' }] },
    200: { uid: '200', pubdate: '2027 Apr', epubdate: '2026 Nov 30', sortpubdate: '2027/04/00 00:00', source: 'Food Res Int', authors: [{ name: 'Lee K' }], title: 'Kombucha fermentation kinetics', pubtype: ['Journal Article'], articleids: [] },
    100: { uid: '100', pubdate: '2026', sortpubdate: '2026/12/20 00:00', source: 'Nutrients', authors: [], title: 'Retracted yogurt paper', pubtype: ['Journal Article', 'Retracted Publication'], articleids: [] },
  },
}

test('adresses : outil nommé, aucune donnée personnelle, requête par thème', () => {
  const NOW = Date.UTC(2026, 11, 19, 12)
  const u = new URL(searchUrl('kombucha', NOW))
  assert.equal(u.origin + u.pathname, 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi')
  assert.equal(u.searchParams.get('db'), 'pubmed')
  assert.equal(u.searchParams.get('retmode'), 'json')
  assert.equal(u.searchParams.get('retmax'), '20')
  assert.equal(u.searchParams.get('term'), 'kombucha[Title/Abstract]')
  assert.equal(u.searchParams.get('tool'), 'fermentation-lab')
  assert.deepEqual([u.searchParams.get('datetype'), u.searchParams.get('mindate'), u.searchParams.get('maxdate'), u.searchParams.get('sort')], ['pdat', '2025/12/19', '2026/12/19', 'pub_date'])
  assert.deepEqual([...u.searchParams.keys()].sort(), ['datetype', 'db', 'maxdate', 'mindate', 'retmax', 'retmode', 'sort', 'term', 'tool'])
  assert.match(termFor('yaourt'), /yogurt.*OR.*yoghurt/)
  assert.match(termFor('all'), /kombucha.*kefir.*yogurt.*fermented foods/)
  const s = new URL(summaryUrl(['1', '2']))
  assert.equal(s.pathname.endsWith('esummary.fcgi'), true)
  assert.equal(s.searchParams.get('id'), '1,2')
  assert.ok(!/@|mail/i.test(searchUrl('all', NOW) + summaryUrl(['1'])))
})

test('lecture d’ESearch : identifiants, erreurs', () => {
  assert.deepEqual(parseSearch(search), ['300', '200', '100'])
  assert.deepEqual(parseSearch({ esearchresult: { idlist: [] } }), [])
  assert.throws(() => parseSearch({}), NewsError)
  assert.throws(() => parseSearch({ esearchresult: { ERROR: 'x' } }), /refusé/)
  assert.throws(() => parseSearch({ esearchresult: { idlist: 'x' } }), NewsError)
})

test('lecture d’ESummary : titres nettoyés, auteurs, dates, rétractés écartés, récents d’abord', () => {
  const a = parseSummary(summary, ['300', '200', '100'])
  assert.deepEqual(a.map(x => x.pmid), ['300', '200'])
  assert.deepEqual(a[0], { pmid: '300', title: 'Kefir and Lactobacillus & gut health', authors: 'Martin A, Durand B, Petit C et al.', journal: 'Journal of Dairy Science', date: '2026-12-15', url: 'https://pubmed.ncbi.nlm.nih.gov/300/', doi: '10.1000/xyz' })
  assert.deepEqual(a[1], { pmid: '200', title: 'Kombucha fermentation kinetics', authors: 'Lee K', journal: 'Food Res Int', date: '2026-11-30', url: 'https://pubmed.ncbi.nlm.nih.gov/200/' })
  assert.throws(() => parseSummary({}, []), NewsError)
  // Un identifiant sans fiche, ou sans titre, est ignoré.
  assert.deepEqual(parseSummary({ result: { 1: { title: '' } } }, ['1', '2']), [])
})

test('utilitaires : dates, auteurs, titres', () => {
  assert.deepEqual(['2026 Nov 30', '2026 Dec', '2026', '2026 Sep 3', 'nope', undefined].map(epubIso), ['2026-11-30', '2026-12', '2026', '2026-09-03', '', ''])
  assert.equal(isoDate('2026/12/15 00:00'), '2026-12-15')
  assert.equal(isoDate('2026/12/00 00:00'), '2026-12')
  assert.equal(isoDate('2026/00/00 00:00'), '2026')
  assert.equal(isoDate(undefined, '2025 Jan 3'), '2025')
  assert.equal(isoDate(undefined), '')
  assert.deepEqual(['2026-12-15', '2026-03', '2026', ''].map(fmtNewsDate), ['15 déc. 2026', 'mars 2026', '2026', 'date inconnue'])
  assert.equal(authorsText([{ name: 'A' }, { name: 'B' }, { name: 'C' }]), 'A, B, C')
  assert.equal(authorsText(null), '')
  assert.equal(cleanTitle('  Effects of <b>x</b> &lt;5%   in &quot;y&quot;. '), 'Effects of x <5% in "y"')
})

test('actualisation : deux requêtes, rien à la seconde s’il n’y a aucun résultat ; erreurs transmises', async () => {
  const urls = []
  const get = async u => { urls.push(u); return u.includes('esearch') ? search : summary }
  const c = await refreshNews('kefir', get, 1234)
  assert.deepEqual([c.theme, c.fetchedAt, c.articles.length], ['kefir', 1234, 2])
  assert.equal(urls.length, 2)
  urls.length = 0
  const none = await refreshNews('all', async u => { urls.push(u); return { esearchresult: { idlist: [] } } }, 5)
  assert.deepEqual([none.articles, urls.length], [[], 1])
  await assert.rejects(refreshNews('all', async () => { throw new NewsError('hors ligne') }, 1), /hors ligne/)
})

const a1 = { pmid: '300', title: 'Kefir', authors: 'A', journal: 'J', date: '2026-12-15', url: 'https://pubmed.ncbi.nlm.nih.gov/300/' }

test('favoris : ajout, retrait, tri, identifiants', () => {
  const r = makeRefFavorite('kombucha-1', 10), n = makeNewsFavorite(a1, 20)
  assert.deepEqual([r.id, n.id], [refFavId('kombucha-1'), newsFavId('300')])
  let l = toggleFavorite([], r); l = toggleFavorite(l, n)
  assert.deepEqual(sortFavorites(l).map(f => f.id), ['news:300', 'ref:kombucha-1'])
  assert.ok(isFavorite(l, 'ref:kombucha-1'))
  l = toggleFavorite(l, r)
  assert.deepEqual(l.map(f => f.id), ['news:300'])
  assert.deepEqual(n.article, a1)
})

test('favoris : validation à l’import', () => {
  const ok = makeNewsFavorite(a1, 1)
  assert.equal(checkFavorite(ok, 0), null)
  assert.equal(checkFavorite(makeRefFavorite('x', 1), 0), null)
  assert.match(checkFavorite({ ...ok, kind: 'autre' }, 2), /Favori 3 : type inconnu/)
  assert.match(checkFavorite({ ...ok, addedAt: 'hier' }, 0), /date invalide/)
  assert.match(checkFavorite({ ...ok, id: 'news:999' }, 0), /incohérent/)
  assert.match(checkFavorite({ ...ok, article: { ...a1, url: 'https://exemple.test/' } }, 0), /adresse non reconnue/)
  assert.match(checkFavorite({ id: 'x', kind: 'ref', addedAt: 1 }, 0), /incohérent/)
  assert.match(checkFavorite(null, 0), /format invalide/)
})

test('sauvegarde : les favoris font l’aller-retour, ajout seul, anciennes sauvegardes lisibles', () => {
  const data = { lots: [], events: [], cultures: [], cultureEvents: [], settings: DEFAULT_SETTINGS, favorites: [makeRefFavorite('x', 1), makeNewsFavorite(a1, 2)] }
  const back = buildBackup(data, 0)
  assert.equal(back.version, 1)
  const parsed = parseBackup(JSON.stringify(back))
  assert.deepEqual(parsed.favorites, data.favorites)
  const plan = planImport(parsed, { lotIds: [], eventIds: [], favoriteIds: ['ref:x'] })
  assert.deepEqual(plan.favorites.map(f => f.id), ['news:300'])
  // Une sauvegarde d'avant les favoris se lit toujours.
  const { favorites: _f, ...old } = back
  assert.deepEqual(parseBackup(JSON.stringify(old)).favorites, [])
  assert.throws(() => parseBackup(JSON.stringify({ ...back, favorites: [data.favorites[0], data.favorites[0]] })), /en double/)
  assert.throws(() => parseBackup(JSON.stringify({ ...back, favorites: 'x' })), ImportError)
})

test('migration v6 → v7 : favoris et actualités ajoutés, lots intacts ; actualités gardées par thème', async () => {
  const factory = new IDBFactory()
  const v6 = createDb(factory, 'fl', 6)
  const lot = migrateLotV1toV2({ id: 'a', culture: 'kombucha', name: 'a', startedAt: 0, stage: 'f1', stageStartedAt: 0, tempC: 24, profile: PROFILES.kombucha })
  await v6.putLot(lot)
  await v6.close()
  const v7 = createDb(factory, 'fl', 7)
  assert.deepEqual(await v7.listLots(), [lot])
  assert.deepEqual(await v7.listFavorites(), [])
  const f = makeNewsFavorite(a1, 5)
  await v7.putFavorite(f)
  await v7.putFavorite({ ...f, addedAt: 9 })
  assert.deepEqual((await v7.listFavorites()).map(x => x.addedAt), [9])
  await v7.deleteFavorite(f.id)
  assert.deepEqual(await v7.listFavorites(), [])
  assert.equal(await v7.getNews('kefir'), undefined)
  await v7.putNews({ theme: 'kefir', fetchedAt: 1, articles: [a1] })
  await v7.putNews({ theme: 'kefir', fetchedAt: 2, articles: [] })
  await v7.putNews({ theme: 'all', fetchedAt: 3, articles: [a1] })
  assert.equal((await v7.getNews('kefir')).fetchedAt, 2)
  assert.equal((await v7.getNews('all')).articles.length, 1)
  await v7.importData([], [], [], [], [], [], { favorites: [f] })
  assert.equal((await v7.listFavorites()).length, 1)
  await assert.rejects(v7.importData([], [], [], [], [], [], { favorites: [f] }))
})
