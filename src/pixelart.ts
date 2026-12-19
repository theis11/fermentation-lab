/**
 * Pixel art dessiné dans le code : une grille de caractères devient une suite de rectangles SVG.
 * Fonctions pures (testées dans tests/pixelart.test.mjs). Aucune image à charger, rendu net à toute taille.
 *
 * Légende des grilles :
 *   `#` couleur de la culture (variable --c, repli : texte)
 *   `+` couleur du texte
 *   `o` contour discret (couleur « muted »)
 *   `.` transparent
 */
import type { Culture } from './types.ts'

export type PixelRect = { x: number; y: number; w: number; h: number; k: string }

const ICON_KEYS = '#+o'

/** Regroupe chaque ligne en segments horizontaux de même couleur (moins de rectangles qu'un par pixel). */
export function gridRects(rows: readonly string[], keys: string = ICON_KEYS): PixelRect[] {
  const out: PixelRect[] = []
  rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const ch = row[x]
      if (!keys.includes(ch)) { x++; continue }
      let w = 1
      while (x + w < row.length && row[x + w] === ch) w++
      out.push({ x, y, w, h: 1, k: ch })
      x += w
    }
  })
  return out
}

/** Vérifie qu'une grille est carrée (toutes les lignes de la même longueur que leur nombre). */
export function gridSize(rows: readonly string[]): number | null {
  const n = rows.length
  return n > 0 && rows.every(r => r.length === n) ? n : null
}

export const LEAF = [
  '..........oo',
  '.......ooo##',
  '.....oo####o',
  '...oo#####o.',
  '..o######+o.',
  '.o#####++o..',
  '.o####+#o...',
  'o#####+#o...',
  'o####+##o...',
  '.o##+###o...',
  '.+o+oooo....',
  '+...........',
] as const

export const BOTTLE = [
  '....oooo....',
  '....o++o....',
  '....oooo....',
  '...o####o...',
  '..o#+####o..',
  '..o#+####o..',
  '..o#+####o..',
  '..o#+####o..',
  '..o######o..',
  '..o######o..',
  '..o######o..',
  '...oooooo...',
] as const

export const DROP = [
  '.....oo.....',
  '.....oo.....',
  '....o##o....',
  '....o##o....',
  '...o####o...',
  '..o##+###o..',
  '..o#+####o..',
  '.o##+#####o.',
  '.o#+######o.',
  '.o########o.',
  '..o######o..',
  '...oooooo...',
] as const

export const BOWL = [
  '............',
  '...+..+..+..',
  '....+..+..+.',
  '...+..+..+..',
  '............',
  'oooooooooooo',
  'o####++####o',
  'o###+######o',
  '.o########o.',
  '..o######o..',
  '...oooooo...',
  '..oo....oo..',
] as const

export const CULTURE_PIXEL: Record<Culture, readonly string[]> = { kombucha: LEAF, kefir: BOTTLE, waterKefir: DROP, yogurt: BOWL }

/** Caractères colorés de la grille du logo. */
export const LOGO_KEYS = 'lLskKmM'

/** Logo : bocal de kombucha et son SCOBY (16 × 16). `s` = verre, `k` = thé, `m` = SCOBY, `l` = couvercle. */
export const JAR_LOGO = [
  '................',
  '....llllllll....',
  '....lLLLLLLl....',
  '....llllllll....',
  '...ssssssssss...',
  '..s..........s..',
  '..s.mmmmmmmm.s..',
  '..s.mMMMMMMm.s..',
  '..skkkkkkkkkks..',
  '..skkKkkkkkkks..',
  '..skkKkkkkkkks..',
  '..skkkkkkkKkks..',
  '..skkkkkkkkkks..',
  '..skkkkkkkkkks..',
  '...ssssssssss...',
  '................',
] as const
