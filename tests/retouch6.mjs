import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { validRetouch } from '../src/retouch-data6.js'

const target = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
const url = /^(https?:|file:)/.test(target) ? target : pathToFileURL(target).href
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({
  viewport: { width: 1440, height: 940 },
  hasTouch: true,
  serviceWorkers: 'block',
})
page.setDefaultTimeout(15000)
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
page.on('request', (req) => {
  if (/^https?:/.test(req.url()) && req.url() !== url)
    errors.push('Unexpected request ' + new URL(req.url()).origin)
})
const el = (q) => page.locator(q).first()
const act = (k) => el('[data-act="' + k + '"]:visible').click()
const rt = (k) => el('#rt-' + k)
const click = (k) => rt(k).click()
const submit = () => el('#modal button[type=submit]').click()
const save = async () => {
  const [file] = await Promise.all([page.waitForEvent('download'), act('save')])
  return JSON.parse(await readFile(await file.path()))
}
const originalSrc = (project, src) => (typeof src === 'number' ? project.images[src] : src)
const element = (project) => project.design.pages[0].elements[0]
const open = async () => {
  await act('pro:retouch')
  await rt('mask').waitFor()
}
const pixel = (x = 100, y = 60) =>
  rt('photo').evaluate(
    async (c, [x, y]) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return [...c.getContext('2d').getImageData(x, y, 1, 1).data]
    },
    [x, y],
  )
const stroke = async (x, y, x2 = x, y2 = y) => {
  const rect = await rt('mask').boundingBox()
  const at = (u, v) => [rect.x + ((u + 0.5) * rect.width) / 200, rect.y + ((v + 0.5) * rect.height) / 120]
  await page.mouse.move(...at(x, y))
  await page.mouse.down()
  if (x2 !== x || y2 !== y) await page.mouse.move(...at(x2, y2), { steps: 6 })
  await page.mouse.up()
}
const hidden = () => el('#modal').waitFor({ state: 'hidden' })
const apply = async () => {
  await submit()
  await hidden()
}
const slider = async (key, value) =>
  rt(key).evaluate((t, v) => {
    t.value = v
    t.dispatchEvent(new Event('input', { bubbles: true }))
  }, value)
const green = [40, 180, 120, 255],
  red = [255, 0, 0, 255]
