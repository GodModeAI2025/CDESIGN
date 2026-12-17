import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const context = await browser.newContext({ viewport: { width: 1440, height: 920 } })
const p = await context.newPage()
const errors = []
p.setDefaultTimeout(12500)
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message.slice(0, 200))
})
p.on('console', (e) => {
  if (e.type() === 'error') {
    errors.push(e.text())
    console.error(e.text().slice(0, 200))
  }
})
p.on('request', (r) => {
  if (/^https?:/.test(r.url()) && r.resourceType() !== 'document') errors.push(r.url())
})
const a = (q) => p.locator(q).first(),
  btn = (k) => a('[data-act="' + k + '"]:visible').click(),
  field = (k) => a('#modal [name="' + k + '"]'),
  submit = () => a('#modal button[type=submit]').click(),
  close = () => p.keyboard.press('Escape')

const download = async (fn) => {
  const [f] = await Promise.all([p.waitForEvent('download', { timeout: 24000 }), fn()])
  return readFile(await f.path())
}
const save = async () => JSON.parse((await download(() => btn('save'))).toString())
async function output(type) {
  await btn('export')
  await field('type').selectOption(type)
  return download(submit)
}
async function load(file) {
  await a('#project-input').setInputFiles(file)
}
try {
  const url = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
  // The standalone HTML exceeds Chrome's inspector cache size for one resource.
  if (process.env.CDESIGN_URL) {
    const response = await context.request.get(url)
    assert.equal(response.status(), 200)
    assert.ok((await response.body()).equals(await readFile('index.html')))
    await response.dispose()
  }
  await p.goto(url)
  await a('body[data-ready]').waitFor()
  await a('#gallery canvas').waitFor()
  await p.screenshot({ path: 'test-results/v3.png' })
  console.log('CDESIGN', await a('.release').textContent(), await a('#count').textContent())
  for (const [type, ext] of [
    ['vectorpdf', 'pdf'],
    ['pptx', 'pptx'],
    ['svg', 'svg'],
  ]) {
    const data = await output(type)
    await load({ name: 'test.' + ext, mimeType: 'application/octet-stream', buffer: data })
    await a('#modal button[type=submit]').waitFor()
    console.log(type, (await a('#modal').innerText()).slice(0, 270))
    await submit()
    await a('#modal').waitFor({ state: 'hidden' })
    const doc = (await save()).design
    const es = doc.pages[0].elements
    if (type !== 'svg')
      assert.ok(
        es.some((e) => e.text?.includes('NOVA')),
        JSON.stringify(es.map((e) => e.text)).slice(0, 220),
      )
    else assert.equal(es.at(-1).type, 'image')
    await btn('undo')
    await a('.layer').nth(0).waitFor()
  }
  console.log('✓ PDF, PowerPoint und SVG erneut geöffnet')
  await btn('copypage')
  await btn('pages')
  await a('[data-label="1"]').fill('Auftakt')
  await a('[data-label="1"]').blur()
  await btn('left:1')
  await btn('hidden:1')
  await close()
  const two = await save()
  assert.equal(two.design.pages[0].label, 'Auftakt')
  assert.equal(two.design.pages[1].hidden, true)
  await btn('pages')
  await btn('hidden:1')
  await close()
  const packed = unzipSync(await output('zip'))
  assert.equal(Object.keys(packed).length, 2)
  const print = await output('print')
  assert.ok(print.includes('/TrimBox') && print.includes('/BleedBox'))
  console.log('✓ Seiten, ZIP und Druck-PDF')
  await btn('tool:elements')
  await btn('pro:qr')
  await field('value').fill('https://godmodeai2025.github.io/CDESIGN/')
  await submit()
  assert.equal((await save()).design.pages[0].elements.at(-1).name, 'QR-Code')
  await btn('pro:path')
  await a('#curves').click({ position: { x: 165, y: 188 } })
  await submit()
  assert.equal((await save()).design.pages[0].elements.at(-1).type, 'path')
  await btn('add:ellipse')
  await p.locator('.layer [data-act^="multi:"]').nth(1).click()
  await btn('pro:boolean')
  await submit()
  assert.equal((await save()).design.pages[0].elements.at(-1).name, 'Kombinierter Pfad')
  console.log('✓ QR-Code, Bézierkurve und Vereinigung')
  await btn('tool:text')
  await btn('add:text')
  await btn('pro:rich')
  await a('#words').evaluate((t) => t.setSelectionRange(0, 4))
  await submit()
  assert.equal((await save()).design.pages[0].elements.at(-1).runs[0].end, 4)
  await btn('pro:find')
  await field('needle').fill('Dein Text')
  await field('replacement').fill('Ein Test')
  await submit()
  await btn('pro:fonts')
  await field('fontFile').setInputFiles('node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2')
  await submit()
  const withFont = await save()
  assert.match(withFont.design.pages[0].elements.at(-1).fontFamily, /^Local /)
  assert.equal(withFont.design.pages[0].elements.at(-1).text, 'Ein Test')
  console.log('✓ Textstellen, Suche und eigene Schrift')
  await btn('tool:business')
  await btn('studio:table')
  await submit()
  await btn('pro:cells')
  await btn('rowAdd')
  await a('[data-cell="1,1"]').fill('Detail')
  await submit()
  assert.ok((await save()).design.pages[0].elements.at(-1).cells.some((c) => c.text === 'Detail'))
  for (const kind of ['area', 'stack', 'pie', 'progress', 'scatter']) {
    await btn('studio:chart')
    await field('kind').selectOption(kind)
    if (kind === 'scatter') await field('text').fill('x;y\n1;2\n4;5')
    await submit()
    await a('#modal').waitFor({ state: 'hidden' })
  }
  console.log('✓ Tabellenzellen und fünf zusätzliche Diagrammoptionen')
  await btn('pro:projects')
  await a('#recent article').waitFor()
  await btn('resume')
  await a('#modal').waitFor({ state: 'hidden' })
  assert.equal((await save()).design.pages[0].elements.at(-1).kind, 'scatter')
  console.log('✓ Gesicherte Arbeitskopie wiederhergestellt')
  await btn('pro:plugins')
  await submit()
  await a('#modal').waitFor({ state: 'hidden' })
  await btn('pro:team')
  await field('comment').fill('Bitte prüfen')
  await submit()
  await a('#messages .chat').waitFor()
  await btn('startLocal')
  const code = await a('#modal input[readonly]').inputValue()
  await close()
  const guest = await p.context().newPage()
  await guest.goto(p.url())
  await guest.waitForSelector('body[data-ready]')
  await guest.locator('[data-act="file"]').click()
  await guest.locator('#file-menu [data-act="pro:team"]').click()
  guest.on('dialog', (dlg) => dlg.accept())
  await guest.locator('#code').fill(code)
  await guest.locator('[data-act=join]').click()
  await guest.locator('#messages .chat').waitFor({ timeout: 8000 })
  await guest.locator('#comment').fill('Geprüft')
  await guest.locator('#modal [type=submit]').click()
  await btn('pro:team')
  await p.locator('#messages .chat').nth(1).waitFor()
  await btn('leave')
  await close()
  await guest.close()
  console.log('✓ Plugin, Kommentare und bidirektionale Sitzung in zwei Tabs')
  await btn('tool:motion')
  await btn('pro:timeline')
  await field('duration0').fill('0.4')
  await field('duration1').fill('0.4')
  await submit()
  await btn('studio:auto')
  if (await a('#modal').isVisible()) await close()
  const gif = await output('gif')
  assert.match(gif.subarray(0, 6).toString(), /^GIF8/)
  const popup = p.waitForEvent('popup')
  await btn('pro:present')
  const slides = await popup
  await slides.locator('canvas').waitFor()
  await btn('forwardSlide')
  assert.match(await a('#slide').innerText(), /2 \/ 2/)
  await close()
  console.log('✓ Zeitleiste, GIF und zweites Fenster für die Präsentation')
  await btn('tool:image')
  await btn('pro:assets')
  await field('media').setInputFiles('CDESIGN-Vorschau.png')
  await submit()
  await btn('asset')
  await a('#inspector [data-act="pro:photo"]').waitFor()
  await p.locator('#inspector [data-act="pro:photo"]').click()
  await field('duo').check()
  await field('size').selectOption('2')
  await submit()
  assert.ok((await save()).design.pages[0].elements.at(-1).naturalWidth > 2000)
  console.log('✓ Medienbibliothek und Zweitonbild mit Vergrößerung')
} catch (err) {
  console.error(
    (
      await a('#modal')
        .innerText()
        .catch(() => '')
    ).slice(-600),
  )
  await p.screenshot({ path: 'test-results/v3-failure.png' })
  throw err
} finally {
  await browser.close()
}
assert.deepEqual(errors, [])
