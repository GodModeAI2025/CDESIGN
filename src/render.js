import Konva from 'konva'
import { elementGradientProps, gradientProps } from './canvix/editor-utils.ts'
import { starPointsEx, polygonPoints, stretchPts } from './canvix/shapes.ts'
import { renderFilteredCanvas, imageHasFilters } from './canvix/image-filters.ts'
import { exportPageToSVG } from './canvix/svg-export.ts'
import { PdfWriter } from './canvix/pdf-writer.ts'
import { sculpture } from './sculpture.js'

const images = new Map()
export async function decode(src) {
  if (images.has(src)) return images.get(src)
  const img = new Image()
  img.src = src
  await img.decode()
  if (img.width * img.height > 25000000) throw Error('Das Bild hat mehr als 25 Megapixel.')
  images.set(src, img)
  return img
}
export function keepImages(doc) {
  const used = new Set(doc.pages.flatMap((p) => p.elements.map((e) => e.src)))
  for (const key of images.keys()) if (!used.has(key)) images.delete(key)
}
export async function prepareImages(doc) {
  const files = new Set(
    doc.pages.flatMap((p) => p.elements.filter((e) => e.type === 'image').map((e) => e.src)),
  )
  for (const src of files) await decode(src)
}
export function nodeFor(e, resolution, interactive = false) {
  const { x, y, width: w, height: h, rotation, type } = e
  const centered = ['ellipse', 'star', 'polygon'].includes(type)
  const offsetX = centered ? w / 2 : 0,
    offsetY = centered ? h / 2 : 0
  const group = new Konva.Group({
    x: x + offsetX,
    y: y + offsetY,
    offsetX,
    offsetY,
    rotation,
    opacity: e.opacity,
    width: w,
    height: h,
    id: e.id,
    draggable: interactive && !e.locked,
    listening: interactive && !e.locked,
  })
  const box = { width: w, height: h }
  const colors = {
    stroke: e.stroke,
    strokeWidth: e.strokeWidth,
    ...(e.fillGradient
      ? elementGradientProps(
          e.fillGradient,
          w,
          h,
          type === 'ellipse' ? 'center' : type === 'path' ? 'box100' : 'corner',
        )
      : { fill: e.fill }),
  }
  let shape
  switch (type) {
    case 'rect':
      shape = new Konva.Rect({ ...box, ...colors, cornerRadius: e.cornerRadius })
      break
    case 'ellipse':
      shape = new Konva.Ellipse({ x: w / 2, y: h / 2, radiusX: w / 2, radiusY: h / 2, ...colors })
      break
    case 'triangle':
    case 'polygon':
    case 'star': {
      const pts =
        type === 'star'
          ? starPointsEx(e.numPoints ?? 5, e.innerRatio)
          : polygonPoints(type === 'triangle' ? 3 : e.sides)
      shape = new Konva.Line({ points: stretchPts(pts, 0, 0, w, h).flat(), closed: true, ...colors })
      break
    }
    case 'path':
      shape = new Konva.Path({
        ...colors,
        data: e.pathData,
        scaleX: w / 100,
        scaleY: h / 100,
        strokeWidth: (e.strokeWidth * 100) / w,
      })
      break
    case 'stroke':
    case 'line': {
      const arrow = e.arrowEnd || e.arrowStart
      const Klass = arrow ? Konva.Arrow : Konva.Line
      shape = new Klass({
        points: e.points || [0, 0, w, h],
        stroke: e.stroke,
        fill: e.stroke,
        strokeWidth: e.strokeWidth,
        lineCap: 'round',
        lineJoin: 'round',
        pointerLength: e.strokeWidth * 3,
        pointerWidth: e.strokeWidth * 2.7,
        pointerAtBeginning: e.arrowStart,
        pointerAtEnding: e.arrowEnd,
        tension: e.points ? 0.25 : 0,
        dash: e.dashed ? [e.strokeWidth * 2.2, e.strokeWidth * 1.8] : [],
        hitStrokeWidth: Math.max(e.strokeWidth, 18),
      })
      break
    }
    case 'text': {
      shape = new Konva.Text({
        text: e.uppercase ? e.text.toUpperCase() : e.text,
        width: w,
        fontFamily: e.fontFamily,
        fontSize: e.fontSize,
        lineHeight: e.lineHeight,
        letterSpacing: e.letterSpacing,
        align: e.align,
        fontStyle: [e.bold ? 'bold' : '', e.italic ? 'italic' : ''].join(' ').trim() || 'normal',
        textDecoration: [e.underline ? 'underline' : '', e.strike ? 'line-through' : ''].join(' ').trim(),
        ...colors,
      })
      group.height(shape.height())
      break
    }
    case 'sticker':
      shape = new Konva.Text({
        text: e.char,
        fontSize: e.fontSize,
        width: w,
        align: 'center',
        wrap: 'none',
      })
      break
    case 'image': {
      const src = images.get(e.src)
      if (!src) throw Error('Das Bild konnte nicht geladen werden.')
      const factor = Math.min(resolution, 2048 / Math.max(w, h))
      const image = imageHasFilters(e) ? renderFilteredCanvas(e, src, w * factor, h * factor) : src
      shape = new Konva.Image({
        ...box,
        image,
        cornerRadius: e.radius,
        x: e.flipH ? w : 0,
        y: e.flipV ? h : 0,
        scaleX: e.flipH ? -1 : 1,
        scaleY: e.flipV ? -1 : 1,
      })
      break
    }
    case 'sculpture':
      shape = new Konva.Image({ ...box, image: sculpture(e, resolution) })
      break
  }
  shape.perfectDrawEnabled(false)
  group.add(shape)
  return group
}

