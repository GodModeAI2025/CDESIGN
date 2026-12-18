import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
const url = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []
async function check(width) {
  const page = await browser.newPage({
    viewport: { width, height: width === 1440 ? 960 : 844 },
    hasTouch: width < 600,
    isMobile: width < 600,
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(14000)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && req.url() !== url) errors.push(req.url())
  })
  const at = (q) => page.locator(q).first()
  const click = (q) => at(q).click()
  const act = (k) => click('[data-act="' + k + '"]:visible')
  const field = (k) => at('#modal [name="' + k + '"]')
  const open = async (section) => {
    await act('tool:elements')
    await act('pro:creative')
    await at('#c6-live canvas').waitFor()
    if (section !== 'styles') await click('[data-section="' + section + '"]')
    await checkWidth()
  }
  async function checkWidth() {
    assert.ok(
      await at('#modal').evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
      'Modal overflow at ' + width,
    )
  }
  async function save() {
    if (width < 600) await act('file')
    const [download] = await Promise.all([page.waitForEvent('download'), act('save')])
    return JSON.parse(await readFile(await download.path())).design
  }
  async function submit() {
    await click('#modal button[type=submit]')
    if (await at('#modal [role=alert]').isVisible()) throw Error(await at('#modal [role=alert]').innerText())
    await at('#modal').waitFor({ state: 'hidden' })
  }
  try {
    await page.goto(url, { timeout: 60000 })
    await at('body[data-ready]').waitFor()
    if (width < 600) {
      await open('styles')
      await click('#modal [data-lang=en]')
      assert.equal(await at('#modal-heading').innerText(), 'Creative tools')
      for (const section of ['pattern', 'devices', 'icons', 'styles']) {
        await click('[data-section="' + section + '"]')
        await checkWidth()
      }
      await click('[data-section=icons]')
      await field('query').fill('Haus')
      assert.equal(await at('[data-glyph=home]').innerText(), 'Home')
      await click('#modal [data-lang=de]')
      await click('[data-glyph=home]')
      assert.equal((await save()).pages[0].elements.at(-1).name, 'Haus')
      return console.log('✓ Creative tools on mobile, DE/EN switch and icon insertion')
    }
    await act('copypage')
    const before = await save()
    assert.equal(before.pages.length, 2)
    await open('styles')
    assert.equal(await page.locator('[data-pair]').count(), 6)
    for (const selector of ['preset', 'pair']) {
      const previews = new Set()
      for (let i = 0; i < 6; i++) {
        const button = at('[data-' + selector + '="' + i + '"]')
        await button.click()
        assert.equal(await button.getAttribute('aria-pressed'), 'true')
        previews.add(await at('#c6-live canvas').evaluate((c) => c.toDataURL()))
      }
      assert.equal(previews.size, 6, selector)
    }
    await field('mode').selectOption('colors')
    const photo = await page.evaluate(() => {
      const c = document.createElement('canvas'),
        g = c.getContext('2d')
      c.width = 100
      c.height = 100
      ;['#101020', '#1155dd', '#ff2255', '#22ee77', '#fffedd'].forEach((v, i) => {
        g.fillStyle = v
        g.fillRect(20 * i, 0, 20, 100)
      })
      return c.toDataURL().split(',')[1]
    })
    const upload = { name: 'colors.png', mimeType: 'image/png', buffer: Buffer.from(photo, 'base64') }
    await field('photo').setInputFiles(upload)
    await page.waitForFunction(() =>
      [...document.querySelectorAll('[data-tone]')].some((s) => s.value === '#ff2255'),
    )
    await field('remember').check()
    await submit()
    const colors = await save()
    assert.equal(colors.brand.colors.length, 5)
    assert.ok(colors.brand.colors.includes('#ff2255'))
    assert.deepEqual(colors.pages[0], before.pages[0])
    assert.notDeepEqual(colors.pages[1].background, before.pages[1].background)
    const strings = (p) => p.elements.filter((e) => e.type === 'text').map((e) => [e.text, e.fontFamily])
    assert.deepEqual(strings(colors.pages[1]), strings(before.pages[1]))
    await open('styles')
    await click('[data-pair="1"]')
    await field('scope').selectOption('all')
    await field('mode').selectOption('fonts')
    await submit()
    const styled = await save()
    for (const [i, p] of styled.pages.entries()) {
      assert.deepEqual(p.background, colors.pages[i].background)
      assert.ok(strings(p).some(([, font]) => font === 'Bebas Neue'))
    }
    await act('undo')
    assert.deepEqual(await save(), colors)
    console.log('✓ Photo palette, project colors, page scope, six font pairs and undo')
    await open('icons')
    assert.equal(await page.locator('[data-glyph]').count(), 562)
    const proof = await page.locator('[data-glyph] path').evaluateAll((nodes) => ({
      paths: new Set(nodes.map((n) => n.getAttribute('d'))).size,
      invalid: nodes.filter(
        (n) => !n.getTotalLength() || !/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$/.test(n.getAttribute('d')),
      ).length,
    }))
    assert.deepEqual(proof, { paths: 562, invalid: 0 })
    await field('query').fill('Herz')
    await field('ink').fill('#244880')
    await click('[data-glyph=heart]')
    const item = (await save()).pages[1].elements.at(-1)
    assert.equal(item.type, 'path')
    assert.equal(item.name, 'Herz')
    assert.equal(item.stroke, '#244880')
    console.log('✓ 562 unique icon paths, German search and saved contour')
    for (const pattern of ['dots', 'waves', 'mosaic', 'grid', 'lines', 'plus']) {
      await open('pattern')
      await click('[data-pattern="' + pattern + '"]')
      await field('patternScope').selectOption('all')
      await field('density').selectOption('16')
      await field('patternColor').fill('#443366')
      await submit()
      const doc = await save()
      for (const p of doc.pages) {
        assert.equal(p.elements[0].type, 'path')
        assert.equal(p.elements[0].fill, '#443366')
        assert.ok(p.elements[0].pathData.length < 100000)
      }
      await act('undo')
    }
    console.log('✓ Six patterns on both pages, editable paths')
    for (const kind of ['phone', 'tablet', 'laptop', 'browser']) {
      await open('devices')
      await click('[data-device="' + kind + '"]')
      await at('#c6-screen canvas').waitFor()
      if (kind !== 'phone') {
        await field('screen').setInputFiles(upload)
        await at('#c6-clear').waitFor()
      }
      await submit()
      const doc = await save()
      const items = doc.pages[1].elements
      const screen = items.at(-1)
      assert.equal(screen.frame, kind === 'phone' ? 'empty' : 'filled')
      assert.ok(screen.groupId && items.filter((e) => e.groupId === screen.groupId).length > 1)
      if (kind === 'phone') {
        const [picker] = await Promise.all([page.waitForEvent('filechooser'), act('pro:fillFrame')])
        await picker.setFiles(upload)
        await at('[data-act="pro:fillFrame"][title="Bild austauschen"]').waitFor()
        assert.equal((await save()).pages[1].elements.at(-1).frame, 'filled')
      }
    }
    console.log('✓ Four editable device groups and filling an empty screen')
  } finally {
    await page.close()
  }
}
try {
  await check(1440)
  await check(390)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
