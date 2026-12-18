// Run on a local standalone build or set CDESIGN_URL to the deployed page.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'

const target = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
const url = /^(https?:|file:)/.test(target) ? target : pathToFileURL(target).href
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const p = await browser.newPage({ viewport: { width: 1440, height: 940 }, serviceWorkers: 'block' })
p.setDefaultTimeout(10000)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('dialog', (d) => d.accept())
await p.route(/^https?:/, (route) => {
  const request = route.request()
  if (request.resourceType() === 'document' && request.url() === url) return route.continue()
  errors.push('Unexpected request to ' + new URL(request.url()).hostname)
  return route.abort()
})
const first = (q) => p.locator(q).first()
const act = (k) => first('[data-act="' + k + '"]:visible')
const click = (k) => act(k).click()
const field = (k) => first('#modal [name="' + k + '"]')
const prop = (k) => first('#inspector [data-prop="' + k + '"]')
const submit = () => first('#modal [type=submit]').click()
const ready = () =>
  p.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
async function download(action) {
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 24000 }), action()])
  return readFile(await dl.path())
}
const save = async () => JSON.parse(await download(() => click('save')))
const output = async (type) => {
  await click('export')
  await field('type').selectOption(type)
  return download(submit)
}
async function number(name, n) {
  await prop(name).fill(String(n))
  await prop(name).press('Tab')
  await ready()
}
const status = async () => {
  await ready()
  return first('#fit-info').evaluate((e) => ({
    size: +e.dataset.size,
    lines: +e.dataset.lines,
    text: e.innerText,
  }))
}
const snapshot = async (locator) => {
  await ready()
  return locator.evaluate((c) => c.toDataURL())
}
const board = () => snapshot(first('#stage canvas'))
// Check the simple text controls against serialized project state and artwork.
async function typography() {
  const saved = async () => (await save()).design.pages[0].elements[0]
  async function check(values) {
    const element = await saved()
    for (const [k, v] of Object.entries(values)) assert.deepEqual(element[k], v, k)
  }
  await click('file')
  await click('new')
  await submit()
  await click('tool:text')
  await click('add:text')
  const start = (await save()).design
  const original = start.pages[0].elements[0]
  const fontFamily = original.fontFamily === 'Lora' ? 'Inter' : 'Lora'
  const text = 'Sommer\nWinter'
  await prop('text').fill(text)
  await prop('fontFamily').selectOption(fontFamily)
  await number('fontSize', 60)
  await number('letterSpacing', 3)
  await number('lineHeight', 1.4)
  await check({ text, fontFamily, fontSize: 60, letterSpacing: 3, lineHeight: 1.4 })
  const toggles = {}
  for (const k of ['bold', 'italic', 'underline', 'strike', 'uppercase']) {
    const previous = await board()
    await click('toggle:' + k)
    toggles[k] = !original[k]
    assert.ok(previous !== (await board()), 'Kein sichtbarer Unterschied bei ' + k)
  }
  await check({ ...toggles, text })
  for (const align of ['left', 'right', 'center']) {
    const previous = await board()
    await click('align:' + align)
    await check({ align })
    assert.ok(previous !== (await board()), 'Keine Änderung bei ' + align)
  }
  console.log(
    '✓ Schriftart, Größe, Zeichenabstand, Zeilenhöhe, Fett, Kursiv, Unterstreichung, Durchstreichung, Großbuchstaben und Textausrichtung',
  )

  await prop('fill').fill('#4182bc')
  await check({ fill: '#4182bc' })
  await click('paint:gradient')
  await prop('angle').fill('212')
  await prop('from').fill('#881522')
  await prop('to').fill('#227755')
  const gradient = { type: 'linear', angle: 212, from: '#881522', to: '#227755' }
  await check({ fillGradient: gradient })
  await click('gradient:radial')
  await check({ fillGradient: { ...gradient, type: 'radial' } })
  await click('gradient:linear')
  await check({ fillGradient: gradient })
  await click('paint:solid')
  await check({ fillGradient: null, fill: gradient.from })
  await prop('effect').selectOption('outline')
  await prop('effectColor').fill('#384271')
  await check({ effect: 'outline', effectColor: '#384271' })
  await prop('effect').selectOption('none')
  await check({ effect: undefined })
  console.log('✓ Farbe, Verlaufsfarben, Winkel, radialer und linearer Verlauf, Konturfarbe und Zurücksetzen')

  for (const listStyle of ['bullet', 'number', 'none']) {
    await prop('listStyle').selectOption(listStyle)
    await check({ listStyle, text })
  }
  await click('toggle:autoFit')
  await number('maxLines', 2)
  await number('width', 600)
  await number('height', 42)
  assert.equal((await status()).size, 15)
  await number('height', 180)
  assert.equal((await status()).size, 60)
  await number('fontSize', 72)
  await check({ fontSize: 72, height: 180 })
  assert.equal((await status()).size, 64.2)
  await number('fontSize', 60)
  await number('maxLines', 0)
  assert.equal(await prop('maxLines').inputValue(), '2')
  await number('x', 55)
  await number('y', 49)
  await check({ x: 55, y: 49, width: 600, height: 180, autoFit: true, fontSize: 60, maxLines: 2 })
  for (let i = 0; i < 6; i++) {
    const horizontal = i < 3
    const free = horizontal ? start.width - 600 : start.height - 180
    await click('pos:' + i)
    await check({ [horizontal ? 'x' : 'y']: (free * (i % 3)) / 2 })
  }
  await number('rotation', 15)
  await prop('opacity').fill('72')
  await prop('blend').selectOption('multiply')
  await prop('listStyle').selectOption('bullet')
  await check({ rotation: 15, opacity: 0.72, blend: 'multiply', listStyle: 'bullet' })
  console.log(
    '✓ Listentypen, Zeilenlimit, Breite, Höhe, Schriftobergrenze, X/Y, alle sechs Positionen, Winkel, Deckkraft und Mischmodus',
  )

  await click('pro:copyFormat')
  await click('tool:text')
  await click('add:text')
  await prop('text').fill('Neuer Inhalt')
  await click('pro:pasteFormat')
  const elements = (await save()).design.pages[0].elements
  assert.equal(elements.length, 2)
  assert.equal(elements[1].text, 'Neuer Inhalt')
  assert.equal(elements[0].text, text)
  for (const k of [
    'fontFamily',
    'fontSize',
    'letterSpacing',
    'lineHeight',
    ...Object.keys(toggles),
    'align',
    'fill',
    'opacity',
    'blend',
    'autoFit',
    'listStyle',
    'maxLines',
  ])
    assert.deepEqual(elements[1][k], elements[0][k], 'Format übertragen · ' + k)
  console.log(
    '✓ Format mit Listen und Einpassen auf zweites Textfeld übertragen. Beide Texte bleiben erhalten.',
  )
}
async function preview() {
  await click('preview')
  const result = await snapshot(first('#preview-content canvas'))
  await p.keyboard.press('Escape')
  return result
}
// Red is unique to the marked word. Compare its on-page location across export scales.
const bounds = (src) =>
  p.evaluate(async (url) => {
    const image = new Image()
    image.src = url
    await image.decode()
    const c = document.createElement('canvas')
    const w = (c.width = image.width),
      h = (c.height = image.height)
    const g = c.getContext('2d')
    g.drawImage(image, 0, 0)
    const pixels = g.getImageData(0, 0, w, h).data
    let left = w,
      top = h,
      right = 0,
      bottom = 0
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] !== 222 || pixels[i + 1] !== 18 || pixels[i + 2] !== 52) continue
      const x = (i / 4) % w,
        y = Math.floor(i / 4 / w)
      left = Math.min(x, left)
      right = Math.max(x, right)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
    return right > left ? [left / w, top / h, right / w, bottom / h] : []
  }, src)
