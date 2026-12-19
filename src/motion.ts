/** Animations : durées courtes et respect du réglage système « réduire les animations ». */

/** Durée de l'écran d'accueil animé (ms). */
export const SPLASH_MS = 1300
/** Durée de la transition entre deux écrans (ms) : voir `.view` dans theme.css. */
export const VIEW_MS = 160

/** Vrai si le système demande de réduire les animations. `win` est injectable pour les tests. */
export function prefersReducedMotion(win: { matchMedia?: (q: string) => { matches: boolean } } | undefined = typeof window === 'undefined' ? undefined : window): boolean {
  try {
    return !!win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/** Faut-il afficher l'écran d'accueil animé ? Non si les animations sont réduites. */
export function showSplash(reduced: boolean): boolean {
  return !reduced
}
