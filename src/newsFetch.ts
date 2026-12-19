import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { NewsError } from './news.ts'

const TIMEOUT_MS = 15_000

function failure(status: number): NewsError {
  return new NewsError(status === 429
    ? 'PubMed limite le nombre de requêtes : réessaie dans une minute.'
    : `PubMed ne répond pas (code ${status}). Réessaie plus tard.`)
}

/**
 * Lit une adresse JSON de PubMed. Sur Android, la requête passe par le client HTTP natif de Capacitor
 * (pas de restriction d'origine du navigateur) ; dans le navigateur, par `fetch`.
 * Rien n'est envoyé d'autre que l'adresse (mots de recherche et nom de l'outil).
 */
export async function getJson(url: string): Promise<unknown> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new NewsError('Pas de connexion : les actualités nécessitent Internet. La dernière liste enregistrée reste affichée.')
  try {
    if (Capacitor.isNativePlatform()) {
      const r = await CapacitorHttp.get({ url, headers: { Accept: 'application/json' }, connectTimeout: TIMEOUT_MS, readTimeout: TIMEOUT_MS })
      if (r.status !== 200) throw failure(r.status)
      return typeof r.data === 'string' ? JSON.parse(r.data) : r.data
    }
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: ctl.signal })
      if (!r.ok) throw failure(r.status)
      return await r.json()
    } finally { clearTimeout(timer) }
  } catch (e) {
    if (e instanceof NewsError) throw e
    if (e instanceof SyntaxError) throw new NewsError('Réponse de PubMed illisible.')
    throw new NewsError('Connexion à PubMed impossible (réseau coupé ou trop lent). La dernière liste enregistrée reste affichée.')
  }
}
