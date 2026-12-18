import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
page.setDefaultTimeout(11000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text().slice(0, 148))
})
page.on('dialog', (d) => d.accept())
const at = (q) => page.locator(q).first(),
  el = (k) => at('[data-act="' + k + '"]:visible'),
  b = (k) => el(k).click()
const field = (k) => at('#modal [name="' + k + '"]'),
  prop = (k) => at('#inspector [data-prop="' + k + '"]')
const set = async (k, v) => {
  await prop(k).fill(String(v))
  await prop(k).press('Tab')
}
const submit = async () => {
  await at('#modal button[type=submit]').click()
  await at('#modal').waitFor({ state: 'hidden' })
}
let firstDownload = true
async function save() {
  if (firstDownload) {
    const [f] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), b('save')])
    firstDownload = false
    const saved = JSON.parse(await readFile(await f.path())).design
    // Repeated comparisons use the exact download blob without flooding
    // Chrome with dozens of downloads. Other suites exercise physical files.
    await page.evaluate(() => {
      const click = HTMLAnchorElement.prototype.click
      HTMLAnchorElement.prototype.click = function () {
        if (!this.download.endsWith('.cdesign.json')) return click.call(this)
        window.testProjectBlob = fetch(this.href).then((response) => response.json())
      }
    })
    return saved
  }
  await page.evaluate(() => {
    window.testProjectBlob = null
  })
  await b('save')
  const result = await page.evaluate(() => window.testProjectBlob)
  assert.equal(result?.format, 'CDESIGN')
  return result.design
}
const layers = async () => (await save()).pages[0].elements
const undo = async (expected) => {
  await b('undo')
  assert.deepEqual(await layers(), expected)
}
try {
  await page.goto(process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href, {
    timeout: 60000,
  })
  await at('body[data-ready]').waitFor()
  await b('file')
  await b('new')
  await submit()
  await b('tool:elements')
  for (const [x, y, width, height] of [
    [60, 115, 180, 180],
    [350, 450, 200, 250],
    [670, 890, 300, 330],
  ]) {
    await b('add:rect')
    for (const [key, value] of Object.entries({ x, y, width, height })) await set(key, value)
  }
  const base = await layers()
  const id = base[0].id
  for (let n = 0; n < 8; n++) {
    await b('selectAll')
    await b('alignMany:' + n)
    const a = await layers()
    const axis = n < 3 || n === 6 ? 'x' : 'y',
      size = axis === 'x' ? 'width' : 'height'
    if (n >= 6) assert.equal(a[1][axis] - a[0][axis] - a[0][size], a[2][axis] - a[1][axis] - a[1][size])
    else {
      const positions = a.map((e) => e[axis] + (e[size] * (n % 3)) / 2)
      assert.equal(new Set(positions).size, 1)
      assert.equal(
        positions[0],
        base[0][axis] + ((base[2][axis] + base[2][size] - base[0][axis]) * (n % 3)) / 2,
      )
    }
    await undo(base)
  }
  await b('select:' + id)
  await b('layername')
  await field('name').fill('Rechteck vorn')
  await submit()
  await b('up')
  assert.equal((await layers())[1].name, 'Rechteck vorn')
  await b('down')
  assert.equal((await layers())[0].id, id)
  assert.ok(await el('down').isDisabled())
  await b('visibility:' + id)
  assert.equal((await layers())[0].visible, false)
  await b('visibility:' + id)
  await b('lock:' + id)
  assert.equal((await layers())[0].locked, true)
  assert.ok(await el('remove').isDisabled())
  await b('lock:' + id)
  await b('multi:' + base[1].id)
  assert.equal(await page.locator('.layer.active').count(), 2)
  await b('multi:' + base[1].id)
  assert.equal(await page.locator('.layer.active').count(), 1)
  console.log(
    '✓ Alle acht Ausrichtungs- und Verteilungsbefehle, Ebenenname, Reihenfolge, Sperre, Sichtbarkeit und Mehrfachauswahl',
  )
  await b('add:line')
  for (const key of ['dashed', 'arrowStart', 'arrowEnd']) {
    await b('toggle:' + key)
    assert.equal((await layers()).at(-1)[key], true)
    await b('toggle:' + key)
    assert.equal((await layers()).at(-1)[key], false)
  }
  await b('remove')
  await b('add:ellipse')
  await b('duplicate')
  const before = await layers()
  const pair = before.slice(-2)
  for (const op of ['unite', 'subtract', 'intersect', 'exclude']) {
    await b('select:' + pair[0].id)
    await b('multi:' + pair[1].id)
    await b('pro:boolean')
    await field('op').selectOption(op)
    await submit()
    const result = await layers()
    assert.equal(result.length, before.length - 1)
    assert.equal(result.at(-1).type, 'path')
    assert.match(result.at(-1).pathData, /^M/)
    await undo(before)
  }
  await b('pro:path')
  const pixels = () => at('#curves').evaluate((canvas) => canvas.toDataURL())
  const original = await pixels()
  await b('seal')
  assert.notEqual(await pixels(), original)
  await b('seal')
  await b('edge')
  assert.ok(await el('edge').isDisabled())
  const sharp = await pixels()
  await b('smooth')
  assert.notEqual(await pixels(), sharp)
  assert.ok(await el('edge').isEnabled())
  await b('deletePoint')
  assert.ok(await el('deletePoint').isDisabled())
  await submit()
  assert.equal((await layers()).at(-1).type, 'path')
  console.log(
    '✓ Gestrichelte Linie, beide Pfeilenden, vier Formoperationen, Öffnen und Schließen, Ecke, Glätten und Anker entfernen',
  )
  await at('#image-input').setInputFiles('icons/cdesign-512.png')
  await prop('filter').waitFor()
  for (const key of ['filter', 'mask']) {
    const values = await prop(key)
      .locator('option')
      .evaluateAll((opts) => opts.map((o) => o.value))
    const seen = new Set()
    for (const option of values) {
      await prop(key).selectOption(option)
      const png = await at('#stage canvas').evaluate(async (canvas) => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        return canvas.toDataURL()
      })
      assert.ok(!seen.has(png), key + ' ' + option + ' war ohne sichtbare Wirkung')
      seen.add(png)
    }
    assert.equal((await layers()).at(-1)[key], values.at(-1))
    console.log('✓', seen.size, key, 'mit unterschiedlichen gerenderten Bildern')
  }
  for (const key of ['flipH', 'flipV']) {
    await b('toggle:' + key)
    assert.ok((await layers()).at(-1)[key])
  }
  console.log('✓ Bildfilter, Masken und beide Spiegelungen nach dem Speichern geprüft')
  await b('copypage')
  await b('pages')
  await at('[data-label="0"]').fill('A')
  await at('[data-label="0"]').blur()
  await b('right:0')
  assert.equal(await at('[data-label="1"]').inputValue(), 'A')
  await b('left:1')
  await b('page:0')
  await b('preview')
  await b('preview:1')
  await b('preview:0')
  const [popup] = await Promise.all([
    page.waitForEvent('popup'),
    at('#modal [data-act^="pro:present"]').click(),
  ])
  await popup.locator('canvas').waitFor()
  await b('forwardSlide')
  assert.match(await at('#slide').innerText(), /^2 \/ 2/)
  await b('backSlide')
  assert.match(await at('#slide').innerText(), /^1 \/ 2/)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !document.querySelector('#modal').open)
  assert.deepEqual(errors, [])
  console.log('✓ Beide Richtungen in Seitenübersicht, Vorschau und Referentenansicht')
} catch (error) {
  console.error(error.message.slice(0, 480), errors)
  await page.screenshot({ path: 'test-results/selection5-failure.png' })
  throw error
} finally {
  await browser.close()
}
