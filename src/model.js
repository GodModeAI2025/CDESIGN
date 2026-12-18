import { uid, createPage } from './canvix/types.ts'
import { forms, palettes } from './sculpture.js'
import { isImageFilterId } from './canvix/image-filters.ts'

export const formats = [
  ['Beitrag · Hochformat', 1080, 1350],
  ['Beitrag · Quadrat', 1080, 1080],
  ['Story', 1080, 1920],
  ['Präsentation', 1920, 1080],
  ['Poster · A4', 1240, 1754],
  ['Logo', 500, 500],
  ['Thumbnail', 1280, 720],
  ['Visitenkarte', 1050, 600],
  ['Banner', 1584, 396],
]
export const blends = [
  'source-over',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
]
export function visibleDoc(doc) {
  const pages = doc.pages.filter((p) => !p.hidden)
  if (!pages.length) throw Error('Blende mindestens eine Seite ein.')
  return { ...doc, pages }
}
export const types = {
  text: 'Text',
  rect: 'Rechteck',
  ellipse: 'Ellipse',
  line: 'Linie',
  path: 'Grafik',
  triangle: 'Dreieck',
  star: 'Stern',
  polygon: 'Vieleck',
  sticker: 'Sticker',
  image: 'Bild',
  sculpture: '3D-Objekt',
  stroke: 'Zeichnung',
  chart: 'Diagramm',
  table: 'Tabelle',
  video: 'Video',
  audio: 'Audio',
}
export const layerName = (e) => e.name || e.text?.trim() || e.char || forms[e.kind] || types[e.type]
export const blank = (width, height) => ({ name: 'Ohne Titel', width, height, pages: [createPage()] })
// Copy mutable element fields for undo and duplication. Never
// duplicate megabytes of Base64 string data for an unrelated move.
export function cloneElement(e) {
  const copy = { ...e }
  if (e.qr) copy.qr = { ...e.qr }
  if (e.shadow) copy.shadow = { ...e.shadow }
  if (e.fillGradient) copy.fillGradient = { ...e.fillGradient }
  if (e.points) copy.points = e.points.slice()
  for (const key of ['cells', 'colWidths', 'labels', 'series', 'animation', 'runs'])
    if (e[key]) copy[key] = structuredClone(e[key])
  return copy
}
const clonePage = (p) => ({ ...p, background: { ...p.background }, elements: p.elements.map(cloneElement) })
export const copyElement = (e) => ({ ...cloneElement(e), id: uid(e.type) })
export const copyPage = (p) => ({
  ...p,
  background: { ...p.background },
  id: uid('page'),
  elements: p.elements.map(copyElement),
})
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
export const round = (n) => Math.round(n * 100) / 100

// Keep images as immutable data URLs. Dragging and continuous inputs share one undo step.
export class History {
  past = []
  future = []
  active = null
  constructor(doc) {
    this.doc = doc
    this.index = 0
  }
  get page() {
    return this.doc.pages[this.index]
  }
  snapshot() {
    return { doc: { ...this.doc, pages: this.doc.pages.map(clonePage) }, index: this.index }
  }
  record(key = null) {
    if (key !== null && key === this.active) return
    this.active = key
    this.past.push(this.snapshot())
    if (this.past.length > 60) this.past.shift()
    this.future = []
  }
  travel(redo = false) {
    const [from, to] = redo ? [this.future, this.past] : [this.past, this.future]
    if (!from.length) return false
    this.active = null
    to.push(this.snapshot())
    Object.assign(this, from.pop())
    return true
  }
}

