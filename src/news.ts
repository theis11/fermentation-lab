import type { Theme } from './science.ts'

/**
 * Actualités scientifiques : titres récents tirés de PubMed (service public de la bibliothèque médicale
 * américaine NCBI, interface E-utilities), sur demande seulement (bouton « Rafraîchir »).
 * Fonctions pures : construction des adresses, lecture des réponses JSON, mise en forme.
 * Ces résultats ne sont PAS des références vérifiées : titres seulement, résumé non lu, niveau de preuve inconnu.
 */

export type NewsTheme = 'all' | Theme

export interface NewsArticle {
  /** Identifiant PubMed (PMID). */
  pmid: string
  title: string
  /** Trois premiers auteurs, puis « et al. » s'il y en a plus. */
  authors: string
  journal: string
  /** Date de publication : AAAA-MM-JJ, AAAA-MM ou AAAA selon ce que PubMed connaît. */
  date: string
  url: string
  doi?: string
}

export interface NewsCache {
  theme: NewsTheme
  /** Instant du dernier rafraîchissement réussi. */
  fetchedAt: number
  articles: NewsArticle[]
}

export const NEWS_THEMES: Record<NewsTheme, string> = { all: 'Tous', kombucha: 'Kombucha', kefir: 'Kéfir', yaourt: 'Yaourt', fermentes: 'Aliments fermentés' }

/** Requêtes PubMed (champ titre et résumé : moins de bruit qu'une recherche libre). */
const TERMS: Record<Exclude<NewsTheme, 'all'>, string> = {
  kombucha: 'kombucha[Title/Abstract]',
  kefir: 'kefir[Title/Abstract]',
  yaourt: '(yogurt[Title/Abstract] OR yoghurt[Title/Abstract])',
  fermentes: '"fermented foods"[Title/Abstract]',
}
export const termFor = (theme: NewsTheme): string => theme === 'all' ? `(${Object.values(TERMS).join(' OR ')})` : TERMS[theme]

const BASE = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/'
/** Nombre d'articles demandés, et fenêtre de dates (jours depuis l'ajout à PubMed). */
export const NEWS_COUNT = 20
export const NEWS_DAYS = 365

const ymd = (t: number) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '/')

/**
 * Aucune donnée personnelle dans la requête : seulement les mots de recherche, les dates et le nom de l'outil.
 * Plafond à aujourd'hui : PubMed date aussi les numéros de revue à venir (« avril 2027 »), qui ne sont pas des nouveautés.
 */
export function searchUrl(theme: NewsTheme, now: number, count = NEWS_COUNT, days = NEWS_DAYS): string {
  const q = new URLSearchParams({ db: 'pubmed', retmode: 'json', retmax: String(count), sort: 'pub_date', datetype: 'pdat', mindate: ymd(now - days * 86_400_000), maxdate: ymd(now), tool: 'fermentation-lab', term: termFor(theme) })
  return `${BASE}esearch.fcgi?${q}`
}

export function summaryUrl(ids: string[]): string {
  const q = new URLSearchParams({ db: 'pubmed', retmode: 'json', tool: 'fermentation-lab', id: ids.join(',') })
  return `${BASE}esummary.fcgi?${q}`
}