export function paint(doc, p, resolution, interactive = false, transparent = false) {
  const { width, height } = doc,
    bg = p.background
  const content = new Konva.Group({ clipX: 0, clipY: 0, clipWidth: width, clipHeight: height })
  if (!transparent)
    content.add(
      new Konva.Rect({
        width,
        height,
        listening: false,
        ...(bg.type === 'solid'
          ? { fill: bg.color }
          : gradientProps(bg.from, bg.to, bg.angle, width, height)),
      }),
    )
  const nodes = new Map()
  for (const el of p.elements) {
    if (!el.visible) continue
    const node = nodeFor(el, resolution, interactive)
    nodes.set(el.id, node)
    content.add(node)
  }
  return { content, nodes }
}

export function raster(doc, page, scale, transparent = false) {
  const { content } = paint(doc, page, scale, false, transparent)
  const canvas = content.toCanvas({ x: 0, y: 0, width: doc.width, height: doc.height, pixelRatio: scale })
  content.destroy()
  canvas.removeAttribute('style')
  return canvas
}
export function imageBlob(canvas, type = 'png') {
  const mime = 'image/' + type
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob?.type === mime
          ? resolve(blob)
          : reject(Error('Dieses Format oder diese Größe wird im Browser nicht unterstützt.')),
      mime,
      0.96,
    ),
  )
}
export async function pdf(doc, scale, onProgress) {
  const pdf = new PdfWriter()
  const tree = pdf.reserveObject(),
    children = []
  const w = doc.width * 0.75,
    h = doc.height * 0.75
  for (const [i, page] of doc.pages.entries()) {
    onProgress(i + 1)
    const canvas = raster(doc, page, scale)
    const data = new Uint8Array(await (await imageBlob(canvas, 'jpeg')).arrayBuffer())
    const image = pdf.addStreamObject(
      `/Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Width ${canvas.width} /Height ${canvas.height} /Filter /DCTDecode`,
      data,
    )
    const stream = pdf.addStreamObject('', `q ${w} 0 0 ${h} 0 0 cm /PageImage Do Q`)
    const child = pdf.addObject(
      `<< /Type /Page /Parent ${pdf.ref(tree)} /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /PageImage ${pdf.ref(image)} >> >> /Contents ${pdf.ref(stream)} >>`,
    )
    children.push(pdf.ref(child))
    canvas.width = 0
  }
  pdf.defineObject(tree, `<< /Type /Pages /Kids [${children.join(' ')}] /Count ${children.length} >>`)
  const root = pdf.addObject(`<< /Type /Catalog /Pages ${pdf.ref(tree)} >>`)
  return new Blob([pdf.finalize(root)], { type: 'application/pdf' })
}
export function vector(doc, page) {
  const elements = page.elements
    .filter((e) => e.visible)
    .map((e) => {
      if (e.type === 'text') {
        const node = nodeFor(e, 1)
        const text = node.getChildren()[0]
        const metrics = text.measureSize('M')
        const ascent = metrics.fontBoundingBoxAscent ?? metrics.actualBoundingBoxAscent
        const descent = metrics.fontBoundingBoxDescent ?? metrics.actualBoundingBoxDescent
        const canvasLayout = {
          lines: text.textArr.map((l) => l.text),
          baseline: (ascent - descent + e.fontSize * e.lineHeight) / 2,
        }
        node.destroy()
        return { ...e, canvasLayout }
      }
      if (e.type === 'sculpture')
        return { ...e, type: 'image', src: sculpture(e, 1.5).toDataURL(), radius: 0 }
      if (e.type === 'line' && e.height)
        return {
          ...e,
          rotation: e.rotation + (Math.atan2(e.height, e.width) * 180) / Math.PI,
          width: Math.hypot(e.width, e.height),
          height: 0,
        }
      return e
    })
  const svg = exportPageToSVG({ ...page, elements }, doc.width, doc.height)
  const fonts = new Set(elements.map((e) => e.fontFamily))
  const css = document
    .getElementById('fonts')
    .textContent.split('\n')
    .filter((line) => fonts.has(line.split('"')[1]))
    .join('\n')
  return new Blob([svg.replace(/<svg [^>]+>/, (m) => m + '<style>' + css + '</style>')], {
    type: 'image/svg+xml',
  })
}
