import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { build } from 'esbuild'
import { generate, companion } from '../scripts/companion.mjs'

const result = await build({
  stdin: {
    contents:
      "export * from './src/ops.js';export * from './src/model.js';export * from './src/canvix/types.ts';export * from './src/business.js'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: 'esm',
  write: false,
})
const api = await import(
  'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64')
)
const reopen = (doc) => api.parseProject(api.serialize(doc))
test('v3 metadata survives round-trip, inputs reject external fonts, invalid blends and forged plugins', () => {
  const d = api.blank(640, 480),
    p = d.pages[0],
    text = api.createTextElement({
      text: 'Test',
      runs: [{ start: 0, end: 2, fill: '#221155', bold: true, italic: false }],
      blend: 'multiply',
    })
  p.elements.push(text)
  p.label = 'Hallo'
  p.hidden = true
  assert.throws(() => api.visibleDoc(d))
  assert.deepEqual(reopen(d).pages[0].elements[0].runs, text.runs)
  text.blend = 'url(invalid)'
  assert.throws(() => reopen(d))
  delete text.blend
  assert.throws(() => reopen({ ...d, fonts: [{ family: 'Local Demo', src: 'https://invalid' }] }))
  assert.throws(() => reopen({ ...d, comments: [{ message: 'a' }] }))
  assert.throws(() =>
    api.readPlugin({
      format: 'CDESIGN-plugin',
      version: 1,
      name: 'X',
      steps: [{ op: 'script', key: 'fill', value: 'x' }],
    }),
  )
  const plug = {
    format: 'CDESIGN-plugin',
    version: 1,
    name: 'X',
    steps: [{ op: 'replace', key: 'text', find: 'Test', value: 'A' }],
  }
  assert.equal(api.runPlugin(d, plug, [], 0).pages[0].elements[0].text, 'A')
  assert.equal(text.text, 'Test')
  text.locked = true
  assert.throws(() => api.runPlugin(d, plug, [], 0))
})
test('new chart types serialize and preserve numeric pairs, stacked values and chart bounds', () => {
  const d = api.blank(640, 480)
  for (const kind of ['area', 'stack', 'scatter', 'pie', 'progress'])
    d.pages[0].elements.push(api.dataElement('chart', d, 'X;Y\n5;3\n10;8', kind, '#115588'))
  const items = reopen(d).pages[0].elements
  assert.equal(items[1].barMode, 'stack')
  assert.equal(items[2].kind, 'scatter')
  assert.throws(() => api.dataElement('chart', d, 'X;Y\nA;B', 'scatter', '#551133'))
  assert.throws(() => api.dataElement('chart', d, 'X;Y\nA;125', 'progress', '#551133'))
})
test('companion requires an allowed origin and session code before handling an instruction', async (t) => {
  let requests = 0
  const server = companion('fixture', async (mode, input) => {
    requests++
    return { text: input }
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const call = (origin, token) =>
    fetch('http://127.0.0.1:' + server.address().port + '/v3', {
      method: 'POST',
      headers: { Origin: origin, 'X-CDESIGN': token },
      body: JSON.stringify({ mode: 'text', input: 'sample' }),
    })
  assert.equal((await call('https://invalid.example', 'fixture')).status, 403)
  assert.equal((await call('https://godmodeai2025.github.io', 'other')).status, 403)
  assert.equal(requests, 0)
  assert.deepEqual(await (await call('https://godmodeai2025.github.io', 'fixture')).json(), {
    text: 'sample',
  })
  assert.equal(requests, 1)
})
test('offline Gemini response fixtures parse text, image and video without network requests', async () => {
  for (const type of ['text', 'image', 'video']) {
    const data = {
      type,
      text: 'result',
      mime_type: type === 'image' ? 'image/png' : 'video/mp4',
      data: 'AA==',
    }
    const r = await generate(
      type,
      'demo',
      async (url, params) => {
        assert.equal(new URL(url).hostname, 'generativelanguage.googleapis.com')
        assert.equal(JSON.parse(params.body).input, 'demo')
        return Response.json({ steps: [{ type: 'model_output', content: [data] }] })
      },
      { GEMINI_API_KEY: 'fixture' },
    )
    assert.equal(type === 'text' ? r.text : r.data, type === 'text' ? 'result' : 'AA==')
  }
})