export function resizeElement(e, w, h) {
  const sx = w / (e.width || 1),
    sy = h / (e.height || 1)
  if (e.points) e.points = e.points.map((v, i) => round(v * (i % 2 ? sy : sx)))
  if (e.fontSize) {
    if (e.runs)
      e.runs = e.runs.map((r) =>
        r.fontSize ? { ...r, fontSize: clamp(round(r.fontSize * sy), 1, 4000) } : r,
      )
    e.fontSize = clamp(round(e.fontSize * sy), 1, 4000)
    if (e.letterSpacing) e.letterSpacing = round(e.letterSpacing * sy)
  }
  e.width = round(w)
  e.height = round(h)
}
export function resizeDoc(doc, width, height, scaleContent) {
  const scale = Math.min(width / doc.width, height / doc.height)
  if (scaleContent)
    for (const p of doc.pages)
      for (const e of p.elements) {
        e.x = round((width - doc.width * scale) / 2 + e.x * scale)
        e.y = round((height - doc.height * scale) / 2 + e.y * scale)
        resizeElement(e, e.width * scale, e.height * scale)
        for (const k of ['cornerRadius', 'radius', 'strokeWidth']) if (e[k]) e[k] = round(e[k] * scale)
      }
  Object.assign(doc, { width, height })
}

