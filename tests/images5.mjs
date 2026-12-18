import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 920 } })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message.slice(0, 200))
})
page.setDefaultTimeout(7500)
const first = (q) => page.locator(q).first()
const click = (k) => first('[data-act="' + k + '"]:visible').click()
const field = (k) => first('#modal [name="' + k + '"]')
const submit = () => first('#modal button[type=submit]').click()
const close = () => page.keyboard.press('Escape')
async function download(action) {
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 24000 }), action()])
  return readFile(await file.path())
}
const save = async () => JSON.parse(await download(() => click('save'))).design
const element = async () => (await save()).pages[0].elements.at(-1)
const tone = (key, c) => first('[data-brand-for="' + key + '"] [data-brand-color="' + c + '"]:visible')
async function exportPixel(e) {
  await click('export')
  await field('type').selectOption('png')
  const png = await download(submit)
  return page.evaluate(
    async ({ data, x, y }) => {
      const img = new Image()
      img.src = 'data:image/png;base64,' + data
      await img.decode()
      const canvas = document.createElement('canvas'),
        ctx = canvas.getContext('2d')
      ctx.drawImage(img, -Math.floor(x), -Math.floor(y))
      return [...ctx.getImageData(0, 0, 1, 1).data]
    },
    { data: png.toString('base64'), x: e.x + e.width / 2, y: e.y + e.height / 2 },
  )
}
async function drag(x, y, dx, dy) {
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 10 })
  await page.mouse.up()
}
try {
  await page.goto(process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href, {
    timeout: 60000,
  })
  await first('body[data-ready]').waitFor()
  await click('file')
  await click('new')
  await submit()
  await click('tool:business')
  await click('studio:brand')
  const color = '#921451'
  await field('c0').fill(color)
  await field('apply').uncheck()
  await submit()
  await tone('background', color).click()
  assert.equal((await save()).pages[0].background.color, color)
  assert.equal(await tone('background', color).getAttribute('aria-pressed'), 'true')
  await click('paint:gradient')
  await tone('to', color).click()
  assert.equal((await save()).pages[0].background.to, color)
  await click('tool:elements')
  await click('pro:qr')
  await tone('ink', color).click()
  assert.equal(await field('ink').inputValue(), color)
  assert.equal(await tone('ink', color).getAttribute('aria-pressed'), 'true')
  await close()
  console.log('✓ Markenfarben für Hintergrund, Verlauf und QR-Dialog')
  await click('pro:frame')
  await field('mask').selectOption('circle')
  await submit()
  assert.equal(await page.locator('[data-act=crop]:visible').count(), 0)
  const data = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 400
    c.height = 200
    const ctx = c.getContext('2d')
    for (const [color, x, width] of [
      ['red', 0, 180],
      ['lime', 180, 40],
      ['blue', 220, 180],
    ]) {
      ctx.fillStyle = color
      ctx.fillRect(x, 0, width, 200)
    }
    return c.toDataURL().split(',')[1]
  })
  await first('#image-input').setInputFiles({
    name: 'streifen.png',
    mimeType: 'image/png',
    buffer: Buffer.from(data, 'base64'),
  })
  const crop = first('#inspector [data-act=crop]')
  await crop.waitFor()
  const original = await element()
  assert.deepEqual(await exportPixel(original), [0, 255, 0, 255])
  await crop.click()
  const box = first('#crop-box'),
    slider = first('#crop-zoom')
  await slider.press('End')
  assert.equal(await slider.inputValue(), '6')
  await first('#crop-reset').click()
  assert.equal(await slider.inputValue(), '1')
  assert.ok(await first('#modal [type=submit]').isDisabled())
  await slider.press('End')
  await close()
  assert.deepEqual(await element(), original)
  await crop.click()
  const rect = await box.boundingBox()
  const grip = await first('#crop-box [data-corner=nw]').boundingBox()
  await drag(grip.x + grip.width / 2, grip.y + grip.height / 2, rect.width * 0.4, rect.height * 0.4)
  const zoom = Number(await slider.inputValue())
  assert.ok(zoom > 1.5 && zoom < 1.8)
  await drag(rect.x + rect.width / 2, rect.y + rect.height / 2, rect.width * 0.8, 0)
  await submit()
  const cropped = await element()
  assert.equal(cropped.cropZoom, zoom)
  assert.ok(cropped.cropX < 35)
  for (const key of ['mask', 'id', 'x', 'y', 'width', 'height', 'src', 'frame'])
    assert.equal(cropped[key], original[key])
  assert.deepEqual(await exportPixel(cropped), [255, 0, 0, 255])
  await click('undo')
  assert.deepEqual(await element(), original)
  await click('redo')
  assert.deepEqual(await element(), cropped)
  assert.deepEqual(errors, [])
  console.log(
    '✓ Runder Rahmen, Griffe, Verschieben, Zoom, Zurücksetzen, Abbruch, Übernahme, PNG-Pixel und Verlauf',
  )
} finally {
  await browser.close()
}
