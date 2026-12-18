import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'

// An isolated, nonpersistent profile keeps every local storage operation inside this test.
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const context = await browser.newContext({ viewport: { width: 1440, height: 920 } })
const page = await context.newPage()
page.setDefaultTimeout(12000)
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message.slice(0, 200))
})
const at = (q) => page.locator(q)
const action = (k) => '[data-act="' + k + '"]'
const click = (k) =>
  at(action(k) + ':visible')
    .first()
    .click()
const modal = at('#modal')
const field = (k) => modal.locator('[name="' + k + '"]')
const submit = modal.locator('[type=submit]')
const closed = () => modal.waitFor({ state: 'hidden' })
async function accept() {
  await submit.click()
  await closed()
}
async function close() {
  await page.keyboard.press('Escape')
  await closed()
}
async function fileMenu(k) {
  await click('file')
  await at('#file-menu ' + action(k)).click()
  await modal.waitFor()
}
async function blank() {
  await fileMenu('new')
  await accept()
}
async function save() {
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 24000 }), click('save')])
  return JSON.parse(await readFile(await file.path())).design
}
async function respond(button, message, value) {
  const reply = page.waitForEvent('dialog').then(async (dlg) => {
    if (dlg.message() !== message || dlg.type() !== (typeof value === 'string' ? 'prompt' : 'confirm')) {
      await dlg.dismiss()
      throw Error('Unerwartete Rückfrage ' + dlg.message())
    }
    if (value === false) await dlg.dismiss()
    else await dlg.accept(value)
  })
  await Promise.all([reply, button.click()])
}
const name = 'CDESIGN Bibliothek ' + Date.now()
try {
  await page.goto(process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href, {
    timeout: 60000,
  })
  await at('body[data-ready]').waitFor()
  const slugs = () => at('#gallery .tile').evaluateAll((list) => list.map((x) => x.dataset.slug))
  await at('#gallery .tile').first().waitFor()
  const all = await slugs()
  const cats = ['print', 'social', 'presentation', 'document', 'logo', 'thumbnail', 'all']
  const subsets = []
  for (const cat of cats) {
    await click('categories')
    assert.equal(await modal.locator('[data-act^="filter:"]').count(), cats.length)
    await modal.locator(action('filter:' + cat)).click()
    await closed()
    const found = await slugs()
    assert.equal(Number(await at('#count').innerText()), found.length)
    if (cat === 'all') assert.deepEqual(found, all)
    else {
      assert.ok(found.length > 0 && found.length < all.length, cat)
      subsets.push(...found)
    }
  }
  assert.deepEqual(subsets.sort(), [...all].sort())
  const search = at('#library input[type=search]')
  await search.fill(name)
  assert.equal((await slugs()).length, 0)
  await search.fill(all[0].toUpperCase())
  assert.ok((await slugs()).includes(all[0]))
  await search.fill('')
  for (const cat of ['print', 'social', 'all']) {
    await click('filter:' + cat)
    assert.ok(await at('.filters .on' + action('filter:' + cat)).isVisible())
  }
  assert.deepEqual(await slugs(), all)
  console.log('✓ 7 Kategoriefilter, Schnellfilter und Vorlagensuche für ' + all.length + ' Vorlagen')

  await fileMenu('pro:projects')
  await at('#auto').uncheck()
  await close()
  await blank()
  await click('rename')
  await field('name').fill(name)
  await accept()
  await click('tool:text')
  await click('add:text')
  await click('pro:fonts')
  assert.ok(await field('existing').isDisabled())
  assert.ok(await submit.isDisabled())
  const font = await readFile(
    new URL('../node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2', import.meta.url),
  )
  await field('fontFile').setInputFiles({ name: 'Testschrift.woff2', mimeType: 'font/woff2', buffer: font })
  await accept()
  const original = await save()
  const family = original.fonts[0].family
  assert.match(family, /^Local Testschrift /)
  assert.equal(original.pages[0].elements[0].fontFamily, family)
  assert.equal(original.fonts[0].src, 'data:font/woff2;base64,' + font.toString('base64'))
  await fileMenu('studio:versions')
  await field('label').fill(name)
  await field('template').check()
  await accept()
  await blank()
  await click('tool:text')
  await click('add:text')
  await click('pro:fonts')
  await field('existing').selectOption('font:' + family)
  await accept()
  const reused = await save()
  assert.deepEqual(reused.fonts, original.fonts)
  assert.equal(reused.pages[0].elements[0].fontFamily, family)
  console.log('✓ Schriftdatei eingebettet, Text zugewiesen und im nächsten Projekt wiederverwendet')

  await fileMenu('studio:versions')
  const template = at('#versions .saved').filter({ hasText: 'Vorlage · ' + name })
  await template.locator('button.outline').click()
  await closed()
  const copy = await save()
  assert.equal(copy.name, name + ' · Kopie')
  assert.deepEqual(copy.pages, original.pages)
  await fileMenu('studio:versions')
  await respond(template.locator(action('localDelete')), 'Diese lokale Kopie löschen?')
  await template.waitFor({ state: 'detached' })
  await close()
  await fileMenu('studio:versions')
  assert.equal(await template.count(), 0)
  await close()
  console.log('✓ Eigene Vorlage als unabhängige Kopie geöffnet und aus der lokalen Bibliothek gelöscht')

  await fileMenu('pro:assets')
  const files = ['Nord', 'Süd'].map((key) => name + ' ' + key + '.png')
  const buffer = await readFile(new URL('../apple-touch-icon.png', import.meta.url))
  await field('media').setInputFiles(
    files.map((filename) => ({ name: filename, mimeType: 'image/png', buffer })),
  )
  await submit.click()
  const assets = at('#assets article')
  await assets.nth(1).waitFor()
  await at('#search-assets').fill(' nORD ')
  assert.deepEqual(await at('#assets article:visible strong').allTextContents(), [files[0]])
  await at('#search-assets').fill('West')
  assert.equal(await at('#assets article:visible').count(), 0)
  assert.match(await at('#no-assets').innerText(), /Keine passenden Medien/)
  await at('#search-assets').fill('')
  for (const filename of files) {
    const item = assets.filter({ hasText: filename })
    await respond(item.locator(action('forget')), 'Medium aus der Bibliothek entfernen?')
    await item.waitFor({ state: 'detached' })
  }
  assert.ok(await at('#search-assets').isDisabled())
  await close()
  await fileMenu('pro:assets')
  await at('#no-assets').waitFor()
  assert.equal(await assets.count(), 0)
  await close()
  console.log('✓ Mehrfachimport, Mediensuche, leere Trefferliste und dauerhaftes Entfernen')

  await fileMenu('pro:projects')
  assert.equal(await at('#recent article').count(), 0)
  await click('snapshot')
  const project = at('#recent article').filter({ has: page.getByText(copy.name, { exact: true }) })
  await project.waitFor()
  await at('#query').fill('ohne Treffer')
  assert.equal(await project.count(), 0)
  await at('#query').fill(name.toUpperCase())
  const folder = 'Testordner 5'
  await respond(project.locator(action('move')), 'Ordnername eingeben oder leer lassen', folder)
  await project.locator('small').filter({ hasText: folder }).waitFor()
  const dir = at('#dir:enabled')
  await dir.selectOption('/' + folder)
  await project.locator(action('trash')).click()
  await project.waitFor({ state: 'detached' })
  await dir.selectOption('!')
  await project.getByRole('button', { name: 'Zurücklegen' }).click()
  await project.waitFor({ state: 'detached' })
  await dir.selectOption('/' + folder)
  await project.locator('small').filter({ hasText: folder }).waitFor()
  await close()
  await blank()
  await fileMenu('pro:projects')
  await project.getByRole('button', { name: 'Öffnen' }).click()
  await closed()
  assert.deepEqual(await save(), copy)
  await fileMenu('pro:projects')
  await project.locator(action('trash')).click()
  await project.waitFor({ state: 'detached' })
  await dir.selectOption('!')
  const remove = project.getByRole('button', { name: 'Endgültig löschen' })
  await respond(remove, 'Diese Arbeitskopie endgültig löschen?', false)
  assert.ok(await remove.isVisible())
  await respond(remove, 'Diese Arbeitskopie endgültig löschen?')
  await project.waitFor({ state: 'detached' })
  await close()
  await fileMenu('pro:projects')
  assert.equal(await project.count(), 0)
  await dir.selectOption('!')
  assert.equal(await project.count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    '✓ Projektkopie, Suche, Ordner, Papierkorb, Wiederherstellung mit Inhaltsvergleich und endgültiges Löschen der Testkopie',
  )
} finally {
  await browser.close()
}
