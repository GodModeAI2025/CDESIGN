import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { makeServer } from '../scripts/server.mjs'
import { once } from 'node:events'

const channel =
  process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined)
const browser = await chromium.launch({ channel, args: ['--enable-unsafe-swiftshader'] })
const issues = []
const external = []
const url = new URL('../index.html', import.meta.url).href
const server = makeServer().listen(0, '127.0.0.1')
await once(server, 'listening')
const host = 'http://127.0.0.1:' + server.address().port
const snap = async (p, name) => {
  if (process.env.SCREENSHOTS) {
    await mkdir('test-results', { recursive: true })
    await p.screenshot({ path: 'test-results/' + name + '.png' })
  }
}
async function start(mobile = false) {
  const p = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    hasTouch: mobile,
    isMobile: mobile,
    acceptDownloads: true,
  })
  p.setDefaultTimeout(7500)
  p.on('pageerror', (err) => issues.push(err.message))
  p.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text().slice(0, 200))
  })
  p.on('request', (req) => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith(host + '/')) external.push(req.url())
  })
  if (mobile)
    await p.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...params) {
        return type === 'webgl2' ? null : get.call(this, type, ...params)
      }
    })
  await p.goto(mobile ? host : url)
  await p.waitForSelector('body[data-ready]')
  if (!mobile) await p.waitForSelector('#gallery canvas')
  return p
}
async function download(p, fn) {
  const [file] = await Promise.all([p.waitForEvent('download'), fn()])
  return { name: file.suggestedFilename(), data: await readFile(await file.path()) }
}
const p = await start()
const at = (q) => p.locator(q)
const act = (k) =>
  at('[data-act="' + k + '"]:visible')
    .first()
    .click()
