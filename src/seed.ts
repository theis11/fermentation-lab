// Jeu de données de test (performance) : N lots réalistes, déterministes, importables comme une sauvegarde.
import { buildBackup, type Backup } from './backup.ts'
import { moveToStage, newLot } from './lots.ts'
import { DEFAULT_SETTINGS } from './settings.ts'
import { PROFILES } from './profiles.ts'
import type { Culture, Lot, LotEvent } from './types.ts'

const H = 3_600_000
const CULTURES: Culture[] = ['kombucha', 'kefir', 'waterKefir', 'yogurt']
const NAMES: Record<Culture, string[]> = {
  kombucha: ['Kombucha thé noir', 'Kombucha gingembre', 'Kombucha hibiscus', 'Kombucha thé vert'],
  kefir: ['Kéfir entier', 'Kéfir demi-écrémé', 'Kéfir au lait de chèvre'],
  waterKefir: ['Kéfir d’eau citron', 'Kéfir d’eau figue', 'Kéfir d’eau gingembre'],
  yogurt: ['Yaourt nature', 'Yaourt grec', 'Yaourt vanille'],
}

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const id = (prefix: string, n: number) => `${prefix}-${String(n).padStart(5, '0')}`

export function seedData(count: number, now: number, active = 20, seed = 42): Backup {
  const r = rng(seed)
  const lots: Lot[] = []
  const events: LotEvent[] = []
  let ev = 0
  for (let i = 0; i < count; i++) {
    const culture = CULTURES[i % 3]
    const p = PROFILES[culture]
    const isActive = i >= count - active
    // Lots archivés étalés sur les deux dernières années, actifs démarrés pendant leur durée minimale.
    const startedAt = isActive
      ? Math.round(now - r() * p.minHours * H)
      : Math.round(now - (30 + r() * 700) * 24 * H)
    const tempC = Math.round((p.refTempC ?? 24) + (r() * 4 - 2))
    let lot = newLot({ id: id('seed-lot', i), culture, name: `${NAMES[culture][i % NAMES[culture].length]} n° ${i + 1}`, startedAt, tempC, params: { volumeL: Math.round(r() * 30) / 10 + 0.5 } })
    events.push({ id: id('seed-ev', ev++), lotId: lot.id, at: startedAt, type: 'demarrage', text: 'Démarrage du lot' })
    const span = isActive ? now - startedAt : (p.minHours + r() * (p.maxHours - p.minHours)) * H
    const n = 3 + Math.floor(r() * 6)
    const ph0 = culture === 'kombucha' ? 4.5 : 6.4
    const ph1 = culture === 'kombucha' ? 2.9 + r() * 0.5 : 4.1 + r() * 0.4
    for (let k = 1; k <= n; k++) {
      const f = k / n
      events.push({
        id: id('seed-ev', ev++), lotId: lot.id, at: Math.round(startedAt + f * span), type: 'mesure',
        ph: Math.round((ph0 + (ph1 - ph0) * Math.sqrt(f)) * 10) / 10,
        tempC: Math.round((tempC + (r() * 2 - 1)) * 10) / 10,
        ...(k === n && r() < 0.3 ? { text: 'Goûté : bonne acidité, à refaire.' } : {}),
      })
    }
    if (!isActive) {
      const end = Math.round(startedAt + span + H)
      lot = r() < 0.08 ? { ...moveToStage(lot, 'done', end, true), failReason: 'Moisissure' } : moveToStage(lot, 'done', end)
      events.push({ id: id('seed-ev', ev++), lotId: lot.id, at: end, type: 'etape', text: 'Lot terminé' })
    }
    lots.push(lot)
  }
  return buildBackup({ lots, events, cultures: [], cultureEvents: [], recipes: [], recipeVersions: [], ingredients: [], stockMoves: [], shopping: [], settings: DEFAULT_SETTINGS }, now)
}
