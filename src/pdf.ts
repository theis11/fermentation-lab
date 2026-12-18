import { HELVETICA, HELVETICA_BOLD, WIN_ANSI } from './pdffont.ts'

/**
 * Générateur PDF minimal, sans dépendance : texte (Helvetica et Helvetica gras, WinAnsi), traits,
 * rectangles, polylignes et images JPEG. Coordonnées en points, origine en haut à gauche de la page.
 */

export const A4 = { width: 595.28, height: 841.89 } as const
export type RGB = readonly [number, number, number]

export interface TextStyle { size?: number; bold?: boolean; color?: RGB }

/** Octet WinAnsi d'un caractère ; « ? » s'il n'existe pas dans cet encodage. */
export function winAnsiByte(ch: string): number {
  const cp = ch.codePointAt(0)!
  if (cp === 0x202f) return 0xa0 // espace fine insécable → espace insécable
  if (WIN_ANSI[cp] != null) return WIN_ANSI[cp]
  if ((cp >= 32 && cp < 127) || (cp >= 160 && cp <= 255)) return cp
  return 63
}

/** Largeur d'un texte en points. */
export function textWidth(text: string, size: number, bold = false): number {
  const w = bold ? HELVETICA_BOLD : HELVETICA
  let sum = 0
  for (const ch of text) sum += w[winAnsiByte(ch) - 32] ?? 556
  return (sum * size) / 1000
}

/** Coupe un texte en lignes d'au plus `max` points (mots entiers ; un mot trop long est coupé). */
export function wrap(text: string, max: number, size: number, bold = false): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(/ +/)) {
      const tryLine = line ? `${line} ${word}` : word
      if (textWidth(tryLine, size, bold) <= max) { line = tryLine; continue }
      if (line) out.push(line)
      line = word
      while (textWidth(line, size, bold) > max && line.length > 1) {
        let cut = line.length - 1
        while (cut > 1 && textWidth(line.slice(0, cut), size, bold) > max) cut--
        out.push(line.slice(0, cut))
        line = line.slice(cut)
      }
    }
    out.push(line)
  }
  return out
}

const num = (n: number) => (Math.round(n * 100) / 100).toString()
const rgb = (c: RGB) => c.map(v => num(v)).join(' ')
function pdfString(text: string): string {
  let s = ''
  for (const ch of text) {
    const b = winAnsiByte(ch)
    s += b === 0x28 || b === 0x29 || b === 0x5c ? `\\${String.fromCharCode(b)}` : String.fromCharCode(b)
  }
  return `(${s})`
}

/** Dimensions d'un JPEG (marqueur SOF) ; null si le fichier n'en est pas un. */
export function jpegSize(bytes: Uint8Array): { width: number; height: number; components: number } | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) { i++; continue }
    const marker = bytes[i + 1]
    const len = (bytes[i + 2] << 8) | bytes[i + 3]
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8], components: bytes[i + 9] }
    }
    i += 2 + len
  }
  return null
}

interface Img { name: string; bytes: Uint8Array; width: number; height: number; components: number }

export class Page {
  ops: string[] = []
  readonly doc: PdfDoc
  constructor(doc: PdfDoc) { this.doc = doc }
  private y(top: number) { return A4.height - top }

