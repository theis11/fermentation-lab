/** Formats d'affichage et de saisie (fuseau local du téléphone). */

export const fmtDate = (t: number) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
/** Date complète, avec l'année (fiches exportées, lues hors de l'application). */
export const fmtDateLong = (t: number) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const fmtNum = (n: number) => String(n).replace('.', ',')

const pad = (n: number) => String(n).padStart(2, '0')

/** Valeur pour <input type="datetime-local"> (heure locale, à la minute). */
export function toLocalInput(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Lecture d'un <input type="datetime-local"> en heure locale. NaN si invalide. */
export function fromLocalInput(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(s)
  if (!m) return NaN
  const [, y, mo, d, h, mi] = m.map(Number)
  const t = new Date(y, mo - 1, d, h, mi).getTime()
  return new Date(t).getMonth() === mo - 1 ? t : NaN
}
