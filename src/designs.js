import {
  createShapeElement as shape,
  createTextElement,
  createLineElement,
  createPage,
} from './canvix/types.ts'
import { TEMPLATES } from './canvix/templates/index.ts'
import { fillTemplateFields } from './canvix/templates/fields.ts'

const black = '#191823',
  paper = '#f9f7f1'
const tx = (text, x, y, width, fontSize, options = {}) =>
  createTextElement({
    x,
    y,
    width,
    height: fontSize * 1.1,
    text,
    fontFamily: 'Inter',
    fontSize,
    letterSpacing: -0.04 * fontSize,
    fill: black,
    align: 'left',
    bold: true,
    lineHeight: 1,
    ...options,
  })
const image3d = (kind, x, y, width, height, options = {}) => ({
  ...shape('rect', { x, y, width, height }),
  type: 'sculpture',
  kind,
  tilt: 22,
  turn: 5,
  roll: 12,
  palette: 'Prisma',
  finish: 'Rillen',
  ...options,
})
export function newSculpture(kind, size) {
  return image3d(kind, 0, 0, size, size, { tilt: kind === 'ring' ? 52 : 20 })
}
function poster(slug, name, color, elements, category = 'print', height = 1350) {
  return {
    slug,
    name,
    category,
    width: 1080,
    height,
    pages: [{ ...createPage({ type: 'solid', color }), elements }],
  }
}
const star = (x, y, size, fill, points = 14, ratio = 0.42) =>
  shape('star', { x, y, width: size, height: size, fill, numPoints: points, innerRatio: ratio })
const line = (x, y, width, stroke = black, strokeWidth = 3) =>
  createLineElement({ x, y, width, stroke, strokeWidth })
const rect = (x, y, width, height, fill, cornerRadius = 0) =>
  shape('rect', { x, y, width, height, fill, cornerRadius })
const dot = (x, y, size, fill) => shape('ellipse', { x, y, width: size, height: size, fill })
const arrow = (x, y, width, fill) =>
  shape('path', {
    x,
    y,
    width,
    height: width,
    fill,
    pathData: 'M 0 89 L 72 17 H 8 V 0 H 100 V 92 H 83 V 28 L 11 100 Z',
  })
const center = { align: 'center' },
  right = { align: 'right' }
