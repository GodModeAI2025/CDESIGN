import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import { makeServer } from '../scripts/server.mjs'
import { once } from 'node:events'

const api = await build({
  stdin: {
    contents: `
 export * from './src/designs.js'
 export * from './src/model.js'
 export * from './src/canvix/templates/index.ts'
 export * from './src/canvix/editor-utils.ts'
 export * from './src/canvix/types.ts'
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'esm',
  write: false,
})
const {
  library,
  instantiate,
  History,
  resizeDoc,
  parseProject,
  serialize,
  copyPage,
  TEMPLATES,
  BASE_TEMPLATES,
  computeSnap,
  createImageElement,
  createShapeElement,
  createStrokeElement,
} = await import(
  'data:text/javascript;base64,' + Buffer.from(api.outputFiles[0].contents).toString('base64')
)
const sample = () => instantiate(library[0])
test('Canvix originals, variants and local designs have unique slugs', () => {
  assert.equal(BASE_TEMPLATES.length, 122)
  assert.equal(TEMPLATES.length, 366)
  assert.equal(library.length, 374)
  assert.equal(new Set(library.map((t) => t.slug)).size, 374)
})
test('every page and element survives a project file round trip', () => {
  let pages = 0,
    elements = 0
  for (const t of library) {
    const doc = instantiate(t)
    try {
      const json = serialize(doc)
      assert.deepEqual(parseProject(json), JSON.parse(json).design)
    } catch (error) {
      throw new Error(t.slug + ' · ' + error.message)
    }
    pages += doc.pages.length
    elements += doc.pages.reduce((n, p) => n + p.elements.length, 0)
  }
  console.log({ pages, elements })
})
test('all fonts used by all variants are present in the offline file', async () => {
  const html = await readFile('index.html', 'utf8')
  const fonts = new Set(
    library.flatMap((t) => t.pages.flatMap((p) => p.elements.map((e) => e.fontFamily).filter(Boolean))),
  )
  assert.equal(fonts.size, 52)
  for (const f of fonts) assert.ok(html.includes('@font-face{font-family:"' + f + '"'), f)
  assert.ok(html.includes('Copyright (c) 2026 Ashiq Hussain Mir'))
  assert.ok(!/<script[^>]+src=/i.test(html))
})
test('smart fields leave the source template unchanged', () => {
  const t = library.find((t) => t.slug === 'certificate-excellence')
  assert.ok(serialize(instantiate(t, { recipient_name: 'Zoë & Mika' })).includes('Zoë & Mika'))
  assert.ok(JSON.stringify(t).includes('{{recipient_name}}'))
})
test('undo batches live edits, restores page selection and branches', () => {
  const h = new History(sample())
  const initial = h.doc.name
  h.record('name')
  h.doc.name = 'A'
  h.record('name')
  h.doc.name = 'Ab'
  assert.equal(h.past.length, 1)
  h.record()
  h.doc.pages.push(copyPage(h.page))
  h.index = 1
  assert.notEqual(h.doc.pages[0].elements[0].id, h.page.elements[0].id)
  h.travel()
  assert.equal(h.index, 0)
  assert.equal(h.doc.name, 'Ab')
  h.travel()
  assert.equal(h.doc.name, initial)
  h.travel(true)
  assert.equal(h.doc.name, 'Ab')
  h.record()
  assert.equal(h.travel(true), false)
})
test('proportional resizing centers the original layout across pages', () => {
  const doc = sample(),
    text = doc.pages[0].elements[1],
    x = text.x,
    y = text.y
  doc.pages.push(copyPage(doc.pages[0]))
  resizeDoc(doc, 1080, 675, true)
  assert.equal(text.x, x / 2 + 270)
  assert.equal(text.y, y / 2)
  assert.equal(doc.pages[1].elements[1].fontSize, text.fontSize)
})
test('drag snapping offers center lines', () => {
  const snap = computeSnap({ x: 47, y: 45, width: 10, height: 10, rotation: 0 }, [], {
    width: 100,
    height: 100,
  })
  assert.equal(snap.dx, -2)
  assert.equal(snap.guides.length, 2)
})
test('reject invalid dimensions, unexpected nodes and remote image references', () => {
  for (const edit of [
    (d) => (d.width = 0),
    (d) => (d.pages = []),
    (d) => (d.pages[0].elements[0].type = 'plugin'),
    (d) => (d.pages[0].elements[0].rotation = '10" onclick="alert(1)'),
    (d) => (d.pages[0].elements[4].palette = 'bad'),
    (d) => d.pages[0].elements.push(createImageElement('https://invalid.example/a.png', 5, 5)),
  ]) {
    const d = sample()
    edit(d)
    assert.throws(() => parseProject(serialize(d)), Error)
  }
})
test('image, freehand and polygon can be reopened', () => {
  const d = sample()
  d.pages[0].elements.push(
    createImageElement('data:image/png;base64,AAAA', 3, 4),
    createShapeElement('polygon'),
    createStrokeElement({ points: [1, 2, 3, 6] }),
  )
  assert.equal(parseProject(serialize(d)).pages[0].elements.length, 12)
})
test('local server serves only the standalone document', async (t) => {
  const server = makeServer().listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  const html = await readFile('index.html', 'utf8')
  assert.equal(await (await fetch(url)).text(), html)
  assert.equal((await fetch(url + '/index.html', { method: 'HEAD' })).status, 200)
  assert.equal((await fetch(url + '/.git/config')).status, 404)
  assert.equal((await fetch(url + '/src/app.js')).status, 404)
  assert.equal((await fetch(url, { method: 'POST' })).status, 405)
})
test('undo snapshots isolate gradient and drawing edits', () => {
  const h = new History(sample())
  const line = createStrokeElement({ points: [1, 2, 3, 6] })
  h.page.elements.push(line)
  const star = h.page.elements[0]
  star.fillGradient = { type: 'linear', from: '#00ff00', to: '#ffffff', angle: 15 }
  h.record()
  star.fillGradient.angle = 42
  line.points[0] = 10
  h.travel()
  assert.equal(h.page.elements[0].fillGradient.angle, 15)
  assert.equal(h.page.elements.at(-1).points[0], 1)
})
test('duplicate pages share one image in the project file', () => {
  const doc = sample()
  const src = 'data:image/png;base64,AAAA'
  doc.pages[0].elements.push(createImageElement(src, 3, 4))
  doc.pages.push(copyPage(doc.pages[0]))
  const json = serialize(doc)
  assert.deepEqual(JSON.parse(json).images, [src])
  assert.equal(parseProject(json).pages[1].elements.at(-1).src, src)
  const bad = JSON.parse(json)
  bad.design.pages[0].elements.at(-1).src = 1000
  assert.throws(() => parseProject(JSON.stringify(bad)))
})
