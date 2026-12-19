import { useEffect, useState } from 'react'
import { BookOpen, Star } from 'lucide-react'
import { db } from '../db.ts'
import { isFavorite, makeNewsFavorite, makeRefFavorite, refFavId, sortFavorites, toggleFavorite, type Favorite } from '../favorites.ts'
import type { NewsArticle } from '../news.ts'
import { FavButton, News, NewsCard } from './ScienceNews.tsx'
import {
  REFERENCES, LIBRARY, THEMES, LEVELS, filterReferences, countByTheme, citation, identifierText, fmtVerified,
  needsReview, type Reference, type ThemeFilter, type LevelFilter, type Theme, type Level,
} from '../science.ts'
import { Back, Disclaimer, Empty, ExtLink } from '../ui.tsx'
import { PhGuide } from './PhGuide.tsx'
import { Calculators } from './Calculators.tsx'
import { SheetList, SheetView } from './Sheets.tsx'

const THEME_COLOR: Record<Theme, string> = {
  fermentes: 'var(--muted)', kombucha: 'var(--kombucha)', kefir: 'var(--kefir)', yaourt: 'var(--yogurt)',
}

const SECTIONS = { refs: 'Références', news: 'Actualités', favs: 'Favoris', ph: 'Guide pH', calc: 'Calculs', sheets: 'Fiches' } as const
type Section = keyof typeof SECTIONS

export function Science({ now }: { now: number }) {
  const [section, setSection] = useState<Section>('refs')
  const [open, setOpen] = useState<string | null>(null)
  const [sheet, setSheet] = useState<string | null>(null)
  const [favs, setFavs] = useState<Favorite[]>([])
  const [favError, setFavError] = useState('')
  useEffect(() => { db().listFavorites().then(setFavs).catch(() => undefined) }, [])
  /** Étoile : mise à jour immédiate, puis écriture ; en cas d'échec on revient à l'état d'avant. */
  async function toggle(fav: Favorite) {
    const before = favs
    const next = toggleFavorite(favs, fav)
    setFavs(next); setFavError('')
    try { if (isFavorite(next, fav.id)) await db().putFavorite(fav); else await db().deleteFavorite(fav.id) } catch { setFavs(before); setFavError('Favori non enregistré : réessaie.') }
  }
  const toggleRef = (id: string) => toggle(makeRefFavorite(id, Date.now()))
  const toggleNews = (a: NewsArticle) => toggle(makeNewsFavorite(a, Date.now()))
  const ref = open ? REFERENCES.find(r => r.id === open) : undefined
  if (ref) return <RefSheet r={ref} now={now} fav={isFavorite(favs, refFavId(ref.id))} onFav={() => toggleRef(ref.id)} back={() => { setOpen(null); window.scrollTo(0, 0) }} />
  if (sheet) return <SheetView id={sheet} back={() => { setSheet(null); window.scrollTo(0, 0) }} />
  return (
    <>
      <div className="head"><h1>Science</h1></div>
      <div className="seg sci-seg" role="tablist" aria-label="Rubriques">
        {(Object.keys(SECTIONS) as Section[]).map(k => (
          <button key={k} role="tab" aria-selected={section === k} className={section === k ? 'on' : ''} onClick={() => setSection(k)}>{SECTIONS[k]}</button>
        ))}
      </div>
      <Disclaimer />
      {favError && <p className="warn" role="alert">{favError}</p>}
      {section === 'refs' && <References favs={favs} onFav={toggleRef} onOpen={id => { setOpen(id); window.scrollTo(0, 0) }} />}
      {section === 'news' && <News favorites={favs} onToggle={toggleNews} />}
      {section === 'favs' && <Favorites favs={favs} onFavRef={toggleRef} onFavNews={toggleNews} onOpen={id => { setOpen(id); window.scrollTo(0, 0) }} />}
      {section === 'ph' && <PhGuide />}
      {section === 'calc' && <Calculators />}
      {section === 'sheets' && <SheetList onOpen={id => { setSheet(id); window.scrollTo(0, 0) }} />}
    </>
  )
}

function References({ onOpen, favs, onFav }: { onOpen: (id: string) => void; favs: Favorite[]; onFav: (id: string) => void }) {
  const [theme, setTheme] = useState<ThemeFilter>('all')
  const [level, setLevel] = useState<LevelFilter>('all')
  const counts = countByTheme(REFERENCES)
  const list = filterReferences(REFERENCES, theme, level)
  const levels = (Object.keys(LEVELS) as Level[]).filter(l => REFERENCES.some(r => r.level === l))
  return (
    <>
      <p className="sub">{REFERENCES.length} références publiées dans des revues à comité de lecture. {LIBRARY.readNote}</p>
      <div className="chips" role="group" aria-label="Filtrer par thème">
        {(['all', ...Object.keys(THEMES)] as ThemeFilter[]).map(k => (
          <button key={k} className={theme === k ? 'on' : ''} aria-pressed={theme === k} onClick={() => setTheme(k)}
            style={k !== 'all' ? { ['--c' as string]: THEME_COLOR[k] } : undefined}>
            {k === 'all' ? 'Tous' : THEMES[k]} <span className="n">{counts[k]}</span>
          </button>
        ))}
      </div>
      <div className="chips" role="group" aria-label="Filtrer par niveau de preuve">
        {(['all', ...levels] as LevelFilter[]).map(k => (
          <button key={k} className={level === k ? 'on' : ''} aria-pressed={level === k} onClick={() => setLevel(k)}>
            {k === 'all' ? 'Tous niveaux' : LEVELS[k].label}
          </button>
        ))}
      </div>
      {list.length === 0 ? <Empty icon={<BookOpen size={40} />}>Aucune référence pour ce filtre.</Empty> : list.map(r => <RefCard key={r.id} r={r} fav={isFavorite(favs, refFavId(r.id))} onFav={() => onFav(r.id)} onOpen={() => onOpen(r.id)} />)}
    </>
  )
}

