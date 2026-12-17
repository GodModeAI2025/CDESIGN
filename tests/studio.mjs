import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'
import { posix } from 'node:path'
import { spawnSync } from 'node:child_process'
// Read unencrypted local file records from CDESIGN's ZipWriter.
function validateDeck(zip) {
  const parts = new Map()
  for (let p = 0; zip.readUInt32LE(p) === 0x04034b50;) {
    const method = zip.readUInt16LE(p + 8),
      size = zip.readUInt32LE(p + 18),
      namesize = zip.readUInt16LE(p + 26)
    const name = zip.toString('utf8', p + 30, p + 30 + namesize)
    p += 30 + namesize + zip.readUInt16LE(p + 28)
    const bytes = zip.subarray(p, p + size)
    parts.set(name, method === 8 ? inflateRawSync(bytes) : bytes)
    p += size
  }
  let slides = 0
  for (const [key, data] of parts) {
    if (!key.endsWith('.rels')) continue
    const base = posix.dirname(posix.dirname(key))
    const links = new Map()
    for (const rel of data.toString().matchAll(/<Relationship Id="([^"]+)" Type="[^"]+" Target="([^"]+)"/g)) {
      const target = posix.join(base, rel[2])
      assert.ok(parts.has(target), key + ' → ' + target)
      assert.ok(!links.has(rel[1]), 'duplicate ' + rel[1])
      links.set(rel[1], target)
    }
    if (!key.includes('slides/_rels/slide')) continue
    slides++
    const slide = parts.get(key.replace('_rels/', '').replace('.rels', '')).toString()
    assert.match(slide, /NOVA/)
    assert.match(parts.get(links.get('rIdNotes')).toString(), /NOVA – Notiz zum Auftakt/)
    const embeds = [...slide.matchAll(/r:embed="([^"]+)"/g)]
    assert.ok(embeds.length >= 2)
    for (const [, id] of embeds) assert.ok(parts.get(links.get(id)).length > 100)
  }
  assert.ok(slides)
}
const channel =
  process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined)
const browser = await chromium.launch({ channel, args: ['--enable-unsafe-swiftshader'] })
const p = await browser.newPage({ acceptDownloads: true, viewport: { width: 1440, height: 900 } })
const errors = []
p.on('pageerror', (err) => {
  errors.push(err.message)
  console.error(err.message)
})
p.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(m.text())
    console.error(m.text().slice(0, 200))
  }
})
p.on('request', (req) => {
  if (/^https?:/.test(req.url()) && req.resourceType() !== 'document') errors.push(req.url())
})
const at = (selector) => p.locator(selector)
const act = (k) =>
  at('[data-act="' + k + '"]:visible')
    .first()
    .click()
