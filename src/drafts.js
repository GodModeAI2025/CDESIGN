import { buildDesign, hexKey } from './opentempl/recipe.ts'
import { createTextElement, createShapeElement, createLineElement } from './canvix/types.ts'
import { parseProject, serialize } from './model.js'
import { library, categories, instantiate } from './designs.js'

const color = (c) => {
  const hex = hexKey(c)
  if (!/^#[a-f0-9]{6}$/i.test(hex)) throw Error('Bitte deckende Hex-Farben im Entwurf verwenden.')
  return hex
}
function convert(e) {
  const base = {
    id: e.id,
    x: e.x,
    y: e.y,
    width: e.w,
    height: e.h,
    rotation: e.rotation,
    opacity: e.opacity,
    visible: !e.hidden,
    locked: !!e.locked,
  }
  if (e.name) base.name = e.name
  if (e.anim && ['fade', 'rise', 'pop', 'wipe', 'pan'].includes(e.anim.kind))
    base.animation = {
      kind: e.anim.kind,
      duration: Math.min(10, e.anim.duration / 1000),
      delay: e.anim.delay / 1000,
    }
  if (e.type === 'text') {
    const fontFamily = e.fontFamily === 'Host Grotesk' ? 'Inter' : e.fontFamily
    const weight = Math.min(900, Math.round(e.fontWeight / 100) * 100)
    const runs =
      !e.curve &&
      e.runs
        ?.filter(
          (r) =>
            Number.isInteger(r.start) &&
            Number.isInteger(r.end) &&
            r.start >= 0 &&
            r.end > r.start &&
            r.end <= e.text.length,
        )
        .slice(0, 100)
        .map((r) => ({
          start: r.start,
          end: r.end,
          fill: color(r.color || e.color),
          bold: (r.fontWeight ?? e.fontWeight) >= 600,
          italic: r.italic ?? e.italic,
          underline: r.underline ?? e.underline,
          strike: r.strike ?? e.strike,
        }))
    return createTextElement({
      ...base,
      fontFamily,
      fontSize: e.fontSize,
      text: e.text,
      bold: weight >= 600,
      ...(![400, 700].includes(weight) ? { fontWeight: weight } : {}),
      ...(runs?.length ? { runs } : {}),
      ...(!e.curve && e.list !== 'none' ? { listStyle: e.list } : {}),
      italic: e.italic,
      underline: e.underline,
      strike: e.strike,
      align: e.curve && e.align === 'justify' ? 'left' : e.align,
      uppercase: e.uppercase,
      fill: color(e.color),
      lineHeight: e.lineHeight,
      letterSpacing: e.letterSpacing,
      curve: e.curve,
    })
  }
  if (e.type === 'line')
    return createLineElement({
      ...base,
      height: 0,
      stroke: color(e.color),
      strokeWidth: e.width,
      dashed: e.dash !== 'solid',
      arrowStart: e.start === 'arrow',
      arrowEnd: e.end === 'arrow',
    })
  if (e.type === 'shape') {
    const sides = { hexagon: 6, pentagon: 5, octagon: 8, diamond: 4 }[e.shape]
    if (!sides && !['rect', 'ellipse', 'triangle', 'star', 'pill'].includes(e.shape))
      throw Error('Nicht unterstützte Form – ' + e.shape)
    return createShapeElement(sides ? 'polygon' : e.shape === 'pill' ? 'rect' : e.shape, {
      ...base,
      sides,
      cornerRadius: e.shape === 'pill' ? Math.min(e.w, e.h) / 2 : e.radius,
      fill: color(e.fill.color),
      stroke: e.stroke ? color(e.stroke.color) : 'transparent',
      strokeWidth: e.stroke?.width || 0,
    })
  }
  throw Error('Unterstützt werden Text, Formen und Linien.')
}
export function fromDraft(draft) {
  if (
    !draft ||
    draft.v !== 1 ||
    !draft.start ||
    !Array.isArray(draft.ops) ||
    draft.ops.length > 400 ||
    JSON.stringify(draft).length > 150000
  )
    throw Error('Erwartet wird ein OpenTempl-Entwurf v1 mit maximal 400 Schritten.')
  for (const op of draft.ops) {
    if (
      (op.op === 'add' && !['text', 'line', 'shape'].includes(op.element?.type)) ||
      op.op === 'set_image' ||
      (op.op === 'add_page' && op.copy)
    )
      throw Error('Bitte nur Text, Grundformen, Linien und leere neue Seiten verwenden.')
    for (const o of [op, op.element, op.props, op.map])
      if (o && Object.keys(o).some((k) => Object.hasOwn(Object.prototype, k)))
        throw Error('Ungültiger Schlüssel.')
  }
  const d = buildDesign(draft, {})
  const doc = {
    name: d.title,
    width: d.width,
    height: d.height,
    pages: d.pages.map((p) => ({
      id: p.id,
      background: { type: 'solid', color: color(p.background.color) },
      elements: p.elements.map(convert),
      duration: p.duration,
      notes: p.notes,
      ...(['fade', 'slide'].includes(p.transition)
        ? { transition: { kind: p.transition, duration: 0.6 } }
        : {}),
    })),
  }
  return parseProject(serialize(doc))
}
const tokens = (s) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .match(/[a-z0-9]{3,}/g) || []
// A small on-device TF-IDF index over the actual bundled layouts.
let corpus
export function recommend(q) {
  if (!corpus) {
    const df = new Map()
    const records = library.map((t) => {
      const terms = new Set(
        tokens([t.name, t.slug, categories[t.category], ...t.pages[0].elements.map((e) => e.text)].join(' ')),
      )
      for (const term of terms) df.set(term, (df.get(term) || 0) + 1)
      return { t, terms }
    })
    corpus = { df, records }
  }
  const words = new Set(tokens(q))
  const related = {
    hochzeit: 'wedding invitation',
    geburtstag: 'birthday party',
    einladung: 'invitation',
    zertifikat: 'certificate',
    lebenslauf: 'resume',
    sommer: 'summer',
    konzert: 'concert festival music',
    musik: 'music festival',
    angebot: 'sale',
    geschäft: 'business',
    praesentation: 'presentation',
    prasentation: 'presentation',
    weihnachten: 'christmas',
    essen: 'food menu',
    reisen: 'travel',
    plakat: 'poster',
    vortrag: 'conference presentation',
    jahresbericht: 'report annual',
    nacht: 'night',
  }
  for (const w of [...words]) for (const alt of tokens(related[w] || '')) words.add(alt)
  return corpus.records
    .map(({ t, terms }) => {
      let score = 0
      for (const word of words)
        if (terms.has(word)) score += Math.log((library.length + 1) / (corpus.df.get(word) + 1))
      return { t, score: score / Math.sqrt(1 + terms.size) }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((r) => r.t)
}
function headline(s) {
  const quoted = s.match(/[„“"]([^"“”]+)["“”]/)?.[1]
  const plain = s
    .replace(
      /(?:\s+(?:in (?:blau|rot|grün|schwarz|blue|red|green|black)|als (?:story|folie|präsentation|quadrat)|as (?:a )?(?:story|slide|presentation|square)|#[a-f0-9]{6}))+$/i,
      '',
    )
    .trim()
  return quoted || plain || s
}
export function adapted(t, prompt, fit) {
  const doc = instantiate(t)
  const [title, ...lines] = prompt.trim().split('\n')
  const heading = headline(title)
  const blocks = doc.pages[0].elements
    .filter((e) => e.type === 'text' && !e.locked && e.visible)
    .sort((a, b) => b.fontSize - a.fontSize)
  for (const [i, text] of [heading, lines.join(' ')].entries()) {
    const block = blocks[i]
    if (!block || !text) continue
    const old = block.text
    block.text = text
    fit(block, old)
  }
  doc.name = heading.slice(0, 150)
  return doc
}
export function compose(prompt, style = {}) {
  const [first, ...rest] = prompt.trim().split('\n')
  const title = (style.title || headline(first)).slice(0, 110)
  const subtitle = (style.subtitle || rest.join(' ')).slice(0, 220)
  const dark = /dunkel|nacht|dark|schwarz|\b(?:black|night)\b/i.test(prompt)
  const bg = dark ? '#151527' : '#f6f3eb',
    ink = dark ? '#f9f6f2' : '#141620'
  const accent =
    (/^#[a-f0-9]{6}$/i.test(style.accent) && style.accent) ||
    prompt.match(/#[a-f0-9]{6}/i)?.[0] ||
    (/^#[a-f0-9]{6}$/i.test(style.color)
      ? style.color
      : /rot|\bred\b/i.test(prompt)
        ? '#f04436'
        : /grün|\bgreen\b/i.test(prompt)
          ? '#00986f'
          : /blau|\bblue\b/i.test(prompt)
            ? '#2864fa'
            : '#8352fa')
  const format =
    style.format ||
    (/präsentation|folie|slide|\bpresentation\b/i.test(prompt)
      ? 'slide'
      : /story/i.test(prompt)
        ? 'story'
        : /quadrat|\bsquare\b/i.test(prompt)
          ? 'square'
          : 'portrait')
  const width = format === 'slide' ? 1600 : 1080
  const height = format === 'slide' ? 900 : format === 'story' ? 1920 : format === 'square' ? 1080 : 1350
  const add = (element) => ({ op: 'add', page: 'p1', element })
  const size = Math.round(Math.min(width * 0.145, (width * 2.35) / Math.max(1, title.length)))
  const x = width * 0.07
  const closest = recommend(prompt)[0].pages[0].elements
  const round = closest.some((e) => ['ellipse', 'sculpture'].includes(e.type))
  const heading = closest.filter((e) => e.type === 'text').sort((a, b) => b.fontSize - a.fontSize)[0]
  const family = heading?.fontFamily || 'Inter'
  return {
    v: 1,
    title,
    start: { width, height },
    ops: [
      { op: 'page', id: 'p1', background: bg },
      add({
        type: 'shape',
        shape: round ? 'ellipse' : 'rect',
        radius: 48,
        x,
        y: height * 0.065,
        w: width * 0.86,
        h: height * 0.38,
        fill: accent,
      }),
      ...[0, 1, 2].map((i) =>
        add({
          type: 'shape',
          shape: 'ellipse',
          x: width * (0.23 + 0.14 * i),
          y: height * 0.11,
          w: width * 0.26,
          h: height * 0.29,
          fill: i === 1 ? bg : ink,
          opacity: 0.9,
        }),
      ),
      add({
        type: 'text',
        x,
        y: height * 0.5,
        w: width * 0.86,
        h: height * 0.28,
        text: title,
        fontFamily: family,
        fontSize: Math.max(18, Math.min(size, height * 0.128)),
        fontWeight: 800,
        color: ink,
        lineHeight: 1.04,
      }),
      add({ type: 'line', x, y: height * 0.81, w: width * 0.86, color: accent, width: 5 }),
      ...(subtitle
        ? [
            add({
              type: 'text',
              x,
              y: height * 0.84,
              w: width * 0.86,
              h: height * 0.14,
              text: subtitle,
              fontFamily: 'Inter',
              fontSize: Math.max(16, Math.min(height * 0.036, (width * 3.2) / subtitle.length)),
              color: ink,
            }),
          ]
        : []),
    ],
  }
}
export const example = {
  v: 1,
  title: 'Studio',
  start: { width: 1080, height: 1080 },
  ops: [
    { op: 'page', id: 'p1', background: '#28204b' },
    {
      op: 'add',
      page: 'p1',
      element: { type: 'shape', shape: 'ellipse', x: 135, y: 135, w: 810, h: 810, fill: '#7654fa' },
    },
    {
      op: 'add',
      page: 'p1',
      element: {
        type: 'text',
        text: 'Studio',
        align: 'center',
        x: 40,
        y: 406,
        w: 1000,
        h: 260,
        fontSize: 205,
        fontWeight: 700,
        color: '#ffffff',
      },
    },
  ],
}
