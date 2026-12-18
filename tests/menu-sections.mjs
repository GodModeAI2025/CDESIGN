import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const source = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
const url = /^(https?:|file:)\/\//i.test(source) ? source : pathToFileURL(source).href
const entries = [
  ['commands', /^Befehle suchen$/, '#command-query'],
  ['save'],
  ['new', /^Neues Design$/, '[name=preset]'],
  ['open'],
  ['pro:projects', /^Meine Projekte$/, '#dir'],
  ['pro:assets', /^Medienbibliothek$/, '[name=media]'],
  ['pro:team', /^Team & Kommentare$/, '#comment'],
  ['pro:plugins', /^Erweiterungen$/, '[name=plugin]'],
  ['rename', /^Projekt umbenennen$/, '[name=name]'],
  ['studio:versions', /^Versionen & Vorlagen$/, '[name=label]'],
  ['studio:layout', /^Raster & Hilfslinien$/, '[name=spacing]'],
  ['studio:check', /^Designcheck/, '#issues'],
  ['pro:variants', /^Formatvarianten$/, '#format-2 canvas'],
  ['resize', /^Format ändern$/, '[name=width]'],
  ['export', /^Exportieren$/, '[name=type]'],
  ['help', /^Arbeiten mit CDESIGN$/, '[data-act=licenses]'],
]
const areas = [
  ['templates', 'Vorlagen', '#gallery canvas'],
  ['elements', 'Elemente', '[data-act="add:rect"]'],
  ['text', 'Text', '[data-act="add:text"]'],
  ['image', 'Bilder', '[data-act="image"]'],
  ['models', '3D-Objekte', '[data-model] canvas'],
  ['draw', 'Zeichnen', '[data-act="pen"]'],
  ['business', 'Business', '[data-act="studio:table"]'],
  ['motion', 'Medien', '[data-act="studio:media"]'],
  ['assist', 'KI-Studio', '[data-act="studio:ai"]'],
]
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const failures = []
let passed = 0
async function exercise(width, height) {
  const mobile = width === 390
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: mobile,
    isMobile: mobile,
    acceptDownloads: true,
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  let step = 'Start'
  const problem = (msg) => {
    const text = width + ' ' + step + ' · ' + msg
    failures.push(text)
    console.error('✗', text)
  }
  page.on('pageerror', (e) => problem(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') problem(e.text().slice(0, 180))
  })
  page.on('dialog', async (d) => {
    problem('Unerwarteter Dialog ' + d.message())
    await d.dismiss()
  })
  const first = (s) => page.locator(s).first()
  const press = async (s) => (mobile ? first(s).tap() : first(s).click())
  const modal = first('#modal')
  const closed = () => modal.waitFor({ state: 'hidden' })
  const field = (name) => first('#modal [name="' + name + '"]')
  const submit = async () => {
    await press('#modal [type=submit]')
    await closed()
  }
  const clickFile = async () => {
    await press('[data-act=file]')
    await first('#file-menu').waitFor()
  }
  const menuButton = (key) => '#file-menu [data-act="' + key + '"]'
  const download = async (fn) => {
    const [item] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), fn()])
    assert.equal(await item.failure(), null)
    const file = await item.path()
    return { name: item.suggestedFilename(), buffer: await readFile(file) }
  }
  const allKeys = async (selector, expected) => {
    const keys = await page.locator(selector).evaluateAll((els) => els.map((e) => e.dataset.act))
    try {
      assert.deepEqual(keys.sort(), expected.map(([key]) => key).sort())
    } catch (e) {
      problem('Inventar ' + e.message)
    }
  }
  const checkPanel = async (sel) => {
    const dims = await first(sel).evaluate((el) => {
      const box = el.getBoundingClientRect()
      return [box.left, box.right, el.clientWidth, el.scrollWidth]
    })
    if (dims[0] < -1 || dims[1] > width + 1 || dims[3] > dims[2] + 1)
      problem('Horizontaler Überlauf bei ' + sel + ' · ' + dims.join(', '))
  }
  async function check(key, fn) {
    step = key
    const before = failures.length
    try {
      const result = await fn()
      if (before === failures.length) {
        passed++
        console.log('✓', width, step, result)
      }
    } catch (e) {
      problem(e.message.slice(0, 1400))
    } finally {
      if (await modal.isVisible()) await page.keyboard.press('Escape')
      if (await first('#file-menu').isVisible()) await press('[data-act=file]')
    }
  }
  try {
    await page.goto(url, { timeout: 60000 })
    await first('body[data-ready]').waitFor({ timeout: 20000 })
    console.log('CDESIGN', await first('.release').textContent(), width, height, mobile ? 'Touch' : 'Maus')
    await allKeys('#file-menu button', entries)
    await allKeys(
      'nav [data-act^="tool:"]',
      areas.map(([key]) => ['tool:' + key]),
    )
    let original
    for (const [key, title, child] of entries) {
      await check('Datei → ' + key, async () => {
        await clickFile()
        const click = () => press(menuButton(key))
        if (key === 'save') {
          original = await download(click)
          assert.match(original.name, /\.cdesign\.json$/)
          const obj = JSON.parse(original.buffer)
          assert.equal(obj.format, 'CDESIGN')
          assert.match(obj.design.name, /NOVA/)
          assert.ok(obj.design.pages[0].elements.length > 0)
          return original.name + ' · ' + original.buffer.length + ' Bytes'
        }
        if (key === 'open') {
          const [picker] = await Promise.all([page.waitForEvent('filechooser'), click()])
          assert.equal(await picker.element().getAttribute('id'), 'project-input')
          assert.ok(original, 'Projekt fehlt')
          await picker.setFiles({ ...original, mimeType: 'application/json' })
          await page.waitForFunction(() =>
            document.querySelector('#project span').textContent.includes('NOVA'),
          )
          return 'Dateiauswahl und geladenes Projekt NOVA'
        }
        await click()
        await modal.waitFor()
        await first('#file-menu').waitFor({ state: 'hidden' })
        const heading = await first('#modal-heading').innerText()
        assert.match(heading, title)
        await first('#modal ' + child).waitFor({ state: key === 'studio:check' ? 'attached' : 'visible' })
        await checkPanel('#modal')
        if (key === 'new') {
          await field('width').fill('720')
          await field('height').fill('480')
          await submit()
          assert.ok(!(await first('#project span').innerText()).includes('NOVA'))
          return heading + ' · leeres Projekt'
        }
        if (key === 'rename') {
          await field('name').fill('Menütest')
          await submit()
          assert.equal(await first('#project span').textContent(), 'Menütest')
          return heading + ' · Menütest'
        }
        if (key === 'studio:versions') {
          await field('label').fill('Prüfstand')
          await submit()
          await clickFile()
          await click()
          await page.locator('#versions .saved').filter({ hasText: 'Prüfstand' }).first().waitFor()
        }
        if (key === 'studio:layout') {
          await field('spacing').fill('35')
          await submit()
          await clickFile()
          await click()
          assert.equal(await field('spacing').inputValue(), '35')
        }
        if (key === 'pro:variants') assert.equal(await page.locator('#modal .variant canvas').count(), 3)
        if (key === 'resize') {
          await field('width').fill('600')
          await field('height').fill('420')
          await submit()
          return heading + ' · 600 × 420'
        }
        if (key === 'export') {
          await field('type').selectOption('png')
          const item = await download(submit)
          assert.match(item.name, /Menütest\.png$/)
          assert.equal(item.buffer.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
          assert.deepEqual([item.buffer.readUInt32BE(16), item.buffer.readUInt32BE(20)], [600, 420])
          return item.name + ' · PNG 600 × 420'
        }
        if (key === 'help') {
          await press('#modal [data-act=licenses]')
          assert.equal(await first('#modal-heading').innerText(), 'Quellen und Lizenzen')
          assert.ok((await first('#modal pre').textContent()).length > 100)
        }
        await press('#modal .modal-head [data-act=close]')
        await closed()
        return heading
      })
    }
    for (const [key, title, anchor] of areas) {
      await check('Werkzeuge → ' + key, async () => {
        const nav = 'nav [data-act="tool:' + key + '"]'
        await press(nav)
        await first('#tools').waitFor()
        assert.equal(await first('#tools h2').evaluate((h) => h.firstChild.textContent.trim()), title)
        assert.ok(await first(nav).evaluate((b) => b.classList.contains('on')))
        const content = first('#library ' + anchor)
        await content.waitFor()
        if (anchor.includes('canvas')) assert.ok(await content.evaluate((c) => c.width > 0 && c.height > 0))
        else assert.ok(await content.isEnabled())
        await checkPanel('#tools')
        await press('#tools [data-act=collapse]')
        await first('#tools').waitFor({ state: 'hidden' })
        return title
      })
    }
  } finally {
    await context.close()
  }
}
try {
  await exercise(1440, 940)
  await exercise(390, 844)
} finally {
  await browser.close()
}
const total = (entries.length + areas.length) * 2
console.log(passed + '/' + total + ' Menüs und Bereiche bestanden. Fehler ' + failures.length)
if (failures.length || passed !== total) process.exitCode = 1
