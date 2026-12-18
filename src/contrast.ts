// Contraste WCAG 2.x entre deux couleurs #rrggbb, et lecture des jetons du thème.

export function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}

export function contrast(a: string, b: string): number {
  const x = luminance(a), y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** Jetons `--nom: #rrggbb` du premier bloc dont le sélecteur contient `selector`. */
export function themeTokens(css: string, selector: string): Record<string, string> {
  const i = css.indexOf(selector)
  if (i < 0) return {}
  const body = css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i))
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2].toLowerCase()]))
}

export const BACKGROUNDS = ['bg', 'surface', 'surface-2'] as const
/** Couleurs utilisées pour du texte (libellés, pastilles, alertes) : 4,5:1 exigé. */
export const TEXT_TOKENS = ['text', 'muted', 'kombucha', 'kefir', 'water-kefir', 'yogurt', 'danger', 'ok'] as const
/** Fonds de bouton portant du texte `--on-accent`. */
export const ACCENTS = ['kombucha', 'kefir', 'water-kefir', 'yogurt', 'danger'] as const
/** Couleurs purement graphiques (courbes) : 3:1 exigé (WCAG 1.4.11). */
export const SERIES = ['series-1', 'series-2', 'series-3', 'series-4', 'series-5', 'series-6'] as const

export interface ContrastIssue { pair: string; ratio: number; min: number }

export function auditTheme(t: Record<string, string>): ContrastIssue[] {
  const out: ContrastIssue[] = []
  const check = (fg: string, bg: string, min: number) => {
    const r = contrast(t[fg], t[bg])
    if (!(r >= min)) out.push({ pair: `${fg} / ${bg}`, ratio: Math.round(r * 100) / 100, min })
  }
  for (const bg of BACKGROUNDS) {
    for (const fg of TEXT_TOKENS) check(fg, bg, 4.5)
    for (const s of SERIES) check(s, bg, 3)
  }
  for (const a of ACCENTS) check('on-accent', a, 4.5)
  return out
}