export class NewsError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Identifiants trouvés par ESearch. */
export function parseSearch(json: unknown): string[] {
  const r = isObj(json) ? json.esearchresult : undefined
  if (!isObj(r)) throw new NewsError('Réponse de PubMed inattendue.')
  if (typeof r.ERROR === 'string') throw new NewsError('PubMed a refusé la recherche.')
  if (!Array.isArray(r.idlist)) throw new NewsError('Réponse de PubMed inattendue.')
  return r.idlist.filter((x): x is string => typeof x === 'string' && /^\d+$/.test(x))
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': '’', '&apos;': '’' }
/** Titre PubMed : balises de mise en forme retirées (`<i>`), entités décodées, point final enlevé. */
export function cleanTitle(t: string): string {
  return t.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|quot|apos|#39);/g, m => ENTITIES[m]).replace(/\s+/g, ' ').trim().replace(/\.$/, '')
}

export function authorsText(list: unknown): string {
  if (!Array.isArray(list)) return ''
  const names = list.map(a => (isObj(a) && typeof a.name === 'string' ? a.name : '')).filter(Boolean)
  return names.length > 3 ? `${names.slice(0, 3).join(', ')} et al.` : names.join(', ')
}

const EN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Date « en ligne » de PubMed : « 2026 Nov 30 », « 2026 Dec » ou « 2026 » → AAAA-MM-JJ, AAAA-MM ou AAAA ; sinon ''. */
export function epubIso(s: unknown): string {
  const m = typeof s === 'string' ? /^(\d{4})(?: ([A-Za-z]{3})[a-z]*(?: (\d{1,2}))?)?/.exec(s.trim()) : null
  if (!m) return ''
  const mo = m[2] ? EN_MONTHS.indexOf(m[2].toLowerCase()) + 1 : 0
  if (!mo) return m[1]
  const mm = String(mo).padStart(2, '0')
  return m[3] ? `${m[1]}-${mm}-${m[3].padStart(2, '0')}` : `${m[1]}-${mm}`
}

/** « 2026/12/15 00:00 » → « 2026-12-15 » ; jour ou mois inconnu (00) → AAAA-MM ou AAAA. */
export function isoDate(sort: unknown, fallback?: unknown): string {
  const m = typeof sort === 'string' ? /^(\d{4})\/(\d{2})\/(\d{2})/.exec(sort) : null
  if (m) return m[2] === '00' ? m[1] : m[3] === '00' ? `${m[1]}-${m[2]}` : `${m[1]}-${m[2]}-${m[3]}`
  const y = typeof fallback === 'string' ? /^(\d{4})/.exec(fallback) : null
  return y ? y[1] : ''
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
export function fmtNewsDate(d: string): string {
  const [y, m, day] = d.split('-')
  if (!y) return 'date inconnue'
  if (!m) return y
  const mo = MONTHS[Number(m) - 1]
  return day ? `${Number(day)} ${mo} ${y}` : `${mo} ${y}`
}

/** Articles lus dans la réponse d'ESummary ; les articles rétractés sont écartés, les plus récents d'abord. */
export function parseSummary(json: unknown, ids: string[]): NewsArticle[] {
  const r = isObj(json) ? json.result : undefined
  if (!isObj(r)) throw new NewsError('Réponse de PubMed inattendue.')
  const out: (NewsArticle & { sort: string })[] = []
  for (const id of ids) {
    const x = r[id]
    if (!isObj(x) || typeof x.title !== 'string') continue
    const types = Array.isArray(x.pubtype) ? x.pubtype.filter((t): t is string => typeof t === 'string') : []
    if (types.some(t => /^Retract/i.test(t))) continue
    const title = cleanTitle(x.title)
    if (!title) continue
    const doi = Array.isArray(x.articleids) ? x.articleids.find(a => isObj(a) && a.idtype === 'doi') : undefined
    // Date de mise en ligne quand elle existe (celle du numéro de revue peut être dans le futur), sinon celle de PubMed.
    const date = epubIso(x.epubdate) || isoDate(x.sortpubdate, x.pubdate)
    out.push({
      pmid: id, title, authors: authorsText(x.authors),
      journal: typeof x.fulljournalname === 'string' && x.fulljournalname ? x.fulljournalname : typeof x.source === 'string' ? x.source : '',
      date, url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
      ...(isObj(doi) && typeof doi.value === 'string' ? { doi: doi.value } : {}),
      sort: date,
    })
  }
  // Tri stable : à date égale, l'ordre de PubMed est conservé. « 2026-12 » passe avant « 2026-12-15 » : comparaison de chaînes.
  return out.map((a, i) => ({ a, i })).sort((p, q) => q.a.sort.localeCompare(p.a.sort) || p.i - q.i).map(({ a: { sort: _s, ...a } }) => a)
}

/** Une actualisation complète : deux requêtes (recherche, puis détails). `getJson` est injecté (réseau, ou simulation en test). */
export async function refreshNews(theme: NewsTheme, getJson: (url: string) => Promise<unknown>, now: number): Promise<NewsCache> {
  const ids = parseSearch(await getJson(searchUrl(theme, now)))
  if (!ids.length) return { theme, fetchedAt: now, articles: [] }
  return { theme, fetchedAt: now, articles: parseSummary(await getJson(summaryUrl(ids)), ids) }
}
