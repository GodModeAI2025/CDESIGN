import { parseProject, serialize, resizeDoc, resizeElement, round, clamp } from './model.js'

export const targets = [
  ['Story', 1080, 1920],
  ['Quadrat', 1080, 1080],
  ['Folie', 1920, 1080],
]

// Scale the composition uniformly first. Distribute unused space by the
// center of each group so nearby details and manual groups stay together.
export function adapt(doc, width, height, smart = true) {
  const copy = parseProject(serialize(doc))
  if (doc.width === width && doc.height === height) return copy
  const sx = width / doc.width,
    sy = height / doc.height,
    scale = Math.min(sx, sy)
  resizeDoc(copy, width, height, true)
  if (copy.layout) {
    copy.layout = {
      ...copy.layout,
      x: copy.layout.x.map((x) => Math.min(width, round(x * sx))),
      y: copy.layout.y.map((y) => Math.min(height, round(y * sy))),
    }
  }
  if (!smart || sx === sy) return copy
  for (const [index, page] of copy.pages.entries()) {
    const src = doc.pages[index].elements
    const hero =
      width / height > 1.3 &&
      doc.height > doc.width &&
      src.find(
        (e) =>
          e.visible &&
          !e.groupId &&
          !e.rotation &&
          ['image', 'sculpture'].includes(e.type) &&
          e.width >= doc.width * 0.55 &&
          e.height > doc.height * 0.3 &&
          e.y >= doc.height * 0.13 &&
          e.y + e.height <= doc.height * 0.94,
      )
    const split =
      hero &&
      src.every(
        (e) =>
          e === hero ||
          !e.visible ||
          e.y +
            (e.type === 'text'
              ? Math.min(e.height, e.fontSize * e.lineHeight * e.text.split('\n').length)
              : e.height) <=
            hero.y + 3 ||
          e.y >= hero.y + hero.height - 3,
      )
    const groups = new Map()
    for (const [i, e] of src.entries()) {
      const target = page.elements[i]
      if (
        !e.groupId &&
        !e.rotation &&
        !e.qr &&
        e.frame !== 'empty' &&
        ['image', 'rect'].includes(e.type) &&
        e.width >= doc.width &&
        e.height >= doc.height &&
        e.x <= 0 &&
        e.y <= 0
      ) {
        Object.assign(target, { x: e.x * sx, y: e.y * sy, width: e.width * sx, height: e.height * sy })
        if (e.type === 'image') target.frame = 'filled'
        continue
      }
      if (split && e === hero) {
        const k = Math.min((width * 0.49) / e.width, (height * 0.9) / e.height)
        resizeElement(target, e.width * k, e.height * k)
        target.x = round(width * 0.734 - target.width / 2)
        target.y = round((height - target.height) / 2)
        continue
      }
      const id = e.groupId || Symbol()
      if (!groups.has(id)) groups.set(id, [])
      groups.get(id).push(i)
    }
    for (const group of groups.values()) {
      const elements = group.map((i) => src[i])
      const center = (axis, length, max) =>
        clamp(
          (Math.min(...elements.map((e) => e[axis])) +
            Math.max(...elements.map((e) => e[axis] + e[length]))) /
            (2 * max),
          0,
          1,
        )
      const dx = (width - doc.width * scale) * (split ? 0.048 : center('x', 'width', doc.width))
      const dy = (height - doc.height * scale) * center('y', 'height', doc.height)
      for (const i of group) {
        const e = src[i],
          out = page.elements[i]
        out.x = round(dx + e.x * scale)
        out.y = round(dy + e.y * scale)
        if (split && e.y > hero.y) out.y = round(height * 0.79 + (e.y - hero.y - hero.height) * scale)
        else if (split) out.y = round(out.y + height * (e.fontSize > doc.width * 0.15 ? 0.27 : 0.09))
        if (!e.groupId && e.type === 'line' && e.width >= doc.width * 0.8 && !e.height && !split) {
          out.x = round(e.x * sx)
          out.width = round(e.width * sx)
        }
      }
    }
  }
  return copy
}
const shapes = ['rect', 'ellipse', 'triangle', 'star', 'polygon', 'path']
const keys = {
  text: 'fontFamily fontSize bold fontWeight italic underline strike uppercase align direction letterSpacing lineHeight fill fillGradient effect effectColor autoFit maxLines listStyle',
  shape: 'fill fillGradient stroke strokeWidth',
  line: 'stroke strokeWidth dashed arrowStart arrowEnd',
  stroke: 'stroke strokeWidth',
  image: 'radius mask brightness contrast saturation filter filterIntensity',
  sculpture: 'palette finish',
  table: 'fontFamily fontSize fill textColor borderColor headerFill headerTextColor borderWidth',
  chart: 'fontFamily fontSize fill textColor',
}
export const styleType = (e) => (shapes.includes(e.type) ? 'shape' : e.type)
export function styleProperties(element) {
  const keysForType = keys[styleType(element)]
  return ['opacity', 'blend', 'shadow', ...(keysForType ? keysForType.split(' ') : [])]
}
export function transferStyle(source, target) {
  const type = styleType(target)
  if (target.locked || type !== styleType(source)) return false
  for (const key of styleProperties(source)) {
    if (source[key] === undefined) delete target[key]
    else target[key] = structuredClone(source[key])
  }
  if (type === 'text' && target.curve) {
    delete target.direction
    if (target.align === 'justify') target.align = 'left'
    delete target.autoFit
    delete target.maxLines
    delete target.listStyle
    if (source.effect) delete target.effect
  }
  return true
}
