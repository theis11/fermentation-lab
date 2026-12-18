import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

/**
 * Exporte un fichier texte. Sur Android : écrit dans le cache de l'application puis ouvre le partage
 * (Drive, e-mail, Fichiers…). Dans le navigateur : téléchargement classique.
 */
export async function shareTextFile(name: string, text: string, mime: string, title: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
    await Share.share({ title, files: [uri], dialogTitle: title })
    return
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Exporte un fichier binaire (PDF) : même chemin que shareTextFile, données en base64 côté Android. */
export async function shareBinaryFile(name: string, bytes: Uint8Array, mime: string, title: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    let bin = ''
    for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192))
    const { uri } = await Filesystem.writeFile({ path: name, data: btoa(bin), directory: Directory.Cache })
    await Share.share({ title, files: [uri], dialogTitle: title })
    return
  }
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Partage annulé par l'utilisateur : pas une erreur à afficher. */
export const isShareCancel = (e: unknown) => /cancel/i.test(e instanceof Error ? e.message : String(e))
