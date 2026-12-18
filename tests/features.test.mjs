import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
const result = await build({
  alias: { '@/lib': process.cwd() + '/src/canvix' },
  stdin: {
    contents: ['business.js', 'drafts.js', 'graphics.js', 'model.js', 'canvix/types.ts']
      .map((name) => "export * from './src/" + name + "'")
      .join('\n'),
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

test('image, token and named fields fill every duplicate across pages', () => {
  const d = api.blank(640, 360)
  const url = 'data:image/png;base64,AAAA'
  const p = d.pages[0]
  p.elements.push(
    api.createTextElement({ text: 'Hallo {{name}}' }),
    api.createTextElement({ fieldName: 'name' }),
    api.createImageElement(url, 10, 10, { fieldName: 'logo' }),
  )
  d.pages.push(api.copyPage(p))
  const file = { src: 'data:image/png;base64,BBBB', width: 20, height: 30 }
  const csv = 'name;logo\r\n"Lisa; M.";neu.png\r\nWolf;neu.png'
  const out = api.series(d, csv, new Map([['neu.png', file]]))
  assert.equal(out.pages.length, 4)
  assert.equal(out.pages[1].elements[0].text, 'Hallo Lisa; M.')
  assert.equal(out.pages[3].elements[1].text, 'Wolf')
  assert.equal(out.pages[2].elements[2].src, file.src)
  assert.equal(JSON.parse(api.serialize(out)).images.length, 1)
  assert.equal(p.elements[2].src, url)
  assert.throws(() => api.series(d, csv))
  assert.throws(() => api.series(d, 'name\nLea'))
})
test('mask preserves a light area enclosed by a dark subject', () => {
  const rgba = new Uint8ClampedArray(5 * 5 * 4).fill(255)
  for (const i of [6, 7, 8, 11, 13, 16, 17, 18]) rgba.fill(0, i * 4, i * 4 + 3)
  api.removeMatte(rgba, 5, 5, 20)
  assert.equal(rgba[3], 0)
  assert.equal(rgba[12 * 4 + 3], 255)
  assert.equal(rgba[6 * 4 + 3], 255)
})
test('brand assignment preserves extremes and undo isolates nested table and chart data', () => {
  const d = api.blank(1024, 768)
  const elements = d.pages[0].elements
  elements.push(
    api.dataElement('table', d, 'Name;Wert\nA;12', null, '#111111'),
    api.dataElement('chart', d, 'Name;Wert\nA;3,5\nB;5', 'bar', '#8855cc'),
  )
  assert.equal(elements[1].series[0].values[0], 3.5)
  const h = new api.History(d)
  h.record()
  api.applyBrand(d, { name: 'Test', font: 'Inter', colors: ['#cccccc', '#000000', '#ff6600', '#ffffff'] })
  assert.equal(reopen(d).pages[0].elements[0].headerFill, '#000000')
  elements[1].series[0].values[0] = 100
  h.travel()
  assert.equal(h.page.elements[0].cells[0].fill, '#111111')
  assert.equal(h.page.elements[1].series[0].values[0], 3.5)
  assert.throws(() => api.dataElement('chart', d, 'A;B\nC;xyz', 'bar', '#cccccc'))
})
test('design check locates and corrects low contrast on plain backgrounds', () => {
  const d = api.blank(600, 600)
  const e = api.createTextElement({ text: 'Test', fill: '#ffffff' })
  d.pages[0].elements.push(e)
  const [issue] = api.checkDesign(d)
  assert.equal(issue.id, e.id)
  Object.assign(e, issue.fix)
  assert.equal(api.checkDesign(d).length, 0)
})
test('design check fixes only visible, affected text styles and preserves overlapping styles', () => {
  const d = api.blank(1000, 600)
  const e = api.createTextElement({ text: 'Abc', fill: '#ffffff', fontSize: 5 })
  const hidden = { start: 0, end: 1, fill: '#ffffff', fontSize: 2, bold: true, italic: false }
  const tiny = { ...hidden, fontSize: 7, fill: '#dddddd', underline: true, italic: true }
  const clear = { ...hidden, start: 1, end: 3, fontSize: 32, fill: '#112233', fontFamily: 'Inter' }
  e.runs = structuredClone([hidden, tiny, clear])
  d.pages[0].elements.push(e)
  const issues = api.checkDesign(d)
  assert.equal(issues.length, 2)
  api.applyDesignFix(e, issues.find((i) => i.fix.fill))
  assert.deepEqual(e.runs, [hidden, { ...tiny, fill: '#000000' }, clear])
  assert.equal(api.checkDesign(d).length, 1)
  api.applyDesignFix(e, issues.find((i) => i.fix.fontSize))
  assert.deepEqual(e.runs, [hidden, { ...tiny, fontSize: 12, fill: '#000000' }, clear])
  assert.equal(e.fontSize, 5)
  assert.equal(e.fill, '#ffffff')
  assert.deepEqual(api.checkDesign(d), [])
})
test('design check repairs inherited sizes, respects locks and keeps explicit run properties', () => {
  const d = api.blank(1000, 600)
  const e = api.createTextElement({ text: 'Ab', fill: '#ffffff', fontSize: 5 })
  e.runs = [{ start: 1, end: 2, fill: '#ffffff', bold: true, italic: false }]
  d.pages[0].elements.push(e)
  const fixes = api.checkDesign(d)
  const before = structuredClone(e)
  e.locked = true
  for (const issue of fixes) api.applyDesignFix(e, issue)
  assert.ok(api.checkDesign(d).every((i) => !i.fix))
  e.locked = false
  assert.deepEqual(e, before)
  for (const issue of fixes) api.applyDesignFix(e, issue)
  assert.equal(e.fontSize, 12)
  assert.equal(e.fill, '#000000')
  assert.deepEqual(e.runs, [{ ...before.runs[0], fill: '#000000' }])
  assert.deepEqual(api.checkDesign(d), [])
})
test('explicit format and accent override automatic keyword detection', () => {
  const draft = api.compose('Meine Story #112233', { format: 'square', accent: '#00986f' })
  const d = api.fromDraft(draft)
  assert.deepEqual([d.width, d.height], [1080, 1080])
  assert.equal(d.pages[0].elements[0].fill, '#00986f')
})
test('English and German local draft instructions produce the same title, color and format', () => {
  for (const prompt of ['NOVA in blue as a square', 'NOVA in Blau als Quadrat']) {
    const d = api.fromDraft(api.compose(prompt))
    assert.deepEqual([d.width, d.height], [1080, 1080])
    assert.equal(d.pages[0].elements[0].fill, '#2864fa')
    assert.equal(d.pages[0].elements[4].text, 'NOVA')
  }
})
test('draft replay, text editing, page notes and rejected remote assets', () => {
  const draft = api.compose('„NOVA“ als Story in Blau\nBerlin')
  draft.ops.push({ op: 'set_text', id: 'n5', text: 'FEST' }, { op: 'page', id: 'p1', notes: 'Moderation' })
  const d = api.fromDraft(draft)
  assert.equal(d.height, 1920)
  assert.equal(d.pages[0].elements[4].text, 'FEST')
  assert.equal(d.pages[0].notes, 'Moderation')
  draft.ops.push({
    op: 'add',
    page: 'p1',
    element: { type: 'image', url: 'https://example.com/image.jpg' },
  })
  assert.throws(() => api.fromDraft(draft))
})
test('media projects reject remote sources, invalid trims and guide positions', () => {
  const d = api.blank(600, 600)
  const e = {
    ...api.createShapeElement('rect'),
    type: 'audio',
    volume: 1,
    duration: 3,
    trimStart: 0,
    trimEnd: 3,
    src: 'data:audio/wav;base64,AAAA',
  }
  d.pages[0].elements.push(e)
  assert.equal(reopen(d).pages[0].elements[0].type, 'audio')
  e.trimEnd = 0
  assert.throws(() => reopen(d))
  e.trimEnd = 3
  e.src = 'https://example.org/song.wav'
  assert.throws(() => reopen(d))
  d.pages[0].elements = []
  d.layout = { rulers: true, grid: true, snap: false, spacing: 0, x: [], y: [] }
  assert.throws(() => reopen(d))
})
test('MCP stdio initializes, lists all tools and returns validated drafts and projects', async (t) => {
  const client = new Client({ name: 'cdesign-test', version: '1.0' })
  const transport = new StdioClientTransport({ command: process.execPath, args: ['scripts/mcp.mjs'] })
  await client.connect(transport)
  t.after(() => client.close())
  assert.equal((await client.listTools()).tools.length, 9)
  const call = async (name, args) => {
    const res = await client.callTool({ name, arguments: args })
    assert.ok(!res.isError, res.content[0].text.slice(0, 200))
    return JSON.parse(res.content[0].text)
  }
  const templates = await call('search_templates', { query: 'certificate excellence' })
  assert.ok(templates.some((t) => t.slug === 'certificate-excellence'))
  const { project } = await call('fill_template', {
    slug: 'certificate-excellence',
    fields: { recipient_name: 'Zoë' },
  })
  assert.ok(JSON.stringify(api.parseProject(JSON.stringify(project))).includes('Zoë'))
  const details = await call('inspect_project', { project })
  const first = details.pages[0].elements.find((e) => e.type === 'text' && !e.locked)
  const updated = await call('edit_project', {
    project,
    changes: [{ page: 0, id: first.id, set: { text: 'Test 3.0' } }],
  })
  assert.ok(JSON.stringify(updated.project).includes('Test 3.0'))
  assert.deepEqual((await call('undo_project', { undo: updated.undo })).project, project)
  if (process.env.MCP_RENDER) {
    const res = await client.callTool({ name: 'preview_project', arguments: { project, page: 0 } })
    assert.equal(res.content[0].type, 'image', res.content[0].text)
    assert.equal(Buffer.from(res.content[0].data, 'base64').subarray(1, 4).toString(), 'PNG')
    const ppt = await call('export_project', { project, page: 0, type: 'pptx' })
    assert.equal(Buffer.from(ppt.data, 'base64').subarray(0, 2).toString(), 'PK')
  }
  const { draft, url } = await call('design', { prompt: 'NOVA\nBerlin' })
  assert.deepEqual(JSON.parse(decodeURIComponent(new URL(url).hash.slice(7))), draft)
  const reviewed = await call('review_draft', { draft })
  assert.equal(reviewed.pages, 1)
})
