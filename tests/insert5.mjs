import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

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
page.setDefaultTimeout(18000)
const click = (k) =>
  page
    .locator('[data-act="' + k + '"]:visible')
    .first()
    .click()
async function start(tool) {
  await click('file')
  await click('new')
  await page.locator('#modal [type=submit]').click()
  await click('tool:' + tool)
}
async function save(count) {
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), click('save')])
  const doc = JSON.parse(await readFile(await file.path())).design
  const elements = doc.pages[0].elements
  assert.equal(elements.length, count)
  assert.equal(new Set(elements.map((e) => e.id)).size, count)
  assert.ok(elements.every((e) => e.visible && e.width > 0))
  return doc
}
async function tiles(prefix, count) {
  const buttons = page.locator('#library .tool-item[data-act^="' + prefix + ':"]')
  const data = await buttons.evaluateAll((list) =>
    list.map((el) => ({
      key: el.dataset.act.split(':')[1],
      text: el.innerText.trim(),
      path: el.querySelector('path')?.getAttribute('d'),
    })),
  )
  assert.equal(data.length, count, prefix)
  // Address by index so duplicate stickers are independently exercised.
  for (let i = 0; i < count; i++) await buttons.nth(i).click()
  return data
}
try {
  await page.goto(process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href, {
    timeout: 60000,
  })
  await page.locator('body[data-ready]').waitFor()
  await start('elements')
  const shapes = await tiles('add', 7)
  assert.deepEqual(
    shapes.map((x) => x.key),
    ['rect', 'ellipse', 'star', 'triangle', 'polygon', 'line', 'arrow'],
  )
  const graphics = await tiles('graphic', 21)
  const elements = (await save(28)).pages[0].elements
  shapes.forEach(({ key }, i) => {
    assert.equal(elements[i].type, key === 'arrow' ? 'line' : key)
    if (elements[i].type === 'line') assert.equal(elements[i].arrowEnd, key === 'arrow')
  })
  graphics.forEach(({ path }, i) => {
    const graphic = elements[shapes.length + i]
    assert.equal(graphic.type, 'path')
    assert.ok(path)
    assert.equal(graphic.pathData, path)
  })
  console.log('✓ 7 Formen und 21 Grafiken mit ihren jeweiligen Pfaddaten')
  await start('elements')
  const stickers = await tiles('emoji', 96)
  const emoji = (await save(stickers.length)).pages[0].elements
  stickers.forEach(({ text }, i) => {
    assert.equal(emoji[i].type, 'sticker')
    assert.equal(emoji[i].char, text)
  })
  console.log('✓ 96 Sticker einschließlich Varianten mit mehreren Unicode-Zeichen')
  await start('text')
  await click('add:text')
  const styles = await tiles('text', 7)
  const doc = await save(8)
  const fonts = ['Inter', 'Manrope', 'Inter', 'Playfair Display', 'Caveat', 'Anton', 'DM Mono']
  const sizes = [0.14, 0.085, 0.045, 0.115, 0.13, 0.15, 0.06]
  assert.deepEqual(
    styles.map((s) => s.text),
    ['Titel', 'Untertitel', 'Fließtext', 'Editorial', 'Notiz', 'Poster', 'Code'],
  )
  doc.pages[0].elements.forEach((text, i) => {
    const idx = Math.max(0, i - 1)
    assert.equal(text.type, 'text')
    assert.equal(text.text, 'Dein Text')
    assert.equal(text.fontFamily, fonts[idx])
    assert.equal(text.bold, [0, 1, 4].includes(idx))
    assert.equal(text.fontSize, Math.round(Math.min(doc.width, doc.height) * sizes[idx]))
  })
  console.log('✓ Text hinzufügen und 7 Schriftstile mit Schriftart, Größe und Fettung')
  await start('models')
  const kinds = ['knot', 'twist', 'ring', 'bloom', 'orb', 'coil']
  const palettes = ['Lagune', 'Lava', 'Chrom', 'Bonbon', 'Moos', 'Prisma']
  assert.equal(await page.locator('#library .tool-item').count(), kinds.length)
  for (const [i, kind] of kinds.entries()) {
    await click('model:' + kind)
    assert.equal(await page.locator('#inspector [data-act^="palette:"]').count(), palettes.length)
    // Prisma is the default, so deliberately change away before selecting it again.
    if (palettes[i] === 'Prisma') await click('palette:Lagune')
    await click('palette:' + palettes[i])
    await page.locator('#inspector [data-prop=finish]').selectOption(['Glanz', 'Satin', 'Rillen'][i % 3])
  }
  const sculptures = (await save(kinds.length)).pages[0].elements
  sculptures.forEach((el, i) => {
    assert.equal(el.type, 'sculpture')
    assert.equal(el.kind, kinds[i])
    assert.equal(el.palette, palettes[i])
    assert.equal(el.finish, ['Glanz', 'Satin', 'Rillen'][i % 3])
  })
  assert.deepEqual(errors, [])
  console.log('✓ 6 3D-Formen, 6 Paletten und 3 Oberflächen im gespeicherten Projekt')
} finally {
  await browser.close()
}