try {
  await page.goto(url, { timeout: 60000 })
  await el('body[data-ready]').waitFor()
  await act('file')
  await act('new')
  await apply()
  await act('tool:image')
  assert.ok(await el('[data-act="pro:retouch"]').isDisabled())
  const image = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 200
    c.height = 120
    const g = c.getContext('2d')
    g.fillStyle = 'rgb(40,180,120)'
    g.fillRect(0, 0, 200, 120)
    g.fillStyle = 'red'
    g.fillRect(94, 54, 12, 12)
    g.fillStyle = 'blue'
    g.fillRect(10, 10, 5, 5)
    return c.toDataURL()
  })
  await el('#image-input').setInputFiles({
    name: 'retouch.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image.split(',')[1], 'base64'),
  })
  await open()
  assert.deepEqual(await pixel(), red)
  assert.ok(await rt('undo').isDisabled())
  assert.ok(await rt('restore').isDisabled())
  assert.ok(await el('#modal [type=submit]').isDisabled())
  await slider('size', 30)
  await slider('block', 20)
  await stroke(12, 12)
  const blocked = await pixel(12, 12)
  assert.notDeepEqual(blocked, [0, 0, 255, 255])
  assert.notDeepEqual(blocked, green)
  await click('heal')
  assert.ok(await rt('block').isDisabled())
  await stroke(94, 60, 106, 60)
  assert.deepEqual(await pixel(), green)
  await click('before')
  assert.deepEqual(await pixel(), red)
  await click('before')
  assert.deepEqual(await pixel(), green)
  await click('restore')
  await stroke(100, 60)
  assert.deepEqual(await pixel(), red)
  await click('undo')
  assert.deepEqual(await pixel(), green)
  await click('redo')
  assert.deepEqual(await pixel(), red)
  await page.keyboard.press('Control+z')
  assert.deepEqual(await pixel(), green)
  assert.deepEqual(await pixel(12, 12), blocked)
  await click('plus')
  await click('pan')
  const start = await rt('view').evaluate((view) => view.scrollLeft)
  await stroke(100, 60, 107, 60)
  assert.ok((await rt('view').evaluate((view) => view.scrollLeft)) < start)
  assert.deepEqual(await pixel(), green)
  await click('minus')
  await click('plus')
  await click('fit')
  assert.ok(await rt('minus').isDisabled())
  console.log(
    '✓ Pixelpinsel, lokale Hintergrundrekonstruktion, Originalvergleich, Wiederherstellen, Strichverlauf und Zoom',
  )
  await rt('duo').check()
  await rt('low').fill('#000000')
  await rt('high').fill('#ffffff')
  const grey = await pixel()
  assert.equal(grey[0], grey[1])
  assert.equal(grey[1], grey[2])
  await click('swap')
  assert.equal((await pixel())[0], 255 - grey[0])
  await click('sample')
  assert.equal(await rt('sample').isDisabled(), true)
  await rt('low').fill('#000000')
  await rt('high').fill('#ffffff')
  await apply()
  const project = await save(),
    layer = element(project)
  const saved = { ...layer.retouch, source: originalSrc(project, layer.retouch.source) }
  assert.equal(saved.source, image)
  assert.ok(validRetouch(saved))
  assert.ok(!validRetouch({ ...saved, source: 'https://example.com/image.jpg' }))
  assert.ok(!validRetouch({ ...saved, strokes: [{ ...saved.strokes[0], path: [1] }] }))
  assert.ok(!validRetouch({ ...saved, duo: ['#000000', '<b>'] }))
  assert.deepEqual(
    saved.strokes.map((s) => s.tool),
    ['pixel', 'heal'],
  )
  assert.deepEqual(saved.duo, ['#000000', '#ffffff'])
  assert.notEqual(originalSrc(project, layer.src), image)
  await el('#project-input').setInputFiles({
    name: 'retouch.cdesign.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  })
  await el('#toast').filter({ hasText: 'Projekt geöffnet' }).waitFor()
  await act('select:' + layer.id)
  await open()
  assert.deepEqual(await pixel(), grey)
  await rt('duo').uncheck()
  assert.deepEqual(await pixel(), green)
  await click('undo')
  assert.deepEqual(await pixel(), red)
  await page.keyboard.press('Escape')
  await hidden()
  assert.deepEqual(element(await save()), layer)
  await open()
  await rt('high').fill('#ff0000')
  await apply()
  assert.deepEqual(element(await save()).retouch.duo, ['#000000', '#ff0000'])
  console.log(
    '✓ Zweitonfarben, erneutes Bearbeiten nach Speichern und Öffnen, Abbruch und Projektvalidierung',
  )
  await open()
  await page.setViewportSize({ width: 390, height: 844 })
  await el('#modal [data-lang=en]').click()
  assert.equal(await el('#modal-heading').innerText(), 'Retouch & duotone')
  assert.equal(await rt('heal').innerText(), 'Remove')
  assert.equal(await rt('reset').innerText(), 'Reset')
  assert.ok(await el('#modal').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  await click('reset')
  assert.deepEqual(await pixel(), red)
  await rt('heal').tap()
  await slider('size', 30)
  await rt('mask').tap()
  assert.deepEqual(await pixel(), green)
  await rt('undo').tap()
  assert.deepEqual(await pixel(), red)
  await apply()
  await act('file')
  const reset = await save()
  assert.ok(!element(reset).retouch)
  assert.equal(originalSrc(reset, element(reset).src), image)
  assert.deepEqual(errors, [])
  console.log('✓ 390 px, Touch-Pinsel, DE/EN, vollständiges Zurücksetzen auf die unveränderte Bildquelle')
} finally {
  await browser.close()
}
