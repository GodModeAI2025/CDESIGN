import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
const js = await build({
  alias: { '@/lib': process.cwd() + '/src/canvix' },
  stdin: {
    contents: [
      'business.js',
      'model.js',
      'canvix/types.ts',
      'layout.js',
      'text-edit.js',
      'designs.js',
      'pdf-links.js',
    ]
      .map((n) => "export * from './src/" + n + "'")
      .join('\n'),
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'esm',
  write: false,
})
const api = await import(
  'data:text/javascript;base64,' + Buffer.from(js.outputFiles[0].contents).toString('base64')
)
const style = { fill: '#882211', bold: true, italic: false }
test('CSV preserves complete text ranges, trailing styles and the source', () => {
  const doc = api.blank(640, 480),
    e = api.createTextElement({
      text: 'Hallo {{name}} am See',
      runs: [
        { start: 6, end: 14, ...style },
        { start: 18, end: 21, ...style },
      ],
    })
  doc.pages[0].elements.push(e)
  const out = api.series(doc, 'name\nEva\nAlexandria')
  for (const [i, name] of ['Eva', 'Alexandria'].entries()) {
    const item = out.pages[i].elements[0]
    assert.deepEqual(
      item.runs.map((r) => item.text.slice(r.start, r.end)),
      [name, 'See'],
    )
  }
  assert.equal(e.text, 'Hallo {{name}} am See')
})
test('concurrent moves merge, competing values need a decision', async () => {
  const { merge } = await import('../src/merge.js')
  const base = {
    pages: [
      {
        id: 'p',
        elements: [
          { id: 'a', x: 0, y: 0 },
          { id: 'b', x: 0 },
        ],
      },
    ],
  }
  const mine = structuredClone(base),
    theirs = structuredClone(base)
  mine.pages[0].elements[0].x++
  theirs.pages[0].elements[1].x++
  theirs.pages[0].elements[0].y++
  const result = merge(base, mine, theirs)
  assert.equal(result.conflicts.length, 0)
  assert.deepEqual(result.doc.pages[0].elements, [
    { id: 'a', x: 1, y: 1 },
    { id: 'b', x: 1 },
  ])
  theirs.pages[0].elements[0].x = 7
  assert.equal(merge(base, mine, theirs).conflicts.length, 1)
  assert.equal(merge(base, mine, theirs, ['theirs']).doc.pages[0].elements[0].x, 7)
})

test('all catalog designs have independent, valid story, square and slide copies', () => {
  let n = 0
  for (const entry of api.library) {
    const original = api.instantiate(entry),
      before = api.serialize(original)
    for (const [, w, h] of api.targets) {
      const adjusted = api.adapt(original, w, h)
      const design = api.parseProject(api.serialize(adjusted))
      assert.deepEqual([design.width, design.height], [w, h])
      assert.equal(design.pages.length, original.pages.length)
      assert.notEqual(adjusted.pages[0].elements[0], original.pages[0].elements[0])
      n++
    }
    assert.equal(api.serialize(original), before)
  }
  assert.equal(n, 1122)
})
test('concurrent insertions, deletion versus edit and comments retain identities', async () => {
  const { merge } = await import('../src/merge.js')
  const base = {
    pages: [
      {
        id: 'p',
        elements: [
          { id: 'a', text: 'Hi' },
          { id: 'b', x: 10 },
        ],
      },
    ],
  }
  const a = structuredClone(base),
    b = structuredClone(base)
  a.pages[0].elements.shift()
  b.pages[0].elements[0].text = 'Neu'
  a.pages[0].elements.push({ id: 'c' })
  b.pages[0].elements.push({ id: 'd' })
  a.comments = [{ id: '1' }]
  b.comments = [{ id: '2' }]
  const { doc, conflicts } = merge(base, a, b, ['theirs'])
  assert.equal(conflicts.length, 1)
  assert.equal(doc.pages[0].elements[0].text, 'Neu')
  assert.deepEqual(doc.pages[0].elements.map((x) => x.id).sort(), ['a', 'b', 'c', 'd'])
  assert.equal(doc.comments.length, 2)
  assert.equal(
    merge(base, a, b).doc.pages[0].elements.some((e) => e.id === 'a'),
    false,
  )
})
test('rich text moves with edits and repeated Unicode CSV fields', () => {
  const d = api.blank(640, 480),
    e = api.createTextElement({
      text: '{{name}} – {{name}}',
      runs: [
        { start: 0, end: 8, ...style },
        { start: 11, end: 19, ...style },
      ],
    })
  d.pages[0].elements.push(e)
  const out = api.series(d, 'name\n🪐 Astrid').pages[0].elements[0]
  assert.deepEqual(
    out.runs.map((r) => out.text.slice(r.start, r.end)),
    ['🪐 Astrid', '🪐 Astrid'],
  )
  api.updateText(out, 'Hallo ' + out.text + '!')
  assert.deepEqual(
    out.runs.map((r) => out.text.slice(r.start, r.end)),
    ['🪐 Astrid', '🪐 Astrid'],
  )
  api.updateText(out, '')
  assert.equal(out.runs, undefined)
})
test('PDF annotations use visible bounds only and refuse non-web destinations', () => {
  const d = api.blank(640, 480),
    e = api.createTextElement({ x: 10, y: 15, width: 50, height: 25, link: 'https://example.org/a(b)' })
  d.pages[0].elements.push(e)
  const render = () => api.annotations(d.pages[0], d, 640, 480)
  assert.ok(render().includes('/Rect [10 440 60 465]'))
  e.visible = false
  assert.equal(render(), '')
  e.visible = true
  for (const url of [
    'javascript:alert(1)',
    'file:///tmp',
    'https://user:pw@example.org',
    'data:text/html,test',
  ]) {
    e.link = url
    assert.equal(render(), '')
    assert.throws(() => api.parseProject(api.serialize(d)))
  }
})
test('format transfer keeps geometry and content and respects locked targets', () => {
  const source = api.createTextElement({ fill: '#123456', bold: true, fontSize: 47 })
  const target = api.createTextElement({ text: 'Weiter', x: 12, locked: true })
  assert.equal(api.transferStyle(source, target), false)
  target.locked = false
  api.transferStyle(source, target)
  assert.deepEqual(
    [target.fill, target.bold, target.fontSize, target.text, target.x],
    ['#123456', true, 47, 'Weiter', 12],
  )
})
