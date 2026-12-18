// Numéro de version Android, calculé comme dans android/app/build.gradle (source : package.json).

/** majeur × 10000 + mineur × 100 + correctif ; mineur et correctif limités à 0..99. */
export function versionCode(version: string): number {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-[\w.]+)?$/.exec(version)
  if (!m) throw new Error(`Version invalide : « ${version} » (attendu : majeur.mineur.correctif).`)
  const [maj, min, pat] = m.slice(1).map(Number)
  if (min > 99 || pat > 99) throw new Error(`Version invalide : « ${version} » (mineur et correctif de 0 à 99).`)
  return maj * 10000 + min * 100 + pat
}
