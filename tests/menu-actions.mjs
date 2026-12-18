import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const p = await browser.newPage({ viewport: { width: 1440, height: 940 } })
p.setDefaultTimeout(18000)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (e) => {
  if (e.type() === 'error') errors.push(e.text().slice(0, 200))
})
p.on('request', (r) => {
  if (/^https?:/.test(r.url()) && r.resourceType() !== 'document') errors.push(r.resourceType())
})
p.on('dialog', (d) => d.accept())
const first = (q) => p.locator(q).first(),
  el = (k) => first('[data-act="' + k + '"]:visible'),
  b = (k) => el(k).click()
const dlg = first('#modal'),
  submit = first('#modal [type=submit]'),
  field = (k) => first('#modal [name="' + k + '"]')
const close = async () => {
  await p.keyboard.press('Escape')
  await dlg.waitFor({ state: 'hidden' })
}
async function enabled(k, expected) {
  const target = typeof k === 'string' ? el(k) : k
  await target.waitFor({ state: 'attached' })
  assert.equal(await target.isEnabled(), expected, String(k))
}
const download = async (fn) => {
  const [f] = await Promise.all([p.waitForEvent('download'), fn()])
  return readFile(await f.path())
}
const save = async () => JSON.parse(await download(() => b('save'))).design
const headings = {
  'pro:frame': 'Bildrahmen einfügen',
  'pro:path': 'Bézierpfad',
  'pro:qr': 'QR-Code erstellen',
  'pro:fonts': 'Eigene Schriften',
  'pro:find': 'Suchen und Ersetzen',
  'pro:projects': 'Meine Projekte',
  'pro:team': 'Team & Kommentare',
  'studio:table': 'Tabelle',
  'studio:chart': 'Diagramm',
  'studio:brand': 'Marken verwalten',
  'studio:series': 'Serie aus CSV',
  'studio:versions': 'Versionen & Vorlagen',
  'pro:kits': 'Markenpakete',
  'pro:creative': 'Kreativwerkzeuge',
  'pro:plugins': 'Erweiterungen',
  'studio:layout': 'Raster & Hilfslinien',
  'studio:check': 'Designcheck',
  'pro:timeline': 'Zeitleiste & Musik',
  'pro:voice': 'Sprachaufnahme',
  'pro:assets': 'Medienbibliothek',
  'studio:timing': 'Dauer & Übergang',
  'studio:notes': 'Sprechnotizen',
  'studio:play': 'Wiedergabe',
  'studio:ai': 'Design entwerfen',
  'pro:aiSettings': 'KI einrichten',
  'pro:editAI': 'Design per Anweisung bearbeiten',
  'pro:translate': 'Gesamtes Design übersetzen',
  'pro:generate': 'Bild, Grafik oder Video erstellen',
  'studio:draft': 'OpenTempl & MCP',
  'pro:photo': 'Fotowerkzeuge',
  'pro:retouch': 'Retusche & Zweiton',
  'pro:onDevice': 'Lokale Bildmodelle',
  'pro:vision': 'Motiv und Text trennen',
}
const tested = new Set()
try {
  await p.goto(process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href, { timeout: 60000 })
  await first('body[data-ready]').waitFor()
  await b('file')
  await b('new')
  await submit.click()
  await enabled('selectAll', false)
  await b('tool:motion')
  for (const k of ['auto', 'clear']) await enabled('studio:' + k, false)
  await b('tool:image')
  await enabled('pro:photo', false)
  await enabled('pro:vision', false)
  const [picker] = await Promise.all([p.waitForEvent('filechooser'), b('image')])
  await picker.setFiles('icons/cdesign-512.png')
  await first('#library [data-act="pro:photo"]:enabled').waitFor()
  await enabled('selectAll', true)
  await enabled('pro:pasteFormat', false)
  await enabled(first('[data-prop=cropX]'), false)
  await first('[data-prop=cropZoom]').fill('2')
  await enabled(first('[data-prop=cropX]'), true)
  await b('pro:photo')
  await enabled('resetPhoto', false)
  await enabled(submit, false)
  await enabled(field('low'), false)
  await field('duo').check()
  await enabled(field('low'), true)
  await enabled(submit, true)
  await field('duo').uncheck()
  const c = await first('#retouch canvas').boundingBox()
  await p.mouse.move(c.x + 12, c.y + 12)
  await p.mouse.down()
  await p.mouse.move(c.x + 96, c.y + 96)
  await p.mouse.up()
  await enabled('resetPhoto', true)
  await b('resetPhoto')
  await enabled('resetPhoto', false)
  await close()
  console.log('✓ Leere Seite, Bildauswahl, Zweitonbild und Verpixelung')
  for (const section of ['image', 'elements', 'text', 'business', 'motion', 'assist']) {
    await b('tool:' + section)
    const actions = await p
      .locator('#library [data-act^="pro:"],#library [data-act^="studio:"]')
      .evaluateAll((list) => list.map((x) => x.dataset.act))
    for (const key of actions) {
      const item = first('#library [data-act="' + key + '"]')
      if (key === 'studio:media') {
        const [chooser] = await Promise.all([p.waitForEvent('filechooser'), item.click()])
        assert.equal(await chooser.element().getAttribute('id'), 'media-input')
        await chooser.setFiles([])
      } else if (key === 'studio:auto' || key === 'studio:clear') {
        await item.click()
        await enabled('studio:clear', key === 'studio:auto')
        assert.equal(!!(await save()).pages[0].elements[0].animation, key === 'studio:auto')
      } else if (key === 'pro:present') {
        const [screen] = await Promise.all([p.waitForEvent('popup'), item.click()])
        await screen.locator('canvas').waitFor()
        await close()
      } else {
        assert.ok(headings[key], key + ' ohne Prüferwartung')
        await item.click()
        await dlg.waitFor()
        assert.ok((await first('#modal-heading').innerText()).startsWith(headings[key]), key)
        if (key === 'pro:voice' || key === 'pro:assets' || key === 'pro:fonts' || key === 'pro:kits')
          await enabled(submit, false)
        if (key === 'pro:assets') await enabled(first('#search-assets'), false)
        if (key === 'studio:timing') {
          await field('transition').selectOption('none')
          await enabled(field('length'), false)
          await field('transition').selectOption('fade')
          await enabled(field('length'), true)
        }
        await close()
      }
      tested.add(key)
    }
  }
  for (const key of Object.keys(headings)) assert.ok(tested.has(key), key)
  console.log(
    '✓',
    tested.size,
    'verschiedene Werkzeugbefehle mit Dialog, Fenster, Dateiauswahl oder Projektänderung',
  )
  await b('tool:business')
  await b('pro:plugins')
  await enabled('removePlugin', false)
  await enabled('install', false)
  const file = await download(() => b('example'))
  await first('#pluginFile').setInputFiles({ name: 'local.json', mimeType: 'application/json', buffer: file })
  await enabled('install', true)
  await b('install')
  await first('#modal [data-act=removePlugin]:enabled').waitFor()
  assert.equal(await field('plugin').locator('option').count(), 2)
  await b('removePlugin')
  await p.waitForFunction(() => document.querySelector('[name=plugin]').options.length === 1)
  await enabled('removePlugin', false)
  await close()
  await b('studio:brand')
  await enabled('discardLogo', false)
  await enabled(field('addLogo'), false)
  await first('#brand-logo').setInputFiles(['icons/cdesign-512.png', 'apple-touch-icon.png'])
  await first('#modal [data-act=discardLogo]:enabled').waitFor()
  assert.equal(await field('logoIndex').inputValue(), '1')
  await b('discardLogo')
  await b('discardLogo')
  await enabled('discardLogo', false)
  await enabled(field('addLogo'), false)
  await first('#brand-logo').setInputFiles('apple-touch-icon.png')
  await field('addLogo').check()
  await field('apply').uncheck()
  await submit.click()
  await dlg.waitFor({ state: 'hidden' })
  const brand = await save()
  assert.equal(brand.brand.logos.length, 1)
  assert.equal(brand.pages[0].elements.length, 2)
  console.log('✓ Plugin installieren und entfernen, Markenlogos hinzufügen, entfernen und übernehmen')
  await b('pro:team')
  await enabled('join', false)
  await first('#comment').fill('Entwurf')
  await b('startLocal')
  await enabled('sync', false)
  assert.equal(await first('#comment').inputValue(), 'Entwurf')
  await b('leave')
  await enabled('startLocal', true)
  await close()
  await b('studio:table')
  await submit.click()
  await b('pro:cells')
  for (const key of ['Row', 'Col']) {
    while ((await p.locator('#cells [data-act^="drop' + key + ':"]').count()) > 1)
      await b('drop' + key + ':0')
    await enabled('drop' + key + ':0', false)
  }
  for (let i = 1; i < 12; i++) await b('colAdd')
  await enabled('colAdd', false)
  for (let i = 1; i < 40; i++) await b('rowAdd')
  await enabled('rowAdd', false)
  await close()
  await b('tool:elements')
  await b('pro:path')
  await b('deletePoint')
  await enabled('deletePoint', false)
  await close()
  await b('tool:text')
  await b('add:text')
  await b('pro:rich')
  await enabled('plain', false)
  await first('#words').evaluate((t) => t.setSelectionRange(0, 3))
  await submit.click()
  await enabled(first('[data-prop=curve]'), false)
  await b('pro:rich')
  await first('#words').evaluate((t) => t.select())
  await submit.click()
  await enabled('toggle:bold', false)
  assert.ok(await first('#style-hint').isVisible())
  await b('pro:rich')
  await b('plain')
  await enabled('toggle:bold', true)
  await enabled(first('[data-prop=curve]'), true)
  await first('[data-prop=curve]').fill('90')
  await enabled('pro:rich', false)
  await b('studio:animate')
  await enabled(field('direction'), false)
  await enabled(field('duration'), false)
  await field('kind').selectOption('pan')
  await enabled(field('direction'), true)
  await enabled(field('duration'), true)
  await close()
  console.log('✓ Team ohne Gegenstelle, Tabellengrenzen, Anker, Textstile und Animationsoptionen')
  await b('blankpage')
  await b('tool:motion')
  await b('pro:timeline')
  await field('duration0').fill('7')
  assert.match(await p.locator('.track small').nth(1).textContent(), /^7.0 /)
  await close()
  await b('prev')
  await b('preview')
  await b('preview:1')
  const [screen] = await Promise.all([
    p.waitForEvent('popup'),
    first('#modal [data-act^="pro:present"]').click(),
  ])
  await screen.locator('canvas').waitFor()
  assert.match(await first('#slide').innerText(), /^2 \/ 2/)
  await close()
  await b('export')
  assert.equal(await field('type').locator('option').count(), 11)
  await field('type').selectOption('zip')
  for (const format of ['png', 'jpeg', 'webp', 'svg']) {
    await field('format').selectOption(format)
    const quality = ['jpeg', 'webp'].includes(format)
    await enabled(field('quality'), quality)
    await enabled(field('scale'), format !== 'svg')
    assert.equal(await field('quality').isVisible(), quality)
    assert.equal(await field('scale').isVisible(), format !== 'svg')
  }
  const zip = await download(() => submit.click())
  assert.ok(zip.includes('001.svg'))
  console.log('✓ Zeitbereiche, Präsentation aus der zweiten Vorschauseite, ZIP-Unterformate und SVG-Datei')
  await dlg.waitFor({ state: 'hidden' })
  // A short silent 8 kHz, 16-bit mono track makes both play controls available.
  const wav = Buffer.alloc(8044)
  wav.write('RIFF')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(8000, 24)
  wav.writeUInt32LE(16000, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(wav.length - 44, 40)
  await first('#media-input').setInputFiles({ name: 'Stille.wav', mimeType: 'audio/wav', buffer: wav })
  const player = first('#inspector [data-act="studio:play"]')
  await player.waitFor()
  const togglePage = async (n) => {
    await b('pages')
    await b('hidden:' + n)
    await close()
  }
  await togglePage(0)
  await b('export')
  assert.equal(await field('type').inputValue(), 'pdf')
  for (const f of ['png', 'jpeg', 'webp', 'svg'])
    await enabled(field('type').locator('option[value=' + f + ']'), false)
  assert.ok((await download(() => submit.click())).toString('ascii', 0, 5) === '%PDF-')
  await dlg.waitFor({ state: 'hidden' })
  await togglePage(1)
  for (const on of [false, true]) {
    for (const key of ['preview', 'pro:present', 'export', 'save']) await enabled(key, on || key === 'save')
    await enabled(first('#library [data-act="studio:play"]'), on)
    await enabled(player, on)
    await b('file')
    await enabled(first('#file-menu [data-act="export"]'), on)
    await b('file')
    if (!on) await togglePage(0)
  }
  console.log('✓ Sichtbare Seiten, beide Abspiel- und Exportbefehle und gespeicherter PDF-Export')
  assert.deepEqual(errors, [])
} catch (err) {
  console.error(err.message.slice(0, 320))
  console.error(
    'Dialog',
    await p
      .locator('#modal-heading')
      .first()
      .textContent({ timeout: 500 })
      .catch(() => ''),
    'Fehler',
    errors,
  )
  throw err
} finally {
  await browser.close()
}
