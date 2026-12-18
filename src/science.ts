import raw from './data/science.json' with { type: 'json' }

/** Bibliothèque scientifique : données figées dans l'application (hors ligne), logique pure. */

export type Theme = 'fermentes' | 'kombucha' | 'kefir' | 'yaourt'
export type Level = 'consensus' | 'essais' | 'revue' | 'observationnel' | 'animal'
export type IdType = 'PMID' | 'PMC' | 'DOI' | 'NBK'

export interface Reference {
  id: string
  theme: Theme
  /** Libellé de la référence tel qu'il figure dans le cadrage. */
  label: string
  title: string
  authors: string
  year: number | null
  journal: string
  identifier: { type: IdType; value: string } | null
  url: string
  level: Level
  /** Niveau de preuve tel qu'écrit dans le cadrage (« Méta-analyse d'essais (6 essais, 314 sujets) »). */
  levelLabel: string
  summary: string
  limits: string
  /** Date de vérification du lien, AAAA-MM-JJ. */
  verifiedAt: string
}

export interface Library { format: string; version: number; source: string; readNote: string; references: Reference[] }

export const THEMES: Record<Theme, string> = {
  fermentes: 'Aliments fermentés',
  kombucha: 'Kombucha',
  kefir: 'Kéfir',
  yaourt: 'Yaourt',
}

/** Niveaux de preuve en clair (cadrage : consensus, essais, observationnel, animal ; plus « revue » pour les revues de littérature). */
export const LEVELS: Record<Level, { label: string; scope: string }> = {
  consensus: { label: 'Consensus d’experts', scope: 'Avis d’experts : une synthèse des connaissances, pas de nouvelles données.' },
  essais: { label: 'Essais chez l’humain', scope: 'Regroupe des essais chez l’humain : la conclusion dépend du nombre, de la taille et de la durée des essais inclus.' },
  revue: { label: 'Revue de littérature', scope: 'Synthèse de travaux existants : sa solidité dépend des études qu’elle rassemble.' },
  observationnel: { label: 'Observationnel', scope: 'Études d’observation : elles montrent des associations, pas un lien de cause à effet.' },
  animal: { label: 'Animal', scope: 'Études chez l’animal : les résultats ne se transposent pas tels quels à l’humain.' },
}

export const DISCLAIMER = 'Information générale, pas un avis médical.'

const OPTIONAL: (keyof Reference)[] = ['title', 'authors', 'year', 'journal', 'identifier', 'limits']
export const FIELD_LABEL: Partial<Record<keyof Reference, string>> = {
  title: 'titre', authors: 'auteurs', year: 'année', journal: 'revue', identifier: 'identifiant', limits: 'limites propres à l’étude',
}

/** Champs laissés vides parce que le cadrage ne les donne pas (rien n'est inventé). */
export function missingFields(r: Reference): (keyof Reference)[] {
  return OPTIONAL.filter(k => r[k] == null || r[k] === '')
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** Contrôle la bibliothèque : erreurs bloquantes (lien, date de vérification, thème…). */
export function validateLibrary(lib: Library): string[] {
  const errors: string[] = []
  const seen = new Set<string>()
  for (const r of lib.references) {
    const at = r.id || '(sans id)'
    if (!r.id) errors.push('Référence sans identifiant interne.')
    else if (seen.has(r.id)) errors.push(`${at} : identifiant en double.`)
    seen.add(r.id)
    if (!(r.theme in THEMES)) errors.push(`${at} : thème inconnu.`)
    if (!(r.level in LEVELS)) errors.push(`${at} : niveau de preuve inconnu.`)
    if (!r.label.trim()) errors.push(`${at} : libellé vide.`)
    if (!r.summary.trim()) errors.push(`${at} : résumé vide.`)
    let ok = false
    try { ok = new URL(r.url).protocol === 'https:' } catch { ok = false }
    if (!ok) errors.push(`${at} : lien absent ou non https.`)
    if (!DATE.test(r.verifiedAt) || Number.isNaN(Date.parse(r.verifiedAt))) errors.push(`${at} : date de vérification invalide.`)
  }
  return errors
}

export type ThemeFilter = Theme | 'all'
export type LevelFilter = Level | 'all'

/** Filtre par thème et par niveau ; ordre : thème (ordre de THEMES), puis année décroissante, sans année en dernier. */
export function filterReferences(refs: Reference[], theme: ThemeFilter = 'all', level: LevelFilter = 'all'): Reference[] {
  const order = Object.keys(THEMES)
  return refs
    .filter(r => (theme === 'all' || r.theme === theme) && (level === 'all' || r.level === level))
    .map((r, i) => ({ r, i }))
    .sort((a, b) => order.indexOf(a.r.theme) - order.indexOf(b.r.theme) || (b.r.year ?? -1) - (a.r.year ?? -1) || a.i - b.i)
    .map(x => x.r)
}

/** Nombre de références par thème, pour les pastilles du filtre. */
export function countByTheme(refs: Reference[]): Record<ThemeFilter, number> {
  const out = { all: refs.length, fermentes: 0, kombucha: 0, kefir: 0, yaourt: 0 }
  for (const r of refs) out[r.theme]++
  return out
}

/** Ligne de citation : auteurs, revue, année, avec les seuls champs connus. */
export function citation(r: Reference): string {
  return [r.authors, r.journal, r.year != null ? String(r.year) : ''].filter(Boolean).join(' · ') || r.label
}

export function identifierText(r: Reference): string {
  if (!r.identifier) return ''
  const { type, value } = r.identifier
  return type === 'PMC' ? value : `${type} ${value}`
}

/** « 18 décembre 2026 » à partir de « 2026-12-18 », sans dépendre du fuseau. */
export function fmtVerified(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const months = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
  return `${d === 1 ? '1er' : d} ${months[m - 1]} ${y}`
}

/** Relecture conseillée tous les six mois (cadrage) : vrai si la vérification date de plus de 6 mois. */
export function needsReview(iso: string, now: number): boolean {
  const [y, m, d] = iso.split('-').map(Number)
  return now >= new Date(y, m - 1 + 6, d).getTime()
}

export const LIBRARY = raw as Library
export const REFERENCES: Reference[] = LIBRARY.references