  text(x: number, top: number, text: string, st: TextStyle = {}): this {
    const size = st.size ?? 10
    this.ops.push(`BT /${st.bold ? 'F2' : 'F1'} ${num(size)} Tf ${rgb(st.color ?? [0, 0, 0])} rg ${num(x)} ${num(this.y(top) - size * 0.8)} Td ${pdfString(text)} Tj ET`)
    return this
  }
  line(x1: number, t1: number, x2: number, t2: number, color: RGB = [0, 0, 0], width = 0.5, dash?: number[]): this {
    this.ops.push(`q ${rgb(color)} RG ${num(width)} w ${dash ? `[${dash.join(' ')}] 0 d ` : ''}${num(x1)} ${num(this.y(t1))} m ${num(x2)} ${num(this.y(t2))} l S Q`)
    return this
  }
  polyline(points: [number, number][], color: RGB, width = 1, dash?: number[]): this {
    if (points.length < 2) return this
    const [first, ...rest] = points
    this.ops.push(`q ${rgb(color)} RG ${num(width)} w 1 J 1 j ${dash ? `[${dash.join(' ')}] 0 d ` : ''}${num(first[0])} ${num(this.y(first[1]))} m ${rest.map(([x, t]) => `${num(x)} ${num(this.y(t))} l`).join(' ')} S Q`)
    return this
  }
  rect(x: number, top: number, w: number, h: number, fill?: RGB, stroke?: RGB): this {
    const op = fill && stroke ? 'B' : fill ? 'f' : 'S'
    this.ops.push(`q ${fill ? `${rgb(fill)} rg ` : ''}${stroke ? `${rgb(stroke)} RG 0.5 w ` : ''}${num(x)} ${num(this.y(top + h))} ${num(w)} ${num(h)} re ${op} Q`)
    return this
  }
  circle(x: number, top: number, r: number, fill: RGB): this {
    const k = 0.5523 * r, cy = this.y(top)
    this.ops.push(`q ${rgb(fill)} rg ${num(x + r)} ${num(cy)} m ${num(x + r)} ${num(cy + k)} ${num(x + k)} ${num(cy + r)} ${num(x)} ${num(cy + r)} c ${num(x - k)} ${num(cy + r)} ${num(x - r)} ${num(cy + k)} ${num(x - r)} ${num(cy)} c ${num(x - r)} ${num(cy - k)} ${num(x - k)} ${num(cy - r)} ${num(x)} ${num(cy - r)} c ${num(x + k)} ${num(cy - r)} ${num(x + r)} ${num(cy - k)} ${num(x + r)} ${num(cy)} c f Q`)
    return this
  }
  /** Image JPEG dessinée dans le rectangle donné ; false si l'image n'est pas un JPEG lisible. */
  jpeg(bytes: Uint8Array, x: number, top: number, w: number, h: number): boolean {
    const name = this.doc.addJpeg(bytes)
    if (!name) return false
    this.ops.push(`q ${num(w)} 0 0 ${num(h)} ${num(x)} ${num(this.y(top + h))} cm /${name} Do Q`)
    return true
  }
}

export class PdfDoc {
  pages: Page[] = []
  images: Img[] = []
  readonly info: { title: string; author?: string; created: Date }
  constructor(info: { title: string; author?: string; created: Date }) { this.info = info }
  addPage(): Page { const p = new Page(this); this.pages.push(p); return p }
  addJpeg(bytes: Uint8Array): string | null {
    const size = jpegSize(bytes)
    if (!size || (size.components !== 1 && size.components !== 3)) return null
    const name = `Im${this.images.length + 1}`
    this.images.push({ name, bytes, ...size })
    return name
  }

  /** Fichier PDF complet. */
  toBytes(): Uint8Array {
    const chunks: string[] = []
    const offsets: number[] = []
    let pos = 0
    const push = (s: string) => { chunks.push(s); pos += s.length }
    const obj = (n: number, body: string) => { offsets[n] = pos; push(`${n} 0 obj\n${body}\nendobj\n`) }
    push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')
    const nPages = this.pages.length
    // 1 catalogue, 2 pages, 3-4 polices, 5 infos, puis images, puis (page, contenu) par page.
    const firstImg = 6
    const firstPage = firstImg + this.images.length
    const kids = this.pages.map((_, i) => `${firstPage + 2 * i} 0 R`).join(' ')
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
    obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${nPages} >>`)
    obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
    obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
    const d = this.info.created
    const p2 = (n: number) => String(n).padStart(2, '0')
    const date = `D:${d.getUTCFullYear()}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}${p2(d.getUTCHours())}${p2(d.getUTCMinutes())}${p2(d.getUTCSeconds())}Z`
    obj(5, `<< /Title ${pdfString(this.info.title)} /Producer (Fermentation Lab) ${this.info.author ? `/Author ${pdfString(this.info.author)} ` : ''}/CreationDate (${date}) >>`)
    this.images.forEach((im, i) => {
      let raw = ''
      for (let j = 0; j < im.bytes.length; j += 8192) raw += String.fromCharCode(...im.bytes.subarray(j, j + 8192))
      obj(firstImg + i, `<< /Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} /ColorSpace /${im.components === 1 ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${raw.length} >>\nstream\n${raw}\nendstream`)
    })
    const xobj = this.images.length ? `/XObject << ${this.images.map((im, i) => `/${im.name} ${firstImg + i} 0 R`).join(' ')} >> ` : ''
    this.pages.forEach((pg, i) => {
      const n = firstPage + 2 * i
      const content = pg.ops.join('\n')
      obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> ${xobj}>> /Contents ${n + 1} 0 R >>`)
      obj(n + 1, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
    })
    const total = firstPage + 2 * nPages
    const xref = pos
    push(`xref\n0 ${total}\n0000000000 65535 f \n`)
    for (let n = 1; n < total; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`)
    push(`trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
    const all = chunks.join('')
    const out = new Uint8Array(all.length)
    for (let i = 0; i < all.length; i++) out[i] = all.charCodeAt(i) & 0xff
    return out
  }
}
