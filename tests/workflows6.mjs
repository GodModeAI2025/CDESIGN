import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const p = await browser.newPage({ viewport: { width: 1440, height: 940 }, serviceWorkers: 'block' })
p.setDefaultTimeout(12500)
const errors = []
p.on('pageerror', (err) => errors.push(err.message))
const at = (q) => p.locator(q).first()
const click = (id) => at('[data-act="' + id + '"]:visible').click()
const field = (k) => at('#modal [name="' + k + '"]')
const prop = (k) => at('#inspector [data-prop="' + k + '"]')
async function submit() {
  await at('#modal [type=submit]').click()
  await at('#modal').waitFor({ state: 'hidden' })
}
async function download(id) {
  const [dl] = await Promise.all([p.waitForEvent('download'), click(id)])
  return JSON.parse(await readFile(await dl.path()))
}
const doc = async () => (await download('save')).design
const close = async () => {
  await p.keyboard.press('Escape')
  await at('#modal').waitFor({ state: 'hidden' })
}
try {
  await p.goto(process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href, { timeout: 60000 })
  await at('body[data-ready]').waitFor()
  const styles = ['minimal', 'serif', 'type', 'dark', 'light', 'series']
  const shapes = ['match', 'portrait', 'landscape', 'square']
  for (const [id, values] of [
    ['style', styles],
    ['shape', shapes],
  ]) {
    for (const v of values) {
      await at('#template-' + id).selectOption(v)
      const count = Number(await at('#count').textContent())
      assert.ok(count > 0 && count < 374, v + ' ' + count)
      assert.equal(await p.locator('#gallery .tile').count(), count)
    }
    await at('#template-' + id).selectOption('')
  }
  assert.equal(+(await at('#count').textContent()), 374)
  console.log('✓ 6 Stilfilter und 4 Formatfilter, Rückkehr zu 374 Vorlagen')
  await click('file')
  await click('new')
  await submit()
  await click('tool:text')
  for (let i = 0; i < 2; i++) {
    await click('add:text')
    await prop('fontSize').fill('5')
    await prop('fontSize').press('Tab')
  }
  const before = await doc()
  await click('tool:business')
  await click('studio:check')
  await at('#fix-all').click()
  assert.ok((await doc()).pages[0].elements.every((e) => e.fontSize > 5))
  await click('undo')
  assert.deepEqual((await doc()).pages, before.pages)
  console.log('✓ Designcheck korrigiert zwei Ebenen mit einem Rückgängig-Schritt')
  await click('blankpage')
  await click('prev')
  await click('selectAll')
  const both = await doc()
  await click('distribute')
  await at('#move-pages').click()
  assert.ok(await at('#modal [type=submit]').isDisabled())
  const from = await at('#move-source canvas').boundingBox(),
    to = await at('#move-targets canvas').boundingBox()
  await p.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await p.mouse.down()
  await p.mouse.move(to.x + to.width * 0.3, to.y + to.height * 0.45, { steps: 10 })
  await p.mouse.up()
  await submit()
  const moved = await doc()
  assert.deepEqual(
    moved.pages.map((t) => t.elements.length),
    [0, 2],
  )
  assert.deepEqual(
    moved.pages[1].elements.map((x) => x.id),
    both.pages[0].elements.map((x) => x.id),
  )
  assert.notEqual(moved.pages[1].elements[0].x, both.pages[0].elements[0].x)
  await click('undo')
  assert.deepEqual((await doc()).pages, both.pages)
  await click('selectAll')
  await click('distribute')
  await at('#move-pages').click()
  await at('#move-targets button').click()
  await submit()
  assert.deepEqual((await doc()).pages[1].elements, both.pages[0].elements)
  console.log('✓ Zwei Ebenen zwischen Seiten gezogen, rückgängig und per Klick positionsgleich verschoben')
  await click('selectAll')
  await click('group')
  await click('copypage')
  await click('prev')
  await click('selectAll')
  await click('distribute')
  await at('#move-pages').click()
  await at('[data-destination="2"]').click()
  await submit()
  const grouped = (await doc()).pages[2].elements
  assert.equal(grouped.length, 4)
  assert.ok(grouped.every((e) => e.groupId))
  assert.equal(grouped[0].groupId, grouped[1].groupId)
  assert.equal(grouped[2].groupId, grouped[3].groupId)
  assert.notEqual(grouped[0].groupId, grouped[2].groupId)
  console.log('✓ Auf der duplizierten Zielseite bleiben beide Gruppen getrennt')
  await click('tool:text')
  await click('pro:fonts')
  await field('fontFile').setInputFiles('node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2')
  await submit()
  const font = (await doc()).fonts[0].family
  await click('tool:business')
  await click('studio:brand')
  await field('font').selectOption('Inter')
  await field('heading').selectOption('Inter')
  for (let i = 4; i < 24; i++) await at('#add-tone').click()
  assert.ok(await at('#add-tone').isDisabled())
  await at('#remove-tone').click()
  await field('c22').fill('#105590')
  await submit()
  await click('pro:kits')
  const kit = await download('pack')
  assert.deepEqual(kit.fonts, [])
  assert.equal(kit.brand.colors.length, 23)
  assert.equal(kit.brand.colors.at(-1), '#105590')
  await close()
  await click('studio:brand')
  await field('heading').selectOption(font)
  await submit()
  await click('pro:kits')
  assert.equal((await download('pack')).fonts[0].family, font)
  await at('[data-kitfont]').uncheck()
  assert.deepEqual((await download('pack')).fonts, [])
  await close()
  console.log('✓ 24 Markenfarben, ungenutzte Schrift ausgeschlossen, Markenschrift ein- und abwählbar')
  await p.setViewportSize({ width: 390, height: 844 })
  await at('#legal-links [data-lang=en]').click()
  await click('tool:templates')
  assert.equal(await at('#template-style option').innerText(), 'All styles')
  await click('tool:business')
  await click('studio:brand')
  assert.equal(await at('#add-tone').innerText(), 'Add color')
  assert.ok(await at('#modal').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  assert.deepEqual(errors, [])
  console.log('✓ English filters and brand controls at 390 px')
} finally {
  await browser.close()
}