const studio = (k) => act('studio:' + k)
const field = (k) => at('#modal [name="' + k + '"]')
const prop = (k) => at('[data-prop="' + k + '"]')
const submit = () => at('#modal button[type=submit]').click()
const close = () => p.keyboard.press('Escape')
const download = async (fn) => {
  const [file] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), fn()])
  return readFile(await file.path())
}
const save = async () => JSON.parse((await download(() => act('save'))).toString())
async function render(type, path) {
  await act('export')
  await field('type').selectOption(type)
  const [file] = await Promise.all([p.waitForEvent('download', { timeout: 18000 }), submit()])
  await file.saveAs('test-results/' + path)
  return readFile(await file.path())
}
const screenshot = async (name) => p.screenshot({ path: 'test-results/' + name + '.png' })
p.setDefaultTimeout(7500)
try {
  await mkdir('test-results', { recursive: true })
  const entry = new URL(process.env.CDESIGN_URL || new URL('../index.html', import.meta.url))
  entry.search = '?entwerfen'
  await p.goto(entry.href)
  await p.waitForSelector('body[data-ready]')
  await at('#draft-example').waitFor()
  await close()
  await act('tool:motion')
  await studio('notes')
  await field('notes').fill('NOVA – Notiz zum Auftakt')
  await submit()
  await act('copypage')
  const pdf = (await render('vectorpdf', 'studio.pdf')).toString('latin1')
  assert.ok(
    pdf.startsWith('%PDF-1.4') &&
      pdf.includes('/Count 2') &&
      pdf.includes('/FontFile2') &&
      pdf.includes('BT /F'),
  )
  const pptx = await render('pptx', 'studio.pptx')
  assert.equal(pptx.readUInt16LE(), 0x4b50)
  validateDeck(pptx)
  console.log('✓ Vektor-PDF und PPTX mit Notizen')
  await act('delpage')
  await act('tool:business')
  await studio('layout')
  await field('x').fill('102, 620')
  await submit()
  await studio('table')
  await submit()
  await studio('chart')
  await field('kind').selectOption('line')
  await submit()
  await screenshot('Daten')
  await studio('data')
  await field('kind').selectOption('donut')
  await submit()
  await at('.layer')
    .nth(1)
    .locator('.entry')
    .click({ modifiers: ['Shift'] })
  assert.equal(await at('.layer.active').count(), 2)
  await act('group')
  const doc = (await save()).design
  const [a, b] = doc.pages[0].elements.slice(-2)
  assert.equal(a.type, 'table')
  assert.equal(b.type, 'chart')
  assert.ok(a.groupId && a.groupId === b.groupId)
  const bounds = await at('#sheet').boundingBox()
  const x = bounds.x + bounds.width * 0.5,
    y = bounds.y + bounds.height * 0.35
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + 44, y + 22, { steps: 10 })
  await p.mouse.up()
  const [aa, bb] = (await save()).design.pages[0].elements.slice(-2)
  assert.ok(aa.x > a.x + 10 && Math.abs(aa.x - a.x - bb.x + b.x) < 0.1, 'Gruppendrag')
  await act('undo')
  await at('.layer .entry').first().click()
  await act('ungroup')
  await studio('brand')
  await field('name').fill('Test')
  const logo = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 100
    c.height = 100
    c.getContext('2d').fillRect(5, 5, 90, 90)
    return c.toDataURL()
  })
  await at('#brand-logo').setInputFiles({
    name: 'logo.png',
    mimeType: 'image/png',
    buffer: Buffer.from(logo.split(',')[1], 'base64'),
  })
  await field('addLogo').check()
  await submit()
  const brand = await save()
  assert.equal(brand.design.brand.name, 'Test')
  assert.equal(brand.design.pages[0].elements.at(-1).name, 'Test · Logo')
  await at('.layer .entry').first().click()
  await act('remove')
  await at('.layer .entry').first().click()
  await studio('versions')
  await field('template').check()
  await submit()
  await act('remove')
  await studio('versions')
  await at('#versions .saved button').first().click()
  await at('#modal').waitFor({ state: 'hidden' })
  assert.equal(await at('.layer').count(), 11)
  await render('vectorpdf', 'data.pdf')
  validateDeck(await render('pptx', 'data.pptx'))
  console.log('✓ Raster, Tabellen, Diagramme, Gruppenbewegung, Marke, eigene Vorlage')
  await at('.entry[title=NOVA]').click()
  await prop('effect').selectOption('outline')
  await prop('curve').focus()
  await prop('curve').press('End')
  await studio('shadow')
  await field('enabled').check()
  await submit()
  await studio('field')
  await field('key').fill('name')
  await submit()
  await studio('series')
  await field('csv').fill('name\nZoe\nMuster & Beispiel')
  await submit()
  const result = (await save()).design
  assert.equal(result.pages.length, 2)
  assert.equal(result.pages[1].elements.find((e) => e.fieldName === 'name').text, 'Muster & Beispiel')
  assert.ok(result.pages[1].elements.find((e) => e.fieldName === 'name').shadow.enabled)
  await render('svg', 'data.svg')
  await studio('check')
  await close()
  console.log('✓ Texteffekte, CSV, Designcheck, SVG')
  await act('tool:assist')
  await studio('ai')
  assert.doesNotMatch(await at('#modal').innerText(), /Kein installiertes|regelbasierte/)
  await at('#draft-example').click()
  assert.equal(await field('prompt').inputValue(), 'Nacht der Museen')
  assert.equal(await field('subtitle').inputValue(), 'Berlin · 18. Mai · 19 Uhr')
  await submit()
  await at('#proof canvas').waitFor()
  await at('#draft-back').click()
  assert.equal(await field('format').inputValue(), 'story')
  assert.equal(await field('accent').inputValue(), '#2864fa')
  await submit()
  await at('#proof canvas').waitFor()
  await submit()
  const story = (await save()).design
  assert.deepEqual([story.width, story.height], [1080, 1920])
  assert.equal(story.name, 'Nacht der Museen')
  assert.ok(story.pages[0].elements.some((e) => e.fill === '#2864fa'))
  assert.ok(story.pages[0].elements.some((e) => e.text === 'Berlin · 18. Mai · 19 Uhr'))
  await studio('ai')
  await field('prompt').fill('Sommerfest in Blau\nBerlin, 12. Juni')
  if (await field('ai').count()) await field('ai').uncheck()
  await submit()
  await at('#proof canvas').waitFor()
  await screenshot('Vorschlag')
  await submit()
  assert.ok((await save()).design.pages[0].elements.some((e) => e.text === 'Berlin, 12. Juni'))
  await studio('draft')
  await submit()
  await at('#proof canvas').waitFor()
  await submit()
  assert.equal((await save()).design.name, 'Studio')
  console.log('✓ Briefing und OpenTempl-Entwurf als editierbare Ebenen')
  const png = await render('png', 'studio.png')
  await at('#image-input').setInputFiles({ name: 'studio.png', mimeType: 'image/png', buffer: png })
  await prop('mask').selectOption('heart')
  await prop('cropZoom').press('ArrowRight')
  await prop('cutout').press('ArrowRight')
  const img = (await save()).design.pages[0].elements.at(-1)
  assert.equal(img.mask, 'heart')
  assert.ok(img.cropZoom > 1 && img.cutout > 0)
  await render('vectorpdf', 'photo.pdf')
  console.log('✓ Freistellen, Maske und Ausschnitt')
  await act('tool:motion')
  const ff = (...args) =>
    spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8' })
  if (!ff('-version').error) {
    const v = ff(
      '-f',
      'lavfi',
      '-i',
      'testsrc2=s=320x200:r=20:d=2',
      '-c:v',
      'libvpx-vp9',
      'test-results/clip.webm',
    )
    assert.equal(v.status, 0, v.stderr)
    const a = ff('-f', 'lavfi', '-i', 'sine=frequency=600:duration=2', 'test-results/tone.wav')
    assert.equal(a.status, 0, a.stderr)
    for (const file of ['clip.webm', 'tone.wav']) {
      await at('#media-input').setInputFiles('test-results/' + file)
      await at('.layer .entry[title="' + file + '"]').waitFor()
      await studio('trim')
      await field('start').fill('0.2')
      await field('end').fill('1.5')
      await field('match').check()
      await submit()
    }
    const media = await save()
    assert.equal(media.images.length, 3)
    await at('#project-input').setInputFiles({
      name: 'test.cdesign.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(media)),
    })
    await at('.layer .entry[title="tone.wav"]').waitFor()
  }
  await studio('timing')
  await field('duration').fill('1.6')
  await submit()
  await studio('auto')
  await studio('play')
  await at('#replay:enabled').waitFor()
  assert.equal(await at('[role=alert]:visible').count(), 0)
  await close()
  const video = await render('movie', 'movie.webm')
  assert.ok(video.length > 1500)
  if (existsSync('test-results/tone.wav') && !ff('-version').error) {
    const analysis = ff(
      '-loglevel',
      'info',
      '-i',
      'test-results/movie.webm',
      '-af',
      'volumedetect',
      '-f',
      'null',
      '-',
    )
    assert.equal(analysis.status, 0)
    assert.match(analysis.stderr, /Video: vp[89]/)
    assert.match(analysis.stderr, /Audio: opus/)
    assert.match(analysis.stderr, /mean_volume: -[1234]?[0-9]\./)
  }
  console.log('✓ Animation und Film', video.length)
  assert.deepEqual(errors, [])
} catch (err) {
  console.error((await at('#modal').textContent()).slice(-540))
  await screenshot('studio-failure')
  throw err
} finally {
  await browser.close()
}