const white = { fill: '#ffffff' }
const mono = { fontFamily: 'DM Mono', bold: false, letterSpacing: 1 }
const serif = { fontFamily: 'Playfair Display', bold: false }
export const originals = [
  poster('nova', 'NOVA – Designfestival', paper, [
    star(56, 51, 48, black, 12, 0.49),
    tx('Designfestival', 122, 57, 465, 37),
    tx('Berlin  2027', 584, 57, 439, 37, right),
    tx('NOVA', 15, 106, 1016, 346, { ...center, lineHeight: 0.8, letterSpacing: -25 }),
    image3d('knot', 9, 386, 1062, 762, { tilt: 32, turn: -16, roll: -25 }),
    line(57, 1173, 966),
    tx('18—20 JUN', 51, 1210, 512, 84, { letterSpacing: -6 }),
    tx('Kraftwerk Berlin\nAusstellung & Talks', 599, 1216, 323, 32, { lineHeight: 1.13 }),
    arrow(948, 1218, 75, black),
  ]),
  poster('bloom', 'Bloom', '#ffb9cf', [
    tx('BOTANICAL SHOW', 60, 68, 950, 36, { ...center, ...mono, letterSpacing: 9, fill: '#a6281a' }),
    tx('Bloom', 0, 114, 1080, 299, { ...center, ...serif, fill: '#b42b17', letterSpacing: -20 }),
    ...Array.from({ length: 10 }, (_, i) => {
      const a = (i * Math.PI) / 5
      return shape('ellipse', {
        width: 215,
        height: 527,
        x: 540 + 191 * Math.sin(a) - 107.5,
        y: 840 - 191 * Math.cos(a) - 263.5,
        fill: '#ec421d',
        rotation: i * 36,
      })
    }),
    dot(393, 694, 294, '#733530'),
    tx('12–14 MAI     •     PARIS', 0, 1260, 1080, 38, { ...center, ...mono, fill: '#a6281a' }),
  ]),
  poster('orbit', 'Orbit – Nachtprogramm', '#10121a', [
    tx('ORBIT', 40, 14, 1000, 330, { ...center, ...white, fontFamily: 'Archivo', letterSpacing: -25 }),
    image3d('ring', -72, 281, 1224, 734, { tilt: 52, roll: 30, palette: 'Lagune' }),
    tx('Electronic\nMusic Festival', 62, 1070, 700, 95, white),
    tx('08.08\n23:00', 690, 1087, 322, 81, { ...right, ...mono, fill: '#b6ff78' }),
  ]),
  poster('bloc', 'Bauhaus – Edition 04', '#f5eede', [
    rect(60, 60, 960, 900, '#20211e'),
    dot(60, 60, 600, '#ff5221'),
    rect(660, 60, 360, 600, '#3848ca'),
    dot(660, 60, 360, '#f9c937'),
    rect(60, 660, 600, 300, '#f9c937'),
    rect(360, 660, 300, 300, '#f5eede'),
    dot(690, 660, 300, '#ff5221'),
    tx('Bauhaus', 41, 961, 1030, 243, { letterSpacing: -16 }),
    tx('Archiv für Gestaltung', 60, 1233, 700, 44),
    tx('04 / 27', 686, 1233, 330, 44, right),
  ]),
  poster('muse', 'Muse – Kulturmagazin', '#37211d', [
    image3d('bloom', -295, 120, 1650, 1600, { palette: 'Lava', finish: 'Glanz', tilt: 58, roll: -9 }),
    tx('Muse', 0, 3, 1080, 364, { ...serif, ...white, ...center, letterSpacing: -20 }),
    tx('THE ART ISSUE', 58, 1212, 900, 54, { ...white, ...mono, letterSpacing: 7 }),
    arrow(944, 1204, 72, '#ffffff'),
  ]),
  poster(
    'move',
    'Move – Studio',
    '#ddfb48',
    [
      tx('STUDIO  /  24', 52, 48, 800, 41, mono),
      star(881, 53, 140, black, 9),
      ...[0, 1, 2].map((i) =>
        tx('Move', 27, 145 + 245 * i, 1026, 365, { ...center, letterSpacing: -29, italic: i === 1 }),
      ),
      line(55, 1000, 969),
      tx('Training im Park', 55, 1024, 776, 39),
      tx('09:30', 649, 1024, 375, 39, right),
    ],
    'social',
    1080,
  ),
  poster('flux', 'Flux – Edition 01', '#5f42e4', [
    tx('01', 63, 39, 300, 62, white),
    tx('FUTURE FORUM', 184, 55, 829, 42, { ...mono, ...right, ...white }),
    image3d('twist', -75, 144, 1230, 750, { palette: 'Bonbon', roll: 39, finish: 'Satin' }),
    tx('Flux', 25, 779, 1020, 499, { ...center, ...white, letterSpacing: -42 }),
    line(57, 1283, 966, '#ffffff'),
  ]),
  poster('sun', 'Sol – Open Air', '#ff9445', [
    tx('SOL', -1, 12, 1080, 465, { ...center, fill: '#632519', letterSpacing: -37 }),
    star(96, 404, 896, '#fff5b4', 16, 0.58),
    dot(369, 679, 342, '#ff6530'),
    tx('OPEN AIR', 0, 809, 1080, 66, { ...center, fill: '#632519' }),
  ]),
]
export const library = [...originals, ...TEMPLATES]
export const categories = {
  all: 'Alle',
  print: 'Print',
  social: 'Social Media',
  presentation: 'Präsentationen',
  document: 'Dokumente',
  logo: 'Logos',
  thumbnail: 'Thumbnails',
}
export function instantiate(template, fields) {
  const { slug, name, width, height, pages } = template
  const values = fields ?? Object.fromEntries((template.fields ?? []).map((f) => [f.key, f.example]))
  return {
    name,
    width,
    height,
    slug,
    pages: structuredClone(template.fields ? fillTemplateFields(pages, values) : pages),
  }
}
