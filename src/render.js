import { annotations } from './pdf-links.js'
import { loadFonts } from './fonts.js'
import Konva from 'konva'
import { elementGradientProps, gradientProps } from './canvix/editor-utils.ts'
import { starPointsEx, polygonPoints, stretchPts } from './canvix/shapes.ts'
import { photo, dataGraphic } from './graphics.js'
import { arcForCurve } from './canvix/v06-geometry.ts'
import { createImageElement } from './canvix/types.ts'
import { loadClip } from './clips.js'
import { exportDesignToPdf } from './canvix/pdf-export.ts'
import { exportDesignToPptx } from './canvix/pptx-export.ts'
import { exportPageToSVG } from './canvix/svg-export.ts'
import { PdfWriter } from './canvix/pdf-writer.ts'
import { sculpture } from './sculpture.js'

const images = new Map()
export async function decode(src) {
  if (images.has(src)) return images.get(src)
  if (src.startsWith('data:video/')) {
    const clip = await loadClip(src)
    const canvas = document.createElement('canvas')
    const ratio = Math.min(1, 1920 / Math.max(clip.videoWidth, clip.videoHeight))
    canvas.width = clip.videoWidth * ratio
    canvas.height = clip.videoHeight * ratio
    canvas.getContext('2d').drawImage(clip, 0, 0, canvas.width, canvas.height)
    images.set(src, canvas)
    return canvas
  }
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
  await loadFonts(doc.fonts)
  const files = new Set(
    doc.pages.flatMap((p) => p.elements.filter((e) => ['image', 'video'].includes(e.type)).map((e) => e.src)),
  )
  for (const src of files) await decode(src)
}

