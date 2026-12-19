import type { NewsArticle } from './news.ts'

/**
 * Favoris de l'onglet Science : une référence de la bibliothèque (identifiée par son id) ou un article
 * d'actualité (copié tel quel : il n'existe plus quand la liste d'actualités est rafraîchie).
 */
export interface Favorite {
  /** `ref:<id de la référence>` ou `news:<PMID>`. */
  id: string
  kind: 'ref' | 'news'
  addedAt: number
  /** Article d'actualité : copie des champs affichés. */
  article?: NewsArticle
}

export const refFavId = (refId: string) => `ref:${refId}`
export const newsFavId = (pmid: string) => `news:${pmid}`

export const isFavorite = (list: Favorite[], id: string) => list.some(f => f.id === id)

/** Les plus récemment ajoutés d'abord. */
export const sortFavorites = (list: Favorite[]) => [...list].sort((a, b) => b.addedAt - a.addedAt || a.id.localeCompare(b.id))

export function makeRefFavorite(refId: string, now: number): Favorite {
  return { id: refFavId(refId), kind: 'ref', addedAt: now }
}
export function makeNewsFavorite(article: NewsArticle, now: number): Favorite {
  return { id: newsFavId(article.pmid), kind: 'news', addedAt: now, article }
}

/** Ajoute le favori s'il manque, le retire sinon. */
export function toggleFavorite(list: Favorite[], fav: Favorite): Favorite[] {
  return isFavorite(list, fav.id) ? list.filter(f => f.id !== fav.id) : [...list, fav]
}

/** Validation d'un favori lu dans une sauvegarde (message en français, ou null). */
export function checkFavorite(f: unknown, i: number): string | null {
  const o = f as Record<string, unknown> | null
  const bad = (m: string) => `Favori ${i + 1} : ${m}`
  if (typeof f !== 'object' || f === null || Array.isArray(f)) return bad('format invalide.')
  if (typeof o!.id !== 'string' || !o!.id) return bad('identifiant manquant.')
  if (o!.kind !== 'ref' && o!.kind !== 'news') return bad('type inconnu.')
  if (typeof o!.addedAt !== 'number' || !Number.isFinite(o!.addedAt)) return bad('date invalide.')
  if (o!.kind === 'ref' && !String(o!.id).startsWith('ref:')) return bad('identifiant incohérent.')
  if (o!.kind === 'news') {
    const a = o!.article as Record<string, unknown> | undefined
    if (!a || typeof a !== 'object' || typeof a.pmid !== 'string' || typeof a.title !== 'string' || typeof a.url !== 'string') return bad('article incomplet.')
    if (o!.id !== newsFavId(a.pmid)) return bad('identifiant incohérent.')
    if (!/^https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/\d+\/$/.test(a.url)) return bad('adresse non reconnue.')
  }
  return null
}
