import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const p = await browser.newPage({ viewport: { width: 1440, height: 940 }, serviceWorkers: 'block' })
p.setDefaultTimeout(12500)
const errors = []
p.on('pageerror', (err) => errors.push(err.message))
const at = (sel) => p.locator(sel).first()
const click = (id) => at('[data-act="' + id + '"]:visible').click()
const field = (name) => at('#modal [name="' + name + '"]')
const submit = async () => {
  await at('#modal [type=submit]').click()
  await at('#modal').waitFor({ state: 'hidden' })
}
const download = async (id) => {
  const [file] = await Promise.all([p.waitForEvent('download'), click(id)])
  return JSON.parse(await readFile(await file.path()))
}
const project = async () => (await download('save')).design
const setKit = (kit) =>
  field('kit').setInputFiles({
    name: 'brand.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(kit)),
  })

try {
  await p.goto(process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href, { timeout: 60000 })
  await at('body[data-ready]').waitFor()
  const initial = await project()
  await click('tool:business')
  await click('studio:brand')
  for (let i = 0; i < 3; i++) await at('#remove-tone').click()
  assert.ok(await field('apply').isDisabled())
  assert.equal(await field('apply').isChecked(), false)
  await at('#brand-few-colors').waitFor()
  await at('#add-tone').click()
  assert.ok(await field('apply').isEnabled())
  await field('apply').check()
  await field('c1').fill(await field('c0').inputValue())
  assert.ok(await field('apply').isDisabled())
  await at('#remove-tone').click()
  await at('#brand-logo').setInputFiles(['icons/cdesign-512.png', 'apple-touch-icon.png'])
  await at('#modal [name=logoIndex]:enabled').waitFor()
  assert.equal(await field('logoIndex').inputValue(), '1')
  await submit()
  const saved = await project()
  assert.deepEqual(saved.pages, initial.pages)
  assert.equal(saved.brand.colors.length, 1)
  assert.equal(saved.brand.logoIndex, 1)
  await click('studio:brand')
  assert.equal(await field('logoIndex').inputValue(), '1')
  assert.ok(await field('apply').isDisabled())
  await field('logoIndex').selectOption('0')
  await field('saved').selectOption('brand:' + saved.brand.name)
  await at('#modal [name=saved]:enabled').waitFor()
  assert.equal(await field('logoIndex').inputValue(), '1')
  await submit()
  console.log('✓ Einfarbige und identische Farben geschützt, aktive Logoauswahl im Projekt und lokal erhalten')

  await click('pro:kits')
  const kit = await download('pack')
  assert.equal(kit.brand.logoIndex, 1)
  assert.equal(await at('[data-active-logo] img').getAttribute('src'), kit.brand.logos[1])
  await setKit({ ...kit, brand: { ...kit.brand, logoIndex: 2 } })
  await at('#modal [type=submit]').click()
  await at('#modal [role=alert]').waitFor()
  kit.brand.name = 'Missing font demo'
  kit.brand.font = 'Local Body'
  kit.brand.heading = 'Local Headline'
  kit.brand.colors.push('#ffffff')
  await setKit(kit)
  await submit()
  await click('studio:brand')
  assert.equal(await field('logoIndex').inputValue(), '1')
  assert.equal(await field('font').inputValue(), kit.brand.font)
  assert.equal(await field('heading').inputValue(), kit.brand.heading)
  assert.ok(await field('apply').isDisabled())
  await at('#modal [data-lang=en]').click()
  await p.getByText('Missing fonts', { exact: true }).waitFor()
  await submit()
  const imported = await project()
  assert.deepEqual(imported.brand, kit.brand)
  assert.deepEqual(imported.pages, initial.pages)
  await click('studio:brand')
  await field('saved').selectOption('brand:' + kit.brand.name)
  await at('#modal [name=saved]:enabled').waitFor()
  assert.equal(await field('heading').inputValue(), kit.brand.heading)
  await field('font').selectOption('Inter')
  assert.ok(await field('apply').isDisabled())
  await field('heading').selectOption('Anton')
  assert.ok(await field('apply').isEnabled())
  assert.ok(await at('#brand-missing-font').isHidden())
  await field('apply').check()
  await submit()
  const updated = await project()
  assert.equal(updated.brand.heading, 'Anton')
  assert.equal(updated.brand.font, 'Inter')
  assert.deepEqual(errors, [])
  console.log('✓ Logoindex im Paket geprüft, fehlende Schriften erhalten und bewusst ersetzt')
} finally {
  await browser.close()
}