// Standard text and individually formatted words use the same effects.
function addShape(group, shape, e) {
  shape.perfectDrawEnabled(false)
  if (e.shadow?.enabled) {
    // A Konva shape has one shadow. Keep an independent pass behind the neon glow.
    const layer = e.effect === 'neon' ? shape.clone({ listening: false }) : shape
    layer.setAttrs({
      shadowColor: e.shadow.color,
      shadowBlur: e.shadow.blur,
      shadowOffsetX: e.shadow.offsetX,
      shadowOffsetY: e.shadow.offsetY,
      shadowOpacity: 0.64,
    })
    if (layer !== shape) group.add(layer)
  }
  if (e.effect) {
    const color = e.effectColor || '#6841e8'
    if (e.effect === 'neon')
      shape.setAttrs({ shadowColor: color, shadowBlur: shape.fontSize() * 0.24, shadowOpacity: 1 })
    else
      shape.setAttrs({
        stroke: color,
        strokeWidth: shape.fontSize() * 0.04,
        ...(e.effect === 'hollow' ? { fill: 'transparent', fillPriority: 'color' } : {}),
      })
  }
  group.add(shape)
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
    globalCompositeOperation: e.blend || 'source-over',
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
      if (e.runs?.length && !e.curve) {
        const base = new Konva.Text({
          text: e.text,
          width: w,
          fontSize: e.fontSize,
          fontFamily: e.fontFamily,
          fontStyle: e.bold ? 'bold' : 'normal',
          letterSpacing: e.letterSpacing,
        })
        let offset = 0,
          y = 0
        for (const line of base.textArr) {
          offset = Math.max(offset, e.text.indexOf(line.text, offset))
          let x = 0,
            maxSize = e.fontSize
          const parts = []
          for (let i = 0; i < line.text.length;) {
            const styleAt = (k) => e.runs.findLast((r) => offset + k >= r.start && offset + k < r.end) || e
            const style = styleAt(i)
            let j = i + 1
            while (j < line.text.length && styleAt(j) === style) j++
            const text = line.text.slice(i, j)
            const t = new Konva.Text({
              x,
              y,
              text: e.uppercase ? text.toUpperCase() : text,
              fontFamily: style.fontFamily || e.fontFamily,
              fontSize: style.fontSize || e.fontSize,
              lineHeight: e.lineHeight,
              letterSpacing: e.letterSpacing,
              fill: style.fill,
              fontStyle: (style.bold ? 'bold ' : '') + (style.italic ? 'italic' : '') || 'normal',
              textDecoration: [
                (style.underline ?? e.underline) ? 'underline' : '',
                (style.strike ?? e.strike) ? 'line-through' : '',
              ]
                .join(' ')
                .trim(),
            })
            parts.push({ t, gradient: style === e && e.fillGradient })
            maxSize = Math.max(maxSize, t.fontSize())
            x += t.width()
            i = j
          }
          for (const { t, gradient } of parts) {
            t.y(y + (maxSize - t.fontSize()) * 0.87)
            t.x(t.x() + (w - x) * (e.align === 'center' ? 0.5 : e.align === 'right' ? 1 : 0))
            if (gradient) {
              // Keep a single gradient across the text box. Explicit word colours take precedence.
              const paint = {
                ...colors,
                fillPriority: gradient.type === 'radial' ? 'radial-gradient' : 'linear-gradient',
              }
              for (const key of Object.keys(colors)) {
                if (key.endsWith('Point')) paint[key] = { x: colors[key].x - t.x(), y: colors[key].y - t.y() }
              }
              t.setAttrs(paint)
            }
            addShape(group, t, e)
          }
          y += e.lineHeight * maxSize
          offset += line.text.length
        }
        group.height(y)
        base.destroy()
        return group
      }
      const arc = arcForCurve(e.curve || 0, w)
      const TextClass = arc ? Konva.TextPath : Konva.Text
      shape = new TextClass({
        ...(arc ? { data: arc.data, y: e.fontSize * 0.6 } : {}),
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
      group.height(arc ? arc.height + e.fontSize : shape.height())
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
    case 'table':
    case 'chart':
      group.add(dataGraphic(e))
      return group
    case 'video':
    case 'image': {
      const src = images.get(e.src)
      if (!src) throw Error('Das Bild konnte nicht geladen werden.')
      const image = type === 'video' ? src : photo(e, src, resolution)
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
  addShape(group, shape, e)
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
    if (!el.visible || el.type === 'audio') continue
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
export function imageBlob(canvas, type = 'png', quality = 0.96) {
  const mime = 'image/' + type
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob?.type === mime
          ? resolve(blob)
          : reject(Error('Dieses Format oder diese Größe wird im Browser nicht unterstützt.')),
      mime,
      quality,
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
      `<< /Type /Page /Parent ${pdf.ref(tree)} /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /PageImage ${pdf.ref(image)} >> >> /Contents ${pdf.ref(stream)}${annotations(page, doc, w, h)} >>`,
    )
    children.push(pdf.ref(child))
    canvas.width = 0
  }
  pdf.defineObject(tree, `<< /Type /Pages /Kids [${children.join(' ')}] /Count ${children.length} >>`)
  const root = pdf.addObject(`<< /Type /Catalog /Pages ${pdf.ref(tree)} >>`)
  return new Blob([pdf.finalize(root)], { type: 'application/pdf' })
}
// Flatten only the layers whose appearance the target format cannot express.
function printLayer(e, scale) {
  if (!(
    e.runs?.length ||
    e.fontFamily?.startsWith('Local ') ||
    (e.type === 'chart' && !['bar', 'line'].includes(e.kind)) ||
    e.type === 'sculpture' ||
    e.type === 'video' ||
    e.effect ||
    e.curve ||
    e.shadow?.enabled ||
    (e.type === 'image' &&
      (e.frame ||
        e.cutout ||
        e.cropZoom > 1 ||
        (e.mask && e.mask !== 'none') ||
        e.brightness ||
        e.contrast ||
        e.saturation ||
        (e.filter && e.filter !== 'none')))
  ))
    return e
  const g = nodeFor(e, scale)
  const bounds = g.getClientRect()
  const factor = Math.min(scale, 4096 / Math.max(bounds.width, bounds.height))
  const c = g.toCanvas({ ...bounds, pixelRatio: factor })
  g.destroy()
  return createImageElement(c.toDataURL(), c.width, c.height, {
    ...bounds,
    radius: 0,
    animation: e.animation,
  })
}
export async function office(doc, type, scale, progress) {
  const run = type === 'pptx' ? exportDesignToPptx : exportDesignToPdf
  const pages = doc.pages.map((page) => ({
    ...page,
    elements: page.elements.some((e) => e.blend && e.blend !== 'source-over')
      ? [flatPage(doc, page, scale)]
      : page.elements.filter((e) => e.visible && e.type !== 'audio').map((e) => printLayer(e, scale)),
  }))
  return (
    await run({
      pages,
      designWidth: doc.width,
      designHeight: doc.height,
      title: doc.name,
      pixelScale: scale,
      pageAnnotations: (index, w, h) => annotations(doc.pages[index], doc, w, h),
      onProgress: progress,
    })
  ).blob
}
function flatPage(doc, p, scale) {
  const c = raster(doc, p, scale)
  return createImageElement(c.toDataURL(), c.width, c.height, {
    x: 0,
    y: 0,
    width: doc.width,
    height: doc.height,
    radius: 0,
  })
}
export function vector(doc, page) {
  if (page.elements.some((e) => e.blend && e.blend !== 'source-over'))
    page = { ...page, elements: [flatPage(doc, page, 1)] }
  const elements = page.elements
    .filter((e) => e.visible && e.type !== 'audio')
    .map((e) => {
      const printed = printLayer(e, 1.5)
      if (printed !== e) return printed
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
