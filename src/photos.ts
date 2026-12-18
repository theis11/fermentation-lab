/** Photos : dimensions (pur, testé) et réduction d'image (navigateur). */

export const FULL_MAX = 1600
export const THUMB_MAX = 320
export const MAX_FILE_BYTES = 40 * 1024 * 1024

/** Dimensions qui tiennent dans un carré de `max` px, sans agrandir ni déformer. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) throw new Error('Dimensions d’image invalides.')
  const k = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) }
}

/** Contrôle du fichier choisi, avant tout décodage. */
export function checkImageFile(file: { type: string; size: number }): string | null {
  if (!file.type.startsWith('image/')) return 'Ce fichier n’est pas une image.'
  if (file.size === 0) return 'Image vide.'
  if (file.size > MAX_FILE_BYTES) return 'Image trop lourde (plus de 40 Mo).'
  return null
}

async function encode(bmp: ImageBitmap, max: number, quality: number): Promise<{ blob: Blob; width: number; height: number }> {
  const { width, height } = fitWithin(bmp.width, bmp.height, max)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Traitement d’image indisponible.')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bmp, 0, 0, width, height)
  const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', quality))
  if (!blob) throw new Error('Encodage de l’image impossible.')
  return { blob, width, height }
}

/** Image réduite (1600 px) et miniature (320 px), en JPEG, orientation EXIF appliquée. */
export async function makeImages(file: Blob): Promise<{ full: { blob: Blob; width: number; height: number }; thumb: { blob: Blob; width: number; height: number } }> {
  let bmp: ImageBitmap
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { throw new Error('Image illisible (format non pris en charge ?).') }
  try {
    return { full: await encode(bmp, FULL_MAX, 0.85), thumb: await encode(bmp, THUMB_MAX, 0.75) }
  } finally { bmp.close() }
}
