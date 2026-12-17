import { webLink } from './model.js'
import { pdfTextString, pdfNum } from './canvix/pdf-writer.ts'

// Map rotated element bounds into the PDF coordinate system. The print
// renderer also needs the offset from the trim box to the edge of the paper.
export function annotations(page, doc, width, height, pad = 0) {
  const links = []
  for (const e of page.elements) {
    const href = webLink(e.link)
    if (!href || !e.visible || !e.opacity || e.type === 'audio') continue
    const centered = ['ellipse', 'star', 'polygon'].includes(e.type)
    const ox = centered ? e.width / 2 : 0,
      oy = centered ? e.height / 2 : 0
    const a = (e.rotation * Math.PI) / 180
    const x = [],
      y = []
    for (const i of [0, e.width])
      for (const j of [0, e.height]) {
        x.push(e.x + ox + (i - ox) * Math.cos(a) - (j - oy) * Math.sin(a))
        y.push(e.y + oy + (i - ox) * Math.sin(a) + (j - oy) * Math.cos(a))
      }
    const edge = (e.strokeWidth || 0) / 2
    const left = Math.max(0, Math.min(...x) - edge),
      right = Math.min(doc.width, Math.max(...x) + edge)
    const top = Math.max(0, Math.min(...y) - edge),
      bottom = Math.min(doc.height, Math.max(...y) + edge)
    if (right <= left || bottom <= top) continue
    const box = [
      pad + (left * width) / doc.width,
      pad + height - (bottom * height) / doc.height,
      pad + (right * width) / doc.width,
      pad + height - (top * height) / doc.height,
    ]
    links.push(
      '<< /Type /Annot /Subtype /Link /Rect [' +
        box.map(pdfNum).join(' ') +
        '] /Border [0 0 0] /A << /S /URI /URI ' +
        pdfTextString(href) +
        ' >> >>',
    )
  }
  return links.length ? ' /Annots [' + links.join(' ') + ']' : ''
}
