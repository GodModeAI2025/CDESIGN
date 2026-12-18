import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const dir = process.env.CDESIGN_MODELS
const url = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
})
const p = await browser.newPage({ viewport: { width: 1440, height: 940 }, serviceWorkers: 'block' })
p.setDefaultTimeout(18000)
const extra = []
p.on('request', (req) => {
  if (/^https?:/.test(req.url()) && req.url() !== url) extra.push(req.url())
})
p.on('pageerror', (err) => extra.push(err.message))
p.on('console', (e) => {
  if (e.type() === 'error') console.log(e.text().slice(0, 200))
})
const at = (q) => p.locator(q).first(),
  click = (id) => at('[data-act="' + id + '"]:visible').click()
const submit = () => at('#modal [type=submit]').click()
const field = (k) => at('#modal [name="' + k + '"]')
async function read() {
  const [dl] = await Promise.all([p.waitForEvent('download'), click('save')])
  return JSON.parse(await readFile(await dl.path())).design.pages[0].elements
}
async function load(kind, model) {
  await click('tool:image')
  await click('pro:onDevice')
  await field('analysis').selectOption(kind)
  await field('modelFile').setInputFiles(model)
  await submit()
  await p.locator('#analysis-result > *,#modal [role=alert]:visible').first().waitFor({ timeout: 75000 })
}
try {
  await p.goto(url, { timeout: 60000 })
  await at('body[data-ready]').waitFor()
  await click('file')
  await click('new')
  await submit()
  const png = await p.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 800
    c.height = 380
    const g = c.getContext('2d')
    g.fillStyle = 'white'
    g.fillRect(0, 0, c.width, c.height)
    g.fillStyle = 'black'
    g.font = 'bold 95px Arial'
    g.fillText('NOVA 2026', 120, 220)
    return c.toDataURL().split(',')[1]
  })
  const [picker] = await Promise.all([
    p.waitForEvent('filechooser'),
    click('tool:image').then(() => click('image')),
  ])
  await picker.setFiles({ name: 'poster.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  await at('#inspector [data-act=crop]').waitFor()
  await load('deu', {
    name: 'fake.traineddata',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('not a model'),
  })
  assert.match(await at('#modal [role=alert]').innerText(), /stimmt nicht/)
  await p.keyboard.press('Escape')
  console.log('✓ Unbekanntes Modell abgelehnt')
  if (dir) {
    await p.context().setOffline(true)
    for (const [kind, name] of [
      ['deu', 'deu.traineddata'],
      ['eng', 'eng.traineddata'],
      ['segment', 'u2netp.onnx'],
    ]) {
      const file = resolve(dir, name)
      await load(kind, file)
      const alert = at('#modal [role=alert]')
      if (await alert.isVisible()) throw Error(await alert.innerText())
      if (kind === 'segment') {
        const [min, max] = await at('#analysis-result canvas').evaluate((c) => {
          const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
          let min = 255,
            max = 0
          for (let i = 3; i < pixels.length; i += 4) {
            min = Math.min(min, pixels[i])
            max = Math.max(max, pixels[i])
          }
          return [min, max]
        })
        assert.ok(max > 160 && min < 40)
        await at('#rebuild-photo').check()
      } else assert.match(await at('#ocr-review').inputValue(), /NOVA\s*2026/i)
      await submit()
      await at('#modal').waitFor({ state: 'hidden' })
      const list = await read()
      assert.equal(list.at(-1).type, kind === 'segment' ? 'image' : 'text')
      assert.equal(list[0].visible, kind !== 'segment')
      if (kind === 'segment') assert.equal(list.length, 3)
      if (kind !== 'segment') assert.match(list.at(-1).text, /NOVA\s*2026/i)
      console.log('✓ offline', name, '→', list.at(-1).type)
      await click('undo')
      await at('.layer [data-act^="select:"]').click()
    }
  }
  assert.deepEqual(extra, [])
} finally {
  await browser.close()
}