export function webLink(value) {
  if (
    typeof value !== 'string' ||
    value.length > 2048 ||
    !/^https?:\/\//i.test(value) ||
    /[\x00-\x1f\x7f]/.test(value)
  )
    return ''
  try {
    const url = new URL(value)
    return url.username || url.password || url.href.length > 2048 ? '' : url.href
  } catch {
    return ''
  }
}
const check = (condition) => {
  if (!condition) throw Error('Ungültige oder nicht unterstützte Projektdatei.')
}
const between = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi
const paint = (c) => typeof c === 'string' && /^(#[a-f0-9]{6}|transparent)$/i.test(c)
const gradient = (g) =>
  g &&
  ['linear', 'radial', 'gradient'].includes(g.type) &&
  paint(g.from) &&
  paint(g.to) &&
  between(g.angle, -360, 360)
const string = (v, n) => typeof v === 'string' && v.length <= n
const booleanKeys =
  'soundtrack visible locked bold italic underline strike uppercase dashed arrowStart arrowEnd flipH flipV smooth showGrid showValues showLegend loop'.split(
    ' ',
  )
const numberKeys =
  'fadeOut rotation x y width height fontSize strokeWidth cornerRadius radius naturalWidth naturalHeight sides numPoints innerRatio lineHeight letterSpacing opacity tilt turn roll brightness saturation contrast filterIntensity curve cropZoom cropX cropY cutout rows cols rowHeight borderWidth hole duration volume trimStart trimEnd'.split(
    ' ',
  )
import { validRetouch } from './retouch-data6.js'
const allowed = new Set([
  'direction',
  'fontWeight',
  'retouch',
  'autoFit',
  'maxLines',
  'listStyle',
  ...booleanKeys,
  ...numberKeys,
  ...'frame qr svg link blend runs type id shadow name text char pathData fontFamily fill stroke align kind palette finish fillGradient points src filter mask groupId effect effectColor fieldName alt animation labels series cells colWidths borderColor headerFill headerTextColor textColor barMode'.split(
    ' ',
  ),
])
function validateElement(e) {
  check(
    typeof e.type === 'string' && Object.hasOwn(types, e.type) && string(e.id, 128) && /^[\w-]+$/.test(e.id),
  )
  for (const key of Object.keys(e)) check(allowed.has(key))
  for (const k of numberKeys) if (k in e) check(between(e[k], -100000, 100000))
  for (const k of booleanKeys) if (k in e) check(typeof e[k] === 'boolean')
  for (const k of ['fill', 'stroke']) if (k in e) check(paint(e[k]))
  check(
    between(e.opacity, 0, 1) &&
      between(e.width, 0, 50000) &&
      between(e.height, 0, 50000) &&
      [e.x, e.y, e.rotation].every(Number.isFinite),
  )
  check(typeof e.visible === 'boolean' && typeof e.locked === 'boolean')
  if (e.frame !== undefined) check(e.type === 'image' && ['empty', 'filled'].includes(e.frame))
  if (e.qr !== undefined)
    check(
      e.type === 'image' &&
        !e.svg &&
        !e.frame &&
        e.qr &&
        string(e.qr.value, 1200) &&
        e.qr.value.trim() &&
        [e.qr.ink, e.qr.paper].every((c) => paint(c) && c !== 'transparent') &&
        Object.keys(e.qr).every((k) => ['value', 'ink', 'paper'].includes(k)),
    )
  if (e.svg !== undefined) check(e.type === 'image' && string(e.svg, 20000000) && /^<svg[\s>]/i.test(e.svg))
  if (e.link !== undefined) check(e.type !== 'audio' && !!webLink(e.link))
  if (e.soundtrack !== undefined) check(e.type === 'audio')
  if (e.fadeOut !== undefined) check(['audio', 'video'].includes(e.type) && between(e.fadeOut, 0, 60))
  if (e.blend !== undefined) check(blends.includes(e.blend))
  if (e.runs !== undefined)
    check(
      e.type === 'text' &&
        Array.isArray(e.runs) &&
        e.runs.length <= 100 &&
        e.runs.every(
          (r) =>
            Number.isInteger(r.start) &&
            Number.isInteger(r.end) &&
            r.start >= 0 &&
            r.start < r.end &&
            r.end <= 50000 &&
            (r.fontSize === undefined || between(r.fontSize, 1, 4000)) &&
            (r.fontFamily === undefined || (string(r.fontFamily, 80) && /^[\w -]+$/.test(r.fontFamily))) &&
            (r.underline === undefined || typeof r.underline === 'boolean') &&
            (r.strike === undefined || typeof r.strike === 'boolean') &&
            paint(r.fill) &&
            typeof r.bold === 'boolean' &&
            typeof r.italic === 'boolean',
        ),
    )
  if (e.name !== undefined) check(string(e.name, 200))
  if (e.type !== 'table')
    for (const k of ['cells', 'colWidths', 'headerTextColor', 'headerFill', 'borderColor']) check(!(k in e))
  if (e.type !== 'chart') for (const k of ['series', 'labels', 'barMode']) check(!(k in e))
  if (e.type !== 'text' && e.type !== 'chart' && e.type !== 'table') check(!('fontFamily' in e))
  if (e.groupId !== undefined) check(string(e.groupId, 128) && /^[\w-]+$/.test(e.groupId))
  if (e.fieldName !== undefined)
    check(
      ['image', 'text'].includes(e.type) && string(e.fieldName, 48) && /^[a-z][a-z0-9_]*$/.test(e.fieldName),
    )
  if (e.alt !== undefined) check(string(e.alt, 500))
  if (e.shadow) {
    const s = e.shadow
    check(
      typeof s.enabled === 'boolean' &&
        paint(s.color) &&
        between(s.blur, 0, 500) &&
        [s.offsetX, s.offsetY].every((n) => between(n, -1000, 1000)),
    )
  }
  if (e.animation) {
    const a = e.animation
    check(
      ['rise', 'fade', 'pan', 'pop', 'wipe', 'zoom', 'rotate', 'breathe'].includes(a.kind) &&
        between(a.duration, 0.05, 10) &&
        between(a.delay, 0, 60),
    )
    check(!a.direction || ['left', 'right', 'up', 'down'].includes(a.direction))
    check(!a.easing || ['linear', 'easeIn', 'easeOut', 'easeInOut', 'spring'].includes(a.easing))
    check(!('sfxId' in a))
  }
  if (e.effect !== undefined) check(e.type === 'text' && ['outline', 'hollow', 'neon'].includes(e.effect))
  if (e.effectColor !== undefined) check(paint(e.effectColor))
  if (e.mask !== undefined)
    check(
      e.type === 'image' &&
        ['none', 'circle', 'arch', 'triangle', 'diamond', 'hexagon', 'heart', 'star', 'blob'].includes(
          e.mask,
        ),
    )
  if (e.type === 'image')
    check(
      between(e.cropZoom ?? 1, 1, 6) &&
        [e.cropX ?? 50, e.cropY ?? 50, e.cutout ?? 0].every((n) => between(n, 0, 100)),
    )
  if (['audio', 'video'].includes(e.type)) {
    check(
      string(e.src, 56000000) &&
        new RegExp(
          '^data:' + e.type + '/(?:webm|mp4|mpeg|wav|x-wav|ogg|x-m4a|aac|quicktime);base64,[a-z0-9+/]+=*$',
          'i',
        ).test(e.src),
    )
    check(
      between(e.volume, 0, 1) &&
        between(e.duration, 0.01, 86400) &&
        between(e.trimStart, 0, e.duration) &&
        between(e.trimEnd, e.trimStart, e.duration) &&
        e.trimEnd > e.trimStart,
    )
  }
  if (['chart', 'table'].includes(e.type)) {
    check(
      string(e.fontFamily, 80) &&
        /^[\w -]+$/.test(e.fontFamily) &&
        between(e.fontSize, 1, 4000) &&
        paint(e.fill) &&
        paint(e.textColor),
    )
    if (e.type === 'table') {
      check(
        Number.isInteger(e.rows) &&
          between(e.rows, 1, 40) &&
          Number.isInteger(e.cols) &&
          between(e.cols, 1, 12),
      )
      check([e.headerFill, e.headerTextColor, e.borderColor].every(paint) && between(e.borderWidth, 0, 100))
      check(
        Array.isArray(e.colWidths) &&
          e.colWidths.length === e.cols &&
          e.colWidths.every((n) => between(n, 0.001, 50000)),
      )
      check(
        Array.isArray(e.cells) &&
          e.cells.length === e.cols * e.rows &&
          e.cells.every(
            (c) =>
              string(c.text, 1000) &&
              (!c.fill || paint(c.fill)) &&
              Object.keys(c).every((k) => ['fill', 'bold', 'text'].includes(k)),
          ),
      )
    } else {
      check(
        ['bar', 'line', 'donut', 'scatter', 'area', 'pie', 'progress'].includes(e.kind) &&
          between(e.hole, 0, 1) &&
          ['group', 'stack'].includes(e.barMode),
      )
      check(
        Array.isArray(e.labels) && between(e.labels.length, 1, 24) && e.labels.every((n) => string(n, 120)),
      )
      check(
        Array.isArray(e.series) &&
          between(e.series.length, 1, 6) &&
          e.series.every(
            (s) =>
              string(s.name, 120) &&
              paint(s.color) &&
              Array.isArray(s.values) &&
              s.values.length === e.labels.length &&
              s.values.every((n) => between(n, -1e9, 1e9)),
          ),
      )
    }
  }
  if (e.kind !== undefined && e.type !== 'chart')
    check(e.type === 'sculpture' && string(e.kind, 16) && string(e.palette, 16))
  if (e.points !== undefined) check(e.type === 'stroke')
  if (e.src !== undefined) check(['image', 'video', 'audio'].includes(e.type))
  if (e.text !== undefined) check(e.type === 'text')
  if (e.retouch !== undefined) check(e.type === 'image' && !e.svg && !e.qr && validRetouch(e.retouch))
  if (e.direction !== undefined) check(e.type === 'text' && ['rtl', 'ltr'].includes(e.direction))
  if (e.fontWeight !== undefined)
    check(
      e.type === 'text' &&
        Number.isInteger(e.fontWeight) &&
        e.fontWeight >= 100 &&
        e.fontWeight <= 900 &&
        e.fontWeight % 100 === 0,
    )
  if (e.curve) check(e.direction !== 'rtl' && e.align !== 'justify')
  if (e.autoFit !== undefined) check(e.type === 'text' && typeof e.autoFit === 'boolean')
  if (e.maxLines !== undefined)
    check(e.type === 'text' && Number.isInteger(e.maxLines) && between(e.maxLines, 1, 100))
  if (e.listStyle !== undefined)
    check(e.type === 'text' && ['none', 'bullet', 'number'].includes(e.listStyle))
  if (e.curve) check(!e.autoFit && (!e.listStyle || e.listStyle === 'none'))
  if (e.char !== undefined) check(e.type === 'sticker')
  if (['rect', 'star', 'polygon', 'ellipse', 'triangle', 'text', 'path'].includes(e.type))
    check(paint(e.fill))
  if (['line', 'stroke', 'rect', 'star', 'polygon', 'ellipse', 'triangle', 'path'].includes(e.type))
    check(paint(e.stroke) && between(e.strokeWidth, 0, 50000))
  if (e.fillGradient) check(gradient(e.fillGradient))
  if (e.type === 'text')
    check(
      string(e.text, 50000) &&
        string(e.fontFamily, 80) &&
        /^[\w -]+$/.test(e.fontFamily) &&
        ['left', 'right', 'center', 'justify'].includes(e.align) &&
        between(e.fontSize, 1, 4000) &&
        between(e.lineHeight, 0.1, 10),
    )
  if (e.type === 'sticker') check(string(e.char, 64) && between(e.fontSize, 1, 4000))
  if (e.type === 'polygon' && e.sides !== undefined) check(between(e.sides, 3, 12))
  if (e.type === 'star' && e.numPoints !== undefined) check(between(e.numPoints, 3, 16))
  if (e.type === 'text' && e.curve !== undefined) check(between(e.curve, -180, 180))
  if (e.type === 'path')
    check(string(e.pathData, 100000) && /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$/.test(e.pathData))
  if (e.type === 'stroke')
    check(
      Array.isArray(e.points) &&
        e.points.length <= 50000 &&
        e.points.length % 2 === 0 &&
        e.points.every((n) => between(n, -100000, 100000)),
    )
  if (e.type === 'image')
    check(
      string(e.src, 30000000) &&
        /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(e.src) &&
        (!e.filter || isImageFilterId(e.filter)),
    )
  if (e.type === 'sculpture')
    check(
      Object.hasOwn(forms, e.kind) &&
        Object.hasOwn(palettes, e.palette) &&
        ['Rillen', 'Glanz', 'Satin'].includes(e.finish) &&
        [e.tilt, e.turn, e.roll].every(Number.isFinite),
    )
  return e
}
export function parseProject(json) {
  const obj = typeof json === 'string' ? JSON.parse(json) : json
  check(obj.format === 'CDESIGN' && obj.version === 1)
  const { name, width, height, pages, slug, layout, brand, fonts, comments } = obj.design
  const images = obj.images ?? []
  check(Array.isArray(images))
  function resolveImage(e) {
    if (['image', 'audio', 'video'].includes(e.type) && Number.isInteger(e.src)) {
      check(e.src >= 0 && e.src < images.length)
      return validateElement({ ...e, src: images[e.src] })
    }
    return validateElement(e)
  }
  check(string(name, 150) && [width, height].every((x) => Number.isInteger(x) && between(x, 32, 8000)))
  check(Array.isArray(pages) && pages.length > 0 && pages.length <= 100)
  const result = {
    name,
    width,
    height,
    pages: pages.map(({ id, background, elements, notes, duration, transition, label, hidden }) => {
      check(
        string(id, 128) &&
          Array.isArray(elements) &&
          elements.length <= 1000 &&
          new Set(elements.map((e) => e.id)).size === elements.length,
      )
      check(
        background.type === 'solid'
          ? paint(background.color)
          : background.type === 'gradient' && gradient(background),
      )
      const p = { id, background, elements: elements.map(resolveImage) }
      if (label !== undefined) {
        check(string(label, 120))
        p.label = label
      }
      if (hidden !== undefined) {
        check(typeof hidden === 'boolean')
        p.hidden = hidden
      }
      if (notes !== undefined) {
        check(string(notes, 10000))
        p.notes = notes
      }
      if (duration !== undefined) {
        check(between(duration, 0.2, 300))
        p.duration = duration
      }
      if (transition) {
        check(['slide', 'fade'].includes(transition.kind) && between(transition.duration, 0.1, 3))
        p.transition = { kind: transition.kind, duration: transition.duration }
      }
      return p
    }),
  }
  if (string(slug, 128)) result.slug = slug
  if (layout) {
    check(
      ['grid', 'rulers', 'snap'].every((k) => typeof layout[k] === 'boolean') &&
        between(layout.spacing, 5, 2000),
    )
    for (const key of ['x', 'y'])
      check(
        Array.isArray(layout[key]) &&
          layout[key].length <= 50 &&
          layout[key].every((n) => between(n, 0, 8000)),
      )
    result.layout = layout
  }
  if (comments !== undefined) {
    check(
      Array.isArray(comments) &&
        comments.length <= 1000 &&
        comments.every(
          (c) =>
            string(c.author, 64) &&
            string(c.message, 2000) &&
            string(c.page, 128) &&
            string(c.id, 128) &&
            Number.isFinite(c.time) &&
            (!c.reply || string(c.reply, 128)) &&
            (c.resolved === undefined || typeof c.resolved === 'boolean') &&
            (c.anchor === undefined ||
              (c.anchor &&
                between(c.anchor.x, 0, 1) &&
                between(c.anchor.y, 0, 1) &&
                (c.anchor.element === undefined || string(c.anchor.element, 128)))),
        ),
    )
    result.comments = comments.map(({ author, message, page, id, time, reply, anchor, resolved }) => ({
      author,
      message,
      page,
      id,
      time,
      reply,
      ...(anchor && { anchor: { x: anchor.x, y: anchor.y, element: anchor.element } }),
      ...(resolved !== undefined && { resolved }),
    }))
  }
  if (fonts !== undefined) {
    check(
      Array.isArray(fonts) &&
        fonts.length <= 24 &&
        fonts.every(
          (f) =>
            string(f.family, 80) &&
            /^Local [a-z0-9 -]+$/i.test(f.family) &&
            string(f.src, 8000000) &&
            /^data:font\/(?:ttf|otf|woff2?);base64,[a-z0-9+/]+=*$/i.test(f.src),
        ),
    )
    result.fonts = fonts.map(({ family, src }) => ({ family, src }))
  }
  if (brand) {
    check(
      string(brand.name, 80) &&
        string(brand.font, 80) &&
        /^[\w -]+$/.test(brand.font) &&
        Array.isArray(brand.colors) &&
        brand.colors.length >= 1 &&
        brand.colors.length <= 24 &&
        brand.colors.every((c) => paint(c) && c !== 'transparent'),
    )
    result.brand = { name: brand.name, font: brand.font, colors: brand.colors }
    if (brand.heading) {
      check(string(brand.heading, 80) && /^[\w -]+$/.test(brand.heading))
      result.brand.heading = brand.heading
    }
    if (brand.logos) {
      check(
        Array.isArray(brand.logos) &&
          brand.logos.length <= 12 &&
          brand.logos.every(
            (s) => string(s, 7000000) && /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(s),
          ),
      )
      result.brand.logos = brand.logos
    }
    if (brand.logoIndex !== undefined) {
      check(Number.isInteger(brand.logoIndex) && brand.logoIndex >= 0 && brand.logoIndex < (brand.logos?.length || 0))
      result.brand.logoIndex = brand.logoIndex
    }
  }
  return result
}
export const projectLimit = 100000000
// Keep each local media source once when a page or a layer is duplicated. Older inline
// sources are also accepted, so a saved design is self-contained either way.
export function serialize(doc) {
  const indices = new Map()
  const images = []
  const pages = doc.pages.map((page) => ({
    ...page,
    elements: page.elements.map((e) => {
      if (!['image', 'audio', 'video'].includes(e.type)) return e
      if (!indices.has(e.src)) {
        indices.set(e.src, images.length)
        images.push(e.src)
      }
      return { ...e, src: indices.get(e.src) }
    }),
  }))
  return JSON.stringify({ format: 'CDESIGN', version: 1, design: { ...doc, pages }, images })
}
