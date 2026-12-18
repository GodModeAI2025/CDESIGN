import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const source = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
const url = /^(https?:|file:)\/\//i.test(source) ? new URL(source) : pathToFileURL(source)
url.hash = ''
url.search = ''
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})

// Keep expectations independent of the runtime dictionary.
const fileLabels = {
  commands: 'Search commands',
  new: 'New design',
  open: 'Open · PDF, PPTX, SVG …',
  'pro:projects': 'My projects',
  'pro:assets': 'Media library',
  'pro:team': 'Team & comments',
  'pro:plugins': 'Extensions',
  save: 'Save project',
  rename: 'Rename',
  'studio:versions': 'Versions & templates',
  'studio:layout': 'Grid & guides',
  'studio:check': 'Design check',
  'pro:variants': 'Size variants',
  resize: 'Resize',
  export: 'Export',
  help: 'Help',
}
const tools = {
  templates: 'Templates',
  elements: 'Elements',
  text: 'Text',
  image: 'Images',
  models: '3D objects',
  draw: 'Draw',
  business: 'Business',
  motion: 'Media',
  assist: 'AI Studio',
}

async function exercise(width, height) {
  const mobile = width === 390
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: mobile,
    isMobile: mobile,
    serviceWorkers: 'block',
  })
  const errors = []
  context.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)))
  context.setDefaultTimeout(12000)
  try {
    const page = await context.newPage()
    const hit = async (target) => (mobile ? target.tap() : target.click())
    const at = (sel) => page.locator(sel)
    const click = (sel) => hit(at(sel))
    const project = at('#project span')
    const modal = at('#modal')
    const title = at('#modal-heading')
    const header = (name) => 'header [data-act="' + name + '"]'
    const file = async (name) => {
      if (!(await at('#file-menu').isVisible())) await click(header('file'))
      await click('#file-menu [data-act="' + name + '"]')
    }
    const switchTo = async (language, parent = '#legal-links') => {
      const languageButton = at(parent + ' button[data-lang="' + language + '"]')
      assert.equal(await languageButton.getAttribute('aria-pressed'), 'false')
      await languageButton.focus()
      assert.ok(await languageButton.evaluate((b) => document.activeElement === b))
      if (mobile) await languageButton.tap()
      else await languageButton.press('Enter')
      assert.equal(await at('html').getAttribute('lang'), language)
      assert.equal(await languageButton.getAttribute('aria-pressed'), 'true')
      assert.ok(await page.evaluate(() => window.startDocument === document), 'Document was replaced')
    }
    const dismiss = async () => {
      await click('#modal .modal-head [data-act=close]')
      await modal.waitFor({ state: 'hidden' })
    }
    await page.goto(url.href, { timeout: 60000 })
    await at('body[data-ready]').waitFor()
    await page.evaluate(() => {
      window.startDocument = document
    })
    assert.equal(await at('html').getAttribute('lang'), 'de')
    assert.equal(await at(header('file')).getAttribute('aria-label'), 'Datei')
    const captions = () =>
      at('#file-menu button, header [data-act], nav [data-act], #legal-links a').evaluateAll((buttons) =>
        buttons.map((b) => [
          b.dataset.act || b.hash,
          b.getAttribute('aria-label'),
          b.title,
          b.matches('#project,#workspace-status') ? null : b.textContent.trim(),
        ]),
      )
    const german = await captions()
    const initial = await project.textContent()
    await switchTo('en')
    await switchTo('de')
    assert.deepEqual(await captions(), german)
    await switchTo('en')
    assert.equal(await at(header('file')).getAttribute('aria-label'), 'File')
    assert.equal(await at(header('undo')).getAttribute('aria-label'), 'Undo')
    assert.equal(await at(header('redo')).getAttribute('aria-label'), 'Redo')
    await click(header('file'))
    const menu = at('#file-menu [data-act]')
    assert.equal(await menu.count(), Object.keys(fileLabels).length)
    for (const [id, label] of Object.entries(fileLabels)) {
      const b = at('#file-menu [data-act="' + id + '"]')
      assert.equal((await b.textContent()).trim(), label, id)
      for (const attr of ['title', 'aria-label']) assert.equal(await b.getAttribute(attr), label, id)
    }
    await file('rename')
    assert.equal(await title.innerText(), 'Rename project')
    const name = at('#modal input[name=name]')
    await name.fill('Datei')
    await switchTo('de', '#modal .modal-head')
    assert.equal(await title.innerText(), 'Projekt umbenennen')
    assert.equal(await name.inputValue(), 'Datei')
    await switchTo('en', '#modal .modal-head')
    assert.equal(await name.inputValue(), 'Datei')
    await click('#modal [type=submit]')
    await modal.waitFor({ state: 'hidden' })
    assert.equal(await project.textContent(), 'Datei')
    await switchTo('de')
    assert.equal(await at(header('file')).getAttribute('aria-label'), 'Datei')
    await click(header('undo'))
    await page.waitForFunction((s) => document.querySelector('#project span').textContent === s, initial)
    await switchTo('en')
    await click(header('redo'))
    await page.waitForFunction(() => document.querySelector('#project span').textContent === 'Datei')
    await file('commands')
    const query = at('#command-query')
    await query.fill('Crop image')
    const crop = at('#command-list [data-command=crop]')
    assert.match(await crop.textContent(), /^Crop image/)
    assert.equal(await crop.isDisabled(), true)
    await switchTo('de', '#modal .modal-head')
    assert.equal(await query.inputValue(), 'Crop image')
    assert.match(await crop.textContent(), /^Bild zuschneiden/)
    await switchTo('en', '#modal .modal-head')
    await dismiss()
    await file('help')
    assert.equal(await title.innerText(), 'Using CDESIGN')
    await click('#modal [data-act=licenses]')
    assert.equal(await title.innerText(), 'Sources and licenses')
    assert.match(await at('#modal pre').textContent(), /MIT License/)
    await dismiss()
    console.log(
      '✓',
      width,
      '16 English file commands, accessible labels, rename, undo, redo, search and help',
    )

    await click('nav [data-act="tool:text"]')
    await click('#library [data-act="add:text"]')
    const input = at('#inspector textarea[data-prop=text]')
    assert.equal(await input.getAttribute('aria-label'), 'Edit text')
    await input.fill('Impressum')
    // Regenerate the layer list so both the title and the user text are checked.
    await click('#inspector [data-act="toggle:bold"]')
    const entry = at('#layers .layer.active .entry')
    for (const lang of ['de', 'en']) {
      await switchTo(lang)
      assert.equal(await input.inputValue(), 'Impressum')
      assert.equal(await input.getAttribute('aria-label'), lang === 'en' ? 'Edit text' : 'Text bearbeiten')
      assert.equal(await entry.getAttribute('title'), 'Impressum')
      assert.equal(await entry.locator('.truncate').textContent(), 'Impressum')
      assert.equal(await project.textContent(), 'Datei')
    }
    const [download] = await Promise.all([page.waitForEvent('download'), file('save')])
    const { design } = JSON.parse(await readFile(await download.path(), 'utf8'))
    assert.equal(design.name, 'Datei')
    assert.equal(design.pages[0].elements.at(-1).text, 'Impressum')
    console.log('✓', width, 'Project name and layer text preserved in the editor and saved file')

    const article = at('#legal-dialog article:visible')
    for (const [key, en, de, term] of [
      ['lizenzen', 'Sources and licenses', 'Quellen und Lizenzen', 'OpenDesign'],
      ['impressum', 'Legal notice', 'Impressum', 'Karlsruhe'],
      ['datenschutz', 'Privacy policy', 'Datenschutzerklärung', 'Google Fonts'],
      ['ki-hinweise', 'AI information', 'KI-Hinweise', 'API key'],
    ]) {
      await click('#legal-links a[href="#' + key + '"]')
      assert.equal(await article.locator('h1').innerText(), en)
      assert.ok((await article.innerText()).includes(term))
      if (key === 'datenschutz') {
        assert.match(await article.innerText(), /DM Sans and DM Serif Display fonts directly from GitHub Pages/)
      }
      assert.ok(await article.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
      await switchTo('de', '#legal-dialog')
      assert.equal(await article.locator('h1').innerText(), de)
      await switchTo('en', '#legal-dialog')
      assert.equal(await article.locator('h1').innerText(), en)
      await click('#legal-back')
      await at('#legal-dialog').waitFor({ state: 'hidden' })
    }
    assert.equal(await project.textContent(), 'Datei')
    console.log('✓', width, 'Legal notice, privacy policy, licenses and AI information in both languages')

    const second = await context.newPage()
    await second.goto(url.href + '?lang=en', { timeout: 60000 })
    await second.locator('body[data-ready]').waitFor()
    assert.equal(await second.locator('html').getAttribute('lang'), 'en')
    assert.equal(await second.locator('nav').getAttribute('aria-label'), 'Tools')
    assert.equal(
      await second.locator('#tools input[type=search]').getAttribute('placeholder'),
      'Search templates',
    )
    for (const [key, caption] of Object.entries(tools)) {
      const b = second.locator('nav [data-act="tool:' + key + '"]')
      assert.equal(await b.getAttribute('aria-label'), caption)
      assert.equal((await b.textContent()).trim(), caption)
      await hit(b)
      assert.equal(
        await second.locator('#tools h2').evaluate((h) => h.firstChild.textContent.trim()),
        caption,
      )
      await hit(second.locator('#tools [data-act=collapse]'))
    }
    await hit(second.locator('#legal-links [data-lang=de]'))
    assert.equal(await second.locator('html').getAttribute('lang'), 'de')
    assert.equal(await at('html').getAttribute('lang'), 'en')
    assert.equal(context.pages().length, 2)
    assert.deepEqual(errors, [])
    console.log('✓', width, 'Independent ?lang=en startup and all nine English tool panels')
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
