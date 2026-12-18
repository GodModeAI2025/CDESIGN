import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { textLayout } from '../src/text-layout.js'
const measure = (text, style) =>
  [...text].length * style.fontSize * (style.fontStyle.includes('bold') ? 0.7 : 0.5)
const layout = (patch) =>
  textLayout(
    {
      text: 'Eva',
      width: 150,
      height: 48,
      lineHeight: 1.2,
      fontFamily: 'Inter',
      fontSize: 40,
      autoFit: true,
      ...patch,
    },
    measure,
  )

test('fit is derived from the current text and rectangle, not from a previously reduced size', () => {
  const text = 'Alexandria'
  const e = { text }
  assert.equal(layout(e).fontSize, 30)
  assert.equal(layout({ ...e, width: 100 }).fontSize, 20)
  assert.equal(layout({ ...e, height: 24 }).fontSize, 20)
  assert.equal(layout({ ...e, width: 300 }).fontSize, 40)
  assert.equal(layout({ ...e, text: 'Eva' }).fontSize, 40)
  assert.deepEqual(e, { text })
})

test('list markers hang outside wrapped text, blank paragraphs do not consume a number', () => {
  const text = 'eins zwei drei\n\nvier'
  const sample = layout({ text, autoFit: false, listStyle: 'number', width: 175 })
  assert.deepEqual(
    sample.rows.map((r) => r.marker),
    ['1.', '', '', '', '2.'],
  )
  assert.deepEqual(
    sample.rows.map((r) => text.slice(r.start, r.end)),
    ['eins', 'zwei', 'drei', '', 'vier'],
  )
  const x = sample.rows[0].parts[1].x
  assert.ok(x > 0)
  assert.equal(sample.rows[1].parts[0].x, x)
  assert.equal(sample.rows[4].parts[1].x, x)
  const indented = layout({ text: '     eins', listStyle: 'number', width: 150 })
  assert.equal(indented.rows[0].parts[1].text, 'eins')
  assert.equal(indented.rows[0].start, 5)
  assert.equal(indented.fontSize, 40)
  const bullets = layout({ text, listStyle: 'bullet', maxLines: 4 })
  assert.deepEqual(
    bullets.rows.filter((r) => r.marker).map((r) => r.marker),
    ['•', '•'],
  )
  assert.ok(bullets.rows.length <= 4)
  assert.ok(bullets.rows.every((r) => r.width <= 150.01))
  assert.ok(bullets.height <= 48.5)
})

test('rich text metrics and letter spacing shrink together without mutating ranges', () => {
  const text = 'Hallo Ada Lovelace'
  const runs = [
    { start: 6, end: 9, fill: '#ec1177', bold: true, italic: true, fontFamily: 'Lora', fontSize: 60 },
  ]
  const sample = layout({ text, runs, letterSpacing: 2 })
  assert.equal(sample.rows.length, 1)
  const emphasis = sample.rows[0].parts[1]
  assert.equal(emphasis.text, 'Ada')
  assert.equal(emphasis.style.fontFamily, 'Lora')
  assert.equal(emphasis.style.fontStyle, 'bold italic')
  assert.equal(emphasis.style.fontSize, 60 * (sample.fontSize / 40))
  assert.equal(emphasis.style.letterSpacing, 2 * (sample.fontSize / 40))
  assert.equal(runs[0].fontSize, 60)
  assert.equal(sample.overflow, false)
})

test('hard line breaks and unfit content are reported, never dropped', () => {
  const sample = layout({ text: 'A\nB\nC', maxLines: 1 })
  assert.equal(sample.extraBreaks, true)
  assert.equal(sample.rows.length, 3)
  const narrow = layout({ text: 'a🧑‍🎨b', width: 1, height: 1 })
  assert.equal(narrow.overflow, true)
  assert.equal(narrow.fontSize, 1)
  assert.deepEqual(
    narrow.rows.map((r) => r.parts[0].text),
    ['a', '🧑‍🎨', 'b'],
  )
})

test('project input validates list style, fitting and line limit and reads projects without them', async () => {
  const result = await build({
    alias: { '@/lib': process.cwd() + '/src/canvix' },
    stdin: {
      contents: "export * from './src/model.js'; export {createTextElement} from './src/canvix/types.ts'",
      resolveDir: process.cwd(),
    },
    bundle: true,
    format: 'esm',
    write: false,
  })
  const api = await import(
    'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64')
  )
  const doc = api.blank(640, 480),
    e = api.createTextElement({ text: 'Hi' })
  doc.pages[0].elements.push(e)
  const read = () => api.parseProject(api.serialize(doc)).pages[0].elements[0]
  assert.equal(read().autoFit, undefined)
  Object.assign(e, { autoFit: true, maxLines: 3, listStyle: 'bullet' })
  const saved = read()
  assert.deepEqual([saved.autoFit, saved.maxLines, saved.listStyle], [true, 3, 'bullet'])
  for (const [key, value] of [
    ['autoFit', 1],
    ['maxLines', 0],
    ['maxLines', 1.2],
    ['maxLines', 101],
    ['listStyle', 'script'],
    ['curve', 5],
  ]) {
    const was = e[key]
    e[key] = value
    assert.throws(read)
    e[key] = was
  }
})