const text = (q) => at(q).innerText()
const input = (k) => at('[data-prop="' + k + '"]')
const field = (k) => at('#modal [name="' + k + '"]')
const submit = () => at('#modal button[type=submit]').click()
const count = () => at('.layer').count()
const save = () => download(p, () => act('save'))
const inspect = async () => JSON.parse((await save()).data).design
const drag = async (x, y, dx, dy) => {
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + dx, y + dy, { steps: 10 })
  await p.mouse.up()
}
async function render(type) {
  await act('export')
  await field('type').selectOption(type)
  return (await download(p, submit)).data
}
try {
  assert.equal(await text('#count'), '374')
  assert.equal(await text('#project span'), 'NOVA – Designfestival')
  assert.equal(await text('#gallery [data-slug=nova] .truncate'), 'NOVA')
  assert.equal(await at('#layers .entry[title=NOVA]').count(), 1)
  assert.equal(await at('#stage').getAttribute('data-renderer'), 'WebGL2')
  assert.equal(await count(), 9)
  assert.ok((await at('.tile .art').first().boundingBox()).height > 100)
  await p.evaluate(() => document.fonts.ready)
  await snap(p, 'Desktop')
  console.log('✓ Einzeldatei, Vorlagen und WebGL2')
  const thumbnails = await p.evaluate(async () => {
    const seen = new Set()
    const gallery = document.querySelector('#gallery')
    const tiles = [...gallery.querySelectorAll('.art')]
    // Scroll as a user would. A rendered tile must have a nonempty canvas.
    for (let i = 0; i < tiles.length; i += 4) {
      tiles[i].scrollIntoView({ block: 'start' })
      for (let attempt = 0; attempt < 50; attempt++) {
        await new Promise((resolve) => requestAnimationFrame(resolve))
        if (tiles.slice(i, i + 4).every((node) => node.querySelector('canvas')?.width > 0)) break
      }
      for (const canvas of gallery.querySelectorAll('.art canvas')) {
        if (canvas.width && canvas.height) seen.add(canvas.parentElement.dataset.index)
      }
    }
    gallery.scrollTop = 0
    return seen.size
  })
  assert.equal(thumbnails, 374)
  console.log('✓ Alle 374 Vorschaubilder im Browser gerendert')
  const rect = await at('#sheet').boundingBox()
  await at('#sheet').click({ position: { x: rect.width * 0.5, y: rect.height * 0.53 } })
  assert.match(await text('#inspector h2'), /Knoten/)
  await snap(p, 'Skulptur')
  await act('palette:Lagune')
  await input('kind').selectOption('ring')
  await input('turn').focus()
  await p.keyboard.press('ArrowRight')
  let el = (await inspect()).pages[0].elements[4]
  assert.equal(el.kind, 'ring')
  assert.equal(el.palette, 'Lagune')
  assert.equal(el.turn, -15)
  await act('undo')
  await act('undo')
  assert.match(await text('#inspector h2'), /Seite/)
  await act('redo')
  assert.equal((await inspect()).pages[0].elements[4].kind, 'ring')
  console.log('✓ 3D-Geometrie, Material, Drehung und Verlauf')
  await act('tool:elements')
  await act('add:rect')
  assert.equal(await count(), 10)
  const before = Number(await input('x').inputValue())
  await drag(rect.x + rect.width / 2, rect.y + rect.height / 2, 43, 33)
  assert.ok(Number(await input('x').inputValue()) > before)
  const scale = rect.width / 1080
  const x = Number(await input('x').inputValue()),
    y = Number(await input('y').inputValue())
  const w = Number(await input('width').inputValue()),
    h = Number(await input('height').inputValue())
  await drag(rect.x + (x + w) * scale + 2, rect.y + (y + h) * scale + 2, 26, 26)
  assert.ok(Number(await input('width').inputValue()) > w, 'Eckgriff vergrößert das Rechteck')
  await act('color:fill:#ff805d')
  await at('[data-hex=fill]').fill('#0987fa')
  await at('[data-hex=fill]').press('Tab')
  assert.equal((await inspect()).pages[0].elements.at(-1).fill, '#0987fa')
  await act('duplicate')
  assert.equal(await count(), 11)
  await act('down')
  await act('remove')
  assert.equal(await count(), 10)
  await at('.layer').first().locator('[data-act^="visibility"]').click()
  assert.equal((await inspect()).pages[0].elements.at(-1).visible, false)
  await at('.layer').first().locator('[data-act^="visibility"]').click()
  await at('.layer').first().locator('[data-act^="lock"]').click()
  await at('.layer').first().locator('.entry').click()
  assert.equal(await at('#inspector [data-act=remove]').isDisabled(), true)
  await at('.layer').first().locator('[data-act^="lock"]').click()
  await act('tool:text')
  await act('add:text')
  const literal = 'Grüße <Team> & "Leute"'
  await input('text').fill(literal)
  await act('toggle:italic')
  await input('fontFamily').selectOption('Manrope')
  await input('fontSize').fill('40')
  await input('fontSize').press('Tab')
  await act('pos:1')
  assert.equal((await inspect()).pages[0].elements.at(-1).text, literal)
  console.log('✓ Ziehen, Farben, Ebenen, Sperren, Texte und Ausrichten')
  await act('tool:draw')
  await act('pen')
  await drag(rect.x + 30, rect.y + 60, 180, 200)
  await act('pen')
  assert.equal((await inspect()).pages[0].elements.at(-1).type, 'stroke')
  const png = await render('png')
  assert.equal(png.readUInt32BE(16), 1080)
  assert.equal(png.readUInt32BE(20), 1350)
  await at('#image-input').setInputFiles({ name: 'lokal.png', mimeType: 'image/png', buffer: png })
  await input('filter').selectOption('grayscale')
  const file = await save()
  assert.ok(file.name.endsWith('.cdesign.json'))
  const project = JSON.parse(file.data).design
  assert.ok(
    JSON.parse(file.data).images[project.pages[0].elements.at(-1).src].startsWith('data:image/png;base64,'),
  )
  await act('blankpage')
  assert.equal(await count(), 0)
  await at('#project-input').setInputFiles({
    name: file.name,
    mimeType: 'application/json',
    buffer: file.data,
  })
  await input('filter').waitFor({ state: 'hidden' })
  await at('.layer').first().waitFor()
  assert.deepEqual(await inspect(), project)
  console.log('✓ Zeichnen, PNG, Bildimport, Filter und Projektdatei')
  const svg = (await render('svg')).toString()
  assert.match(svg, /Grüße &lt;Team&gt;/)
  assert.ok(svg.includes('data:image/png;base64,'))
  assert.ok(
    await p.evaluate(
      (svg) =>
        !new DOMParser()
          .parseFromString(svg, 'image/svg+xml')
          .querySelector('parsererror,script,foreignObject'),
      svg,
    ),
  )
  const jpg = await render('jpeg')
  assert.equal(jpg.readUInt16BE(0), 0xffd8)
  const webp = await render('webp')
  assert.equal(webp.subarray(8, 12).toString(), 'WEBP')
  await act('copypage')
  await act('prev')
  await act('preview')
  await p.keyboard.press('ArrowRight')
  assert.match(await text('#modal'), /Seite 2 von 2/)
  await p.keyboard.press('Escape')
  const pdf = (await render('pdf')).toString('latin1')
  assert.match(pdf, /^%PDF-1.4/)
  assert.match(pdf, /\/Count 2\b/)
  assert.match(pdf, /%%EOF/)
  await act('delpage')
  console.log('✓ SVG, JPG, WebP, Mehrseiten-PDF und Vorschau')
  await act('file')
  await act('new')
  await field('preset').selectOption('3')
  await submit()
  assert.equal(await count(), 0)
  await act('paint:gradient')
  await act('tool:templates')
  await at('input[type=search]').fill('Certificate of Excellence')
  await at('.tile').first().click()
  await field('recipient_name').fill('Ada Beispiel')
  await submit()
  assert.match(await text('#layers'), /Ada Beispiel/)
  await act('resize')
  await field('preset').selectOption('1')
  await submit()
  assert.equal((await inspect()).width, 1080)
  console.log('✓ Formate, Suche und Vorlagen mit Platzhaltern')
  const mobile = await start(true)
  assert.equal(await mobile.locator('#stage').getAttribute('data-renderer'), 'CPU')
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await snap(mobile, 'Mobil')
  assert.ok(
    await mobile
      .locator('#stage canvas')
      .first()
      .evaluate((canvas) => {
        const ctx = canvas.getContext('2d')
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
        let color = 0
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 2] - pixels[i] > 70) color++
        return color > 2000
      }),
    'Die 3D-Skulptur ist auch ohne WebGL sichtbar',
  )
  const tap = (key) =>
    mobile
      .locator('[data-act="' + key + '"]:visible')
      .first()
      .tap()
  await tap('tool:elements')
  await tap('add:star')
  await tap('properties')
  assert.match(await mobile.locator('#inspector h2').innerText(), /Stern/)
  await tap('deselect')
  await tap('undo')
  await tap('tool:templates')
  await tap('template:1')
  assert.match(await mobile.title(), /Bloom/)
  await mobile.close()
  assert.deepEqual(external, [])
  assert.deepEqual(issues, [])
  console.log('✓ Touch-Emulation, Node.js, CPU ohne WebGL und keine externen Anfragen')
} catch (error) {
  console.error(issues, await text('#toast'), await text('#modal'))
  await snap(p, 'Fehler')
  throw error
} finally {
  server.close()
  await browser.close()
}
