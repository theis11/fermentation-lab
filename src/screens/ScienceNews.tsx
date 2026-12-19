import { useEffect, useState } from 'react'
import { Newspaper, RefreshCw, Star } from 'lucide-react'
import { db } from '../db.ts'
import { NEWS_THEMES, NewsError, fmtNewsDate, refreshNews, type NewsArticle, type NewsCache, type NewsTheme } from '../news.ts'
import { getJson } from '../newsFetch.ts'
import { newsFavId, type Favorite } from '../favorites.ts'
import { Empty, ExtLink } from '../ui.tsx'

/** Étoile des favoris : pleine quand l'élément est gardé (la forme, pas seulement la couleur, change). */
export function FavButton({ on, title, onToggle }: { on: boolean; title: string; onToggle: () => void }) {
  return (
    <button className="fav-btn" aria-pressed={on} aria-label={`${on ? 'Retirer des favoris' : 'Ajouter aux favoris'} : ${title}`} onClick={onToggle}>
      <Star size={20} aria-hidden="true" fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}

export function NewsCard({ a, fav, onToggle }: { a: NewsArticle; fav: boolean; onToggle: () => void }) {
  return (
    <article className="card news">
      <div className="news-head">
        <h2 className="news-t">{a.title}</h2>
        <FavButton on={fav} title={a.title} onToggle={onToggle} />
      </div>
      <p className="s">{[a.journal, fmtNewsDate(a.date)].filter(Boolean).join(' · ')}</p>
      {a.authors && <p className="meta">{a.authors}</p>}
      <div className="news-foot"><span className="pill info">Non vérifié</span><ExtLink href={a.url}>Ouvrir sur PubMed</ExtLink></div>
    </article>
  )
}

export function News({ favorites, onToggle }: { favorites: Favorite[]; onToggle: (a: NewsArticle) => void }) {
  const [theme, setTheme] = useState<NewsTheme>('all')
  const [cache, setCache] = useState<NewsCache | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  // La dernière liste enregistrée pour ce thème (lisible hors ligne) ; aucune requête réseau sans appui sur le bouton.
  useEffect(() => {
    let live = true
    setError(''); setDone('')
    db().getNews(theme).then(c => { if (live) setCache(c ?? null) }).catch(() => { if (live) setCache(null) })
    return () => { live = false }
  }, [theme])

  async function refresh() {
    setBusy(true); setError(''); setDone('')
    try {
      const next = await refreshNews(theme, getJson, Date.now())
      setCache(next)
      await db().putNews(next).catch(() => undefined)
      setDone(next.articles.length ? `${next.articles.length} article${next.articles.length > 1 ? 's' : ''} récent${next.articles.length > 1 ? 's' : ''}.` : 'Aucun article récent pour ce thème.')
    } catch (e) {
      setError(e instanceof NewsError ? e.message : 'Actualisation impossible. Réessaie plus tard.')
    } finally { setBusy(false) }
  }

  return (
    <>
      <p className="sub">Titres récents de PubMed (bibliothèque médicale publique), sur demande. Ils ne sont pas relus : seul le titre est lu, le niveau de preuve est inconnu. Garde l’esprit critique et ouvre l’article avant d’en tirer quoi que ce soit.</p>
      <div className="chips" role="group" aria-label="Thème des actualités">
        {(Object.keys(NEWS_THEMES) as NewsTheme[]).map(k => (
          <button key={k} className={theme === k ? 'on' : ''} aria-pressed={theme === k} disabled={busy} onClick={() => setTheme(k)}>{NEWS_THEMES[k]}</button>
        ))}
      </div>
      <button className="refresh-btn" onClick={refresh} disabled={busy} aria-busy={busy}>
        <RefreshCw size={16} aria-hidden="true" className={busy ? 'spin' : undefined} />{busy ? 'Actualisation…' : 'Rafraîchir'}
      </button>
      <p className="meta" style={{ marginTop: 8 }}>
        {cache ? `Dernière actualisation : ${new Date(cache.fetchedAt).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}.` : 'Pas encore actualisé.'}
        {' '}Envoyé à PubMed : seulement les mots de recherche.
      </p>
      {error && <p className="warn" role="alert">{error}</p>}
      {done && <p className="meta" role="status">{done}</p>}
      {cache && cache.articles.length > 0
        ? cache.articles.map(a => <NewsCard key={a.pmid} a={a} fav={favorites.some(f => f.id === newsFavId(a.pmid))} onToggle={() => onToggle(a)} />)
        : <Empty icon={<Newspaper size={40} />}>{cache ? 'Aucun article récent pour ce thème.' : 'Appuie sur « Rafraîchir » pour chercher les titres les plus récents.'}</Empty>}
    </>
  )
}
