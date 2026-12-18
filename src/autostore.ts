import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import type { SlotName, SlotStore } from './autobackup.ts'

/** Dossier des sauvegardes automatiques. */
export const AUTO_DIR = 'FermentationLab'

export interface AutoLocation {
  store: SlotStore
  /** Texte affiché dans les réglages. */
  label: string
  /** Vrai si les fichiers survivent à une désinstallation de l'application. */
  survivesUninstall: boolean
}

const missing = (e: unknown) => /exist|not found|no such|ENOENT/i.test(e instanceof Error ? e.message : String(e))

function fileStore(directory: Directory): SlotStore {
  return {
    async read(name: SlotName) {
      try {
        const r = await Filesystem.readFile({ path: `${AUTO_DIR}/${name}`, directory, encoding: Encoding.UTF8 })
        return typeof r.data === 'string' ? r.data : await r.data.text()
      } catch (e) {
        if (missing(e)) return null
        throw e
      }
    },
    async write(name: SlotName, text: string) {
      await Filesystem.writeFile({ path: `${AUTO_DIR}/${name}`, directory, data: text, encoding: Encoding.UTF8, recursive: true })
    },
  }
}

let cached: Promise<AutoLocation> | null = null

/**
 * Emplacement des sauvegardes automatiques.
 * Android : dossier public Documents/FermentationLab (garde les fichiers si l'application est désinstallée) ;
 * si l'écriture y est refusée, repli sur le stockage privé de l'application.
 * Navigateur : stockage du plugin Filesystem (IndexedDB), pour les essais.
 */
export function autoLocation(): Promise<AutoLocation> {
  cached ??= (async (): Promise<AutoLocation> => {
    if (!Capacitor.isNativePlatform()) return { store: fileStore(Directory.Data), label: 'stockage du navigateur', survivesUninstall: false }
    try {
      const perm = await Filesystem.checkPermissions()
      if (perm.publicStorage !== 'granted') await Filesystem.requestPermissions()
      const probe = `${AUTO_DIR}/.essai`
      await Filesystem.writeFile({ path: probe, directory: Directory.Documents, data: 'ok', encoding: Encoding.UTF8, recursive: true })
      await Filesystem.deleteFile({ path: probe, directory: Directory.Documents }).catch(() => {})
      return { store: fileStore(Directory.Documents), label: `Documents/${AUTO_DIR}`, survivesUninstall: true }
    } catch {
      return { store: fileStore(Directory.Data), label: 'stockage interne de l’application', survivesUninstall: false }
    }
  })()
  cached.catch(() => { cached = null })
  return cached
}