try {
  await p.goto(url, { timeout: 45000 })
  await p.waitForSelector('body[data-ready]')
  await click('file')
  await click('new')
  await submit()
  await click('tool:text')
  await click('add:text')
  await prop('text').fill('Eva')
  await click('toggle:autoFit')
  const max = Number(await prop('fontSize').inputValue())
  const initialWidth = Number(await prop('width').inputValue())
  assert.equal((await status()).size, max)
  const original = await board()
  await prop('text').fill('Alexandria von Wiesenberg')
  const wide = await status()
  assert.ok(wide.size > 1 && wide.size < max)
  assert.equal(wide.lines, 1)
  await number('width', 430)
  const narrow = await status()
  assert.ok(narrow.size < wide.size)
  assert.equal(narrow.lines, 1)
  await number('maxLines', 2)
  const two = await status()
  assert.ok(two.size > narrow.size)
  assert.equal(two.lines, 2)
  assert.equal((await save()).design.pages[0].elements[0].fontSize, max)
  await number('width', initialWidth)
  await prop('text').fill('Eva')
  assert.equal((await status()).size, max)
  assert.ok((await board()) === original, 'Ursprüngliche Darstellung nicht wiederhergestellt')
  console.log(
    '✓ Text passt sich an Breite und Zeilenlimit an. Kurzer Name erreicht wieder die Ausgangsgröße.',
    max,
    wide.size,
    narrow.size,
    two.size,
  )
  await prop('text').fill('Rot neben Blau\nZweite Zeile\nDritte Zeile')
  assert.match((await status()).text, /Mehr Absätze/)
  await number('maxLines', 3)
  await click('pro:rich')
  await field('color').fill('#de1234')
  await field('italic').check()
  await first('#words').evaluate((t) => t.setSelectionRange(0, 3))
  await submit()
  const without = await board()
  await prop('listStyle').selectOption('bullet')
  const bullets = await board()
  assert.ok(bullets !== without)
  await prop('listStyle').selectOption('number')
  assert.ok((await board()) !== bullets)
  assert.ok(await prop('curve').isDisabled())
  const fitted = await status()
  assert.equal(fitted.lines, 3)
  const project = await save()
  const e = project.design.pages[0].elements[0]
  assert.deepEqual([e.autoFit, e.maxLines, e.listStyle, e.fontSize], [true, 3, 'number', max])
  assert.equal(e.runs[0].end, 3)
  assert.equal(e.text, 'Rot neben Blau\nZweite Zeile\nDritte Zeile')
  const expected = await preview()
  await first('#project-input').setInputFiles({
    name: 'text.cdesign.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  })
  await first('#toast').filter({ hasText: 'Projekt geöffnet' }).waitFor()
  await click('select:' + e.id)
  assert.deepEqual(await status(), fitted)
  assert.ok((await preview()) === expected, 'Vorschau weicht nach dem Öffnen ab')
  console.log('✓ Liste und Einzelstile bleiben nach Speichern und Öffnen erhalten')
  const previewBox = await bounds(expected)
  assert.equal(previewBox.length, 4)
  const pngBox = await bounds('data:image/png;base64,' + (await output('png')).toString('base64'))
  assert.equal(pngBox.length, 4)
  assert.ok(
    pngBox.every((v, i) => Math.abs(v - previewBox[i]) < 0.005),
    'PNG-Text weicht von der Vorschau ab',
  )
  const svg = (await output('svg')).toString('utf8')
  assert.doesNotMatch(svg, /data:image\/png;base64,/)
  assert.match(svg, /<tspan [^>]+>Rot<\/tspan>/)
  assert.match(svg, />3\.<\/tspan>/)
  const pdf = await output('vectorpdf')
  assert.ok(pdf.includes('/ToUnicode'))
  assert.ok(!pdf.includes('/Subtype /Image'))
  const pptx = unzipSync(await output('pptx'))
  const xml = Buffer.from(pptx['ppt/slides/slide1.xml']).toString('utf8')
  assert.match(xml, /<a:buAutoNum/)
  assert.match(xml, /<a:t>Rot<\/a:t>/)
  assert.doesNotMatch(xml, /<p:pic>/)
  console.log(
    '✓ PNG und Vorschau stimmen überein. SVG, Vektor-PDF und PPTX enthalten echten Text einschließlich Nummerierung.',
  )
  await click('pro:rich')
  await click('plain')
  await prop('text').fill('')
  const blank = (await output('svg')).toString('utf8')
  assert.ok(!blank.includes('data:,'), 'Leeres Textfeld erzeugt ungültige Bilddaten')
  await prop('text').fill('Bogen')
  await click('toggle:autoFit')
  await prop('listStyle').selectOption('none')
  await prop('curve').fill('45')
  assert.ok(await act('toggle:autoFit').isDisabled())
  assert.ok(await prop('listStyle').isDisabled())
  assert.match((await status()).text, /Schrift biegen/)
  console.log('✓ Biegung sperrt inkompatible Textoptionen mit Erklärung')
  await typography()
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
