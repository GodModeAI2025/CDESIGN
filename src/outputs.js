import { annotations } from './pdf-links.js'
import { zipSync } from 'fflate'
import { GIFEncoder, quantize, applyPalette } from 'gifenc'
import { raster, vector, imageBlob } from './render.js'
import { PdfWriter } from './canvix/pdf-writer.ts'
import { play } from './movie.js'
import { canvasOf } from './imports.js'
export function pickPages(doc, range) {
  if (!range?.trim()) return doc.pages.filter((p) => !p.hidden)
  const pages = new Set()
  for (const piece of range.split(',')) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(piece)
    if (!m || +m[1] < 1 || Number(m[2] || m[1]) > doc.pages.length || +m[1] > Number(m[2] || m[1]))
      throw Error('Ungültiger Seitenbereich.')
    for (let n = +m[1]; n <= Number(m[2] || m[1]); n++)
      if (!doc.pages[n - 1].hidden) pages.add(doc.pages[n - 1])
  }
  return [...pages]
}
export async function archive(doc, format, scale, quality, progress) {
  const files = {}
  let bytes = 0
  for (const [i, p] of doc.pages.entries()) {
    progress(i + 1)
    const blob = format === 'svg' ? vector(doc, p) : await imageBlob(raster(doc, p, scale), format, quality)
    bytes += blob.size
    if (bytes > 200000000) throw Error('ZIP über 200 MB. Bitte weniger Seiten wählen.')
    files[String(i + 1).padStart(3, '0') + '.' + (format === 'jpeg' ? 'jpg' : format)] = new Uint8Array(
      await blob.arrayBuffer(),
    )
  }
  return new Blob([zipSync(files, { level: format === 'svg' ? 5 : 0 })], { type: 'application/zip' })
}
// Print at the chosen physical width. Bleed extends the edge pixels without shifting the trim.
export async function printPDF(doc, widthMM, bleedMM, progress) {
  const k = 300 / 25.4,
    trim = Math.round(widthMM * k),
    h = Math.round((trim * doc.height) / doc.width)
  const bleed = Math.round(bleedMM * k),
    border = Math.round(5 * k) + bleed
  const W = trim + 2 * border,
    H = h + 2 * border
  if (W * H > 32000000 || Math.max(W, H) > 10000)
    throw Error('Druckfläche zu groß. Bitte Breite verkleinern.')
  const pdf = new PdfWriter(),
    tree = pdf.reserveObject(),
    kids = [],
    u = 72 / 300
  for (const [i, p] of doc.pages.entries()) {
    progress(i + 1)
    const src = raster(doc, p, trim / doc.width),
      page = canvasOf(W, H),
      g = page.getContext('2d')
    g.fillStyle = 'white'
    g.fillRect(0, 0, W, H)
    g.translate(border, border)
    g.drawImage(src, 0, 0, trim, h)
    if (bleed) {
      for (const side of [0, 1]) {
        g.drawImage(src, side * (src.width - 1), 0, 1, src.height, side ? trim : -bleed, 0, bleed, h)
        g.drawImage(src, 0, side * (src.height - 1), src.width, 1, 0, side ? h : -bleed, trim, bleed)
        for (const edge of [0, 1])
          g.drawImage(
            src,
            side * (src.width - 1),
            edge * (src.height - 1),
            1,
            1,
            side ? trim : -bleed,
            edge ? h : -bleed,
            bleed,
            bleed,
          )
      }
    }
    for (const x of [0, trim])
      for (const y of [0, h]) {
        const a = x ? 1 : -1,
          b = y ? 1 : -1
        g.moveTo(x + a * (bleed + 6), y)
        g.lineTo(x + a * (border - 5), y)
        g.moveTo(x, y + b * (bleed + 6))
        g.lineTo(x, y + b * (border - 5))
      }
    g.stroke()
    const buf = new Uint8Array(await (await imageBlob(page, 'jpeg', 0.985)).arrayBuffer())
    const img = pdf.addStreamObject(
      '/Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Width ' +
        W +
        ' /Height ' +
        H +
        ' /Filter /DCTDecode',
      buf,
    )
    const stream = pdf.addStreamObject('', 'q ' + W * u + ' 0 0 ' + H * u + ' 0 0 cm /Print Do Q')
    const box = (b) => [b, b, W - b, H - b].map((x) => (x * u).toFixed(4)).join(' ')
    kids.push(
      pdf.ref(
        pdf.addObject(
          '<< /Type /Page /Parent ' +
            pdf.ref(tree) +
            ' /MediaBox [' +
            box(0) +
            '] /TrimBox [' +
            box(border) +
            '] /BleedBox [' +
            box(border - bleed) +
            '] /Resources << /XObject << /Print ' +
            pdf.ref(img) +
            ' >> >> /Contents ' +
            pdf.ref(stream) +
            annotations(p, doc, trim * u, h * u, border * u) +
            ' >>',
        ),
      ),
    )
    src.width = page.width = 0
  }
  pdf.defineObject(tree, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + kids.length + ' >>')
  return new Blob([pdf.finalize(pdf.addObject('<< /Type /Catalog /Pages ' + pdf.ref(tree) + ' >>'))], {
    type: 'application/pdf',
  })
}
export async function gif(doc, size, fps, signal, progress) {
  const s = size / Math.max(doc.width, doc.height),
    c = canvasOf(doc.width * s, doc.height * s),
    g = c.getContext('2d', { willReadFrequently: true })
  const duration = doc.pages.reduce((a, p) => a + (p.duration || 4), 0)
  if (duration * fps * c.width * c.height > 115000000 || duration > 90)
    throw Error('Bitte weniger Seiten, Bilder pro Sekunde oder Pixel wählen. Maximal 90 Sekunden.')
  const encoder = GIFEncoder(),
    screen = canvasOf(1, 1)
  let last = -1,
    previous
  function write(delay) {
    const palette = quantize(previous, 128),
      data = applyPalette(previous, palette)
    encoder.writeFrame(data, c.width, c.height, { palette, delay, repeat: 0 })
  }
  await play(
    doc,
    screen,
    signal,
    (t, total) => {
      const frame = Math.min(Math.ceil(duration * fps) - 1, Math.floor(t * fps))
      if (frame > last) {
        if (previous) write((1000 * (frame - last)) / fps)
        g.drawImage(screen, 0, 0, c.width, c.height)
        previous = g.getImageData(0, 0, c.width, c.height).data
        last = frame
        progress(t, total)
      }
    },
    false,
    true,
  )
  write(1000 * (duration - last / fps))
  encoder.finish()
  return new Blob([encoder.bytes()], { type: 'image/gif' })
}