/** Carte d'une référence ; l'étoile est à côté du bouton d'ouverture (un bouton ne contient pas un bouton). */
function RefCard({ r, fav, onFav, onOpen }: { r: Reference; fav: boolean; onFav: () => void; onOpen: () => void }) {
  return (
    <div className="ref-wrap">
      <button className="card lot ref" onClick={onOpen}>
        <div className="row">
          <span className="dot" style={{ background: THEME_COLOR[r.theme] }} />
          <div className="grow">
            <div className="t">{r.title || r.label}</div>
            <div className="s">{THEMES[r.theme]}{r.year != null ? ` · ${r.year}` : ''}</div>
          </div>
        </div>
        <p className="ref-sum">{r.summary}</p>
        <span className="pill info">{LEVELS[r.level].label}</span>
      </button>
      <span className="ref-star"><FavButton on={fav} title={r.title || r.label} onToggle={onFav} /></span>
    </div>
  )
}

function Favorites({ favs, onFavRef, onFavNews, onOpen }: { favs: Favorite[]; onFavRef: (id: string) => void; onFavNews: (a: NewsArticle) => void; onOpen: (id: string) => void }) {
  // Une référence retirée de la bibliothèque depuis ne s'affiche plus (le favori reste en base, sans effet).
  type Item = { f: Favorite; r?: Reference; a?: NewsArticle }
  const items = sortFavorites(favs).flatMap((f): Item[] => {
    if (f.kind === 'ref') { const r = REFERENCES.find(x => refFavId(x.id) === f.id); return r ? [{ f, r }] : [] }
    return f.article ? [{ f, a: f.article }] : []
  })
  if (items.length === 0) return <Empty icon={<Star size={40} />}>Aucun favori pour l’instant.<br />Touche l’étoile d’une référence ou d’un article d’actualité pour le retrouver ici.</Empty>
  return (
    <>
      <p className="sub">{items.length} favori{items.length > 1 ? 's' : ''}, les derniers ajoutés en premier. Les articles d’actualité gardés restent lisibles hors ligne, mais leur lien demande une connexion.</p>
      {items.map(({ f, r, a }) => r
        ? <RefCard key={f.id} r={r} fav onFav={() => onFavRef(r.id)} onOpen={() => onOpen(r.id)} />
        : a ? <NewsCard key={f.id} a={a} fav onToggle={() => onFavNews(a)} /> : null)}
    </>
  )
}

function RefSheet({ r, now, back, fav, onFav }: { r: Reference; now: number; back: () => void; fav: boolean; onFav: () => void }) {
  const id = identifierText(r)
  return (
    <>
      <Back onClick={back} />
      <div className="head"><h1 style={{ fontSize: '1.4rem' }}>{r.title || r.label}</h1><FavButton on={fav} title={r.title || r.label} onToggle={onFav} /></div>
      <Disclaimer />
      <div className="card" style={{ borderLeftColor: THEME_COLOR[r.theme] }}>
        <dl className="params ref-meta">
          <dt>Thème</dt><dd>{THEMES[r.theme]}</dd>
          <dt>Auteurs</dt><dd>{r.authors || <Missing />}</dd>
          <dt>Année</dt><dd>{r.year ?? <Missing />}</dd>
          <dt>Revue</dt><dd>{r.journal || <Missing />}</dd>
          <dt>Identifiant</dt><dd>{id || <Missing />}</dd>
          <dt>Niveau</dt><dd>{r.levelLabel}</dd>
        </dl>
      </div>
      <div className="card">
        <h2>Ce qu’elle apporte</h2>
        <p>{r.summary}</p>
        <p className="meta">{LIBRARY.readNote} Résumé reformulé, sans citation de l’article.</p>
      </div>
      <div className="card">
        <h2>Limites</h2>
        {r.limits ? <p>{r.limits}</p> : <p className="meta">Pas de limite propre à l’étude notée dans le cadrage.</p>}
        <p><strong>{LEVELS[r.level].label} :</strong> {LEVELS[r.level].scope}</p>
      </div>
      <div className="card">
        <h2>Source</h2>
        <p><ExtLink href={r.url}>Ouvrir la source dans le navigateur</ExtLink></p>
        <p className="meta">{citation(r)}</p>
        <p className="meta">Lien vérifié le {fmtVerified(r.verifiedAt)}.{needsReview(r.verifiedAt, now) ? ' Vérification de plus de six mois : à refaire.' : ''}</p>
        <p className="meta">Nécessite une connexion ; tout le reste de la fiche est disponible hors ligne.</p>
      </div>
    </>
  )
}

function Missing() {
  return <span className="missing">non renseigné</span>
}
