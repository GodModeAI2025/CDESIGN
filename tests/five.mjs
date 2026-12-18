import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const url = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
const errors = []
async function setup(mobile = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 940 },
    hasTouch: mobile,
    isMobile: mobile,
  })
  page.setDefaultTimeout(13000)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 200))
  })
  page.on('dialog', (d) => d.accept())
  await page.goto(url, { timeout: 60000 })
  const at = (q) => page.locator(q).first(),
    btn = (k) => at('[data-act="' + k + '"]:visible'),
    b = (k) => btn(k).click()
  const modal = at('#modal'),
    close = async () => {
      await page.keyboard.press('Escape')
      await modal.waitFor({ state: 'hidden' })
    }
  const submit = async () => {
    await at('#modal [type=submit]').click()
    await modal.waitFor({ state: 'hidden' })
  }
  const field = (k) => at('#modal [name="' + k + '"]')
  const cmd = (k) => at('[data-command="' + k + '"]')
  const search = async (query = '') => {
    await page.keyboard.press('Control+k')
    await at('#command-query').fill(query)
  }
  const save = async () => {
    const [download] = await Promise.all([page.waitForEvent('download'), b('save')])
    return JSON.parse(await readFile(await download.path())).design
  }
  await at('body[data-ready]').waitFor()
  assert.equal(await at('.release').textContent(), '5.0')
  return { page, at, b, btn, modal, close, submit, field, cmd, search, save }
}
const { page, at, b, btn, modal, close, submit, field, cmd, search, save } = await setup()
async function shot(name) {
  if (process.env.SCREENSHOTS) await page.screenshot({ path: 'test-results/' + name + '.png' })
}
try {
  await mkdir('test-results', { recursive: true })
  await b('commands')
  await at('#command-query').waitFor()
  const all = await page.locator('[data-command]').evaluateAll((list) => list.map((x) => x.dataset.command))
  assert.equal(new Set(all).size, all.length)
  assert.ok(all.length >= 70)
  console.log(all.length, 'eindeutige Suchbefehle ohne Auswahl')
  await at('#command-query').fill('zuschneiden')
  assert.ok(await cmd('crop').isDisabled())
  assert.match(await cmd('crop').innerText(), /Bild/)
  await at('#command-query').fill('keinEintrag456')
  await page.keyboard.press('Enter')
  assert.ok(await modal.isVisible())
  await at('#command-query').fill('format')
  await shot('Suche5')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await at('#format-0 canvas').waitFor()
  await close()
  await page.keyboard.press('Meta+k')
  await at('#command-query').fill('schluessel')
  await cmd('pro:aiSettings').click()
  await at('#modal[open] #modal-heading').waitFor()
  assert.match(await at('#modal-heading').innerText(), /KI einrichten/)
  await close()
  await search('neues design')
  await page.keyboard.press('Enter')
  await field('width').fill('600')
  await field('height').fill('600')
  await submit()
  console.log('✓ Suchbegriffe, Hinweise, Tastatur, Formatvorschau und Dialogwechsel')
  await search('Rechteck')
  await cmd('add:rect').click()
  await b('tool:elements')
  await b('add:ellipse')
  await b('add:star')
  await b('add:triangle')
  const sheet = await at('#sheet').boundingBox()
  const { x, y, width, height } = sheet
  await page.mouse.click(x + 10, y + 10)
  await page.mouse.move(x + 8, y + 8)
  await page.mouse.down()
  await page.mouse.move(x + width - 8, y + height - 8, { steps: 10 })
  await page.mouse.up()
  assert.equal(await page.locator('.layer.active').count(), 4)
  const before = await save()
  await search('raster')
  await cmd('arrange').click()
  await field('columns').fill('2')
  await field('gap').fill('999')
  assert.ok(await at('#modal button[type=submit]').isDisabled())
  await field('gap').fill('16')
  await at('.arrange-preview canvas').waitFor()
  await shot('Raster5')
  await submit()
  const arranged = await save(),
    list = arranged.pages[0].elements
  assert.deepEqual(
    list.map((t) => t.id),
    before.pages[0].elements.map((t) => t.id),
  )
  assert.equal(new Set(list.map((e) => e.x)).size, 2)
  // A star and a triangle have different visible bounds within the same nominal square.
  const centerY = (e) => {
    const n = e.type === 'triangle' ? 3 : e.type === 'star' ? (e.numPoints ?? 5) : 0
    return e.y + e.height * (n ? 0.25 + 0.25 * Math.cos(Math.PI / n) : 0.5)
  }
  assert.equal(list[0].y, list[1].y)
  for (const e of list.slice(2))
    assert.ok(Math.abs(centerY(e) - centerY(list[0]) - list[0].height - 16) < 0.02)
  assert.equal(list[1].x - list[0].x - list[0].width, 16)
  await b('undo')
  assert.deepEqual(await save(), before)
  await b('redo')
  assert.deepEqual(await save(), arranged)
  await page.mouse.click(x + width / 2 - (95 * width) / 600, y + height / 2 - (95 * height) / 600, {
    button: 'right',
  })
  await cmd('duplicate').click()
  assert.equal((await save()).pages[0].elements.length, 5)
  await b('undo')
  await b('blankpage')
  await b('blankpage')
  await b('prev')
  await b('prev')
  await b('selectAll')
  await b('group')
  const source = await save()
  await b('distribute')
  await at('#no-pages').click()
  assert.ok(await at('#modal [type=submit]').isDisabled())
  await at('[name=target][value="1"]').check()
  await submit()
  assert.deepEqual(
    (await save()).pages.map((p) => p.elements.length),
    [4, 4, 0],
  )
  await b('undo')
  assert.deepEqual(await save(), source)
  await b('selectAll')
  await search('alle seiten')
  await cmd('distribute').click()
  await at('#no-pages').click()
  await at('#all-pages').click()
  await submit()
  const copies = await save()
  assert.deepEqual(
    copies.pages.map((p) => p.elements.length),
    [4, 4, 4],
  )
  assert.equal(new Set(copies.pages.flatMap((p) => p.elements.map((e) => e.id))).size, 12)
  assert.equal(new Set(copies.pages.flatMap((p) => p.elements.map((e) => e.groupId))).size, 3)
  for (const p of copies.pages)
    assert.deepEqual(
      p.elements.map((e) => [e.x, e.y]),
      list.map((e) => [e.x, e.y]),
    )
  console.log('✓ Auswahlrahmen, Rechtsklick, Raster, alle und einzelne Zielseiten, Gruppen und Rückgängig')
  await b('file')
  await at('#file-menu [data-act=resize]').click()
  await field('width').fill('1200')
  await submit()
  const resized = await save()
  await b('delpage')
  const reduced = await save()
  assert.equal(reduced.pages.length, 2)
  await b('tool:templates')
  await b('template:0')
  await page.waitForFunction(() => document.querySelector('#project span').textContent.includes('NOVA'))
  const restore = async (reason, expected) => {
    await b('file')
    await at('#file-menu [data-act="pro:projects"]').click()
    await at('#recent article:has([data-act=backup]) [data-act=backup]').click()
    const label = await field('version').locator('option').allTextContents()
    assert.equal(label.length, 3)
    const n = label.findIndex((s) => s.includes(reason))
    assert.ok(n >= 0, label.join(' '))
    await field('version').selectOption(String(n))
    await submit()
    const actual = await save()
    assert.match(actual.name, /Wiederhergestellt/)
    assert.deepEqual({ ...actual, name: expected.name }, expected)
  }
  await restore('Vor Vorlagenwechsel', reduced)
  await restore('Vor Seitenlöschung', resized)
  await restore('Vor Formatänderung', copies)
  console.log('✓ Drei exakte Sicherungen in kurzer Folge als unabhängige Kopien wiederhergestellt')
  await b('file')
  await at('#file-menu [data-act="pro:projects"]').click()
  await at('#auto').uncheck()
  await close()
  await b('delpage')
  await b('file')
  await at('#file-menu [data-act="pro:projects"]').click()
  await at('#recent [data-act=backup]').click()
  assert.equal(await field('version').locator('option').count(), 3)
  await close()
  const m = await setup(true)
  const surface = await m.at('#sheet').boundingBox()
  const cx = Math.round(surface.x + surface.width / 2),
    cy = Math.round(surface.y + surface.height / 2)
  const cdp = await m.page.context().newCDPSession(m.page)
  const touch = (type, points = []) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((offset, id) => ({ id: id + 1, x: cx + offset, y: cy })),
    })
  const pct = async () => parseInt(await m.at('#percent').innerText())
  const initial = await pct()
  await touch('touchStart', [-30, 30])
  await touch('touchMove', [-65, 65])
  await touch('touchEnd')
  assert.ok((await pct()) > initial * 1.5)
  await m.b('fit')
  assert.equal(await pct(), initial)
  await touch('touchStart', [0])
  await m.at('#modal.quick-menu').waitFor()
  await touch('touchEnd')
  await m.cmd('inspect').click()
  await m.at('#inspector.open').waitFor()
  await m.b('deselect')
  await m.b('file')
  await m.at('#file-menu [data-act=commands]').tap()
  await m.at('#command-query').fill('Text hinzufügen')
  await m.cmd('add:text').tap()
  await m.at('#inspector textarea').waitFor()
  assert.equal(await m.page.locator('.layer').count(), 10)
  console.log('✓ Autosicherung deaktiviert, Zwei-Finger-Zoom, langes Drücken und mobile Befehlssuche')
  assert.deepEqual(errors, [])
} catch (err) {
  console.error(err.message.slice(0, 570), errors)
  console.error(
    'Dialog',
    await at('#modal')
      .textContent()
      .then((s) => s.slice(0, 320)),
  )
  await page.screenshot({ path: 'test-results/five-failure.png' })
  throw err
} finally {
  await browser.close()
}
