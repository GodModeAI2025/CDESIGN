import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const source = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
const url = /^(https?:|file:)\/\//i.test(source) ? source : pathToFileURL(source).href
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, acceptDownloads: true })
page.setDefaultTimeout(9500)
const errors = []
let current = 'Start'
page.on('pageerror', (e) => errors.push(current + ' · ' + e.message))
page.on('console', (e) => {
  if (e.type() === 'error') errors.push(current + ' · ' + e.text().slice(0, 200))
})
page.on('dialog', (d) => d.accept())
const at = (q) => page.locator(q).first()
const act = (id) => at('[data-act="' + id + '"]:visible').click()
const modal = at('#modal')
const field = (id) => at('#modal [name="' + id + '"]')
const hidden = () => modal.waitFor({ state: 'hidden' })
const close = async () => {
  await page.keyboard.press('Escape')
  await hidden()
}
const submit = async () => {
  await at('#modal [type=submit]').click()
  await hidden()
}
const heading = async (title) => {
  await page.waitForFunction(
    (t) => document.querySelector('#modal[open] #modal-heading')?.textContent.startsWith(t),
    title,
  )
  assert.equal(await at('#modal [role=alert]').isVisible(), false, current)
}
const inventory = new Set(),
  executed = new Set(),
  disabled = new Set()
const normalize = (id) => id.replace(/^(lock|visibility):.+$/, '$1')
async function search() {
  await page.keyboard.press('Control+k')
  await at('#modal[open] #command-query').waitFor()
  const list = await page.locator('#command-list [data-command]').evaluateAll((buttons) =>
    buttons.map((b) => ({
      id: b.dataset.command,
      disabled: b.disabled,
      hint: b.querySelector('span small')?.textContent.trim(),
    })),
  )
  assert.equal(new Set(list.map((c) => c.id)).size, list.length, 'Doppelte Befehle')
  for (const entry of list) {
    const key = normalize(entry.id)
    inventory.add(key)
    if (entry.disabled) {
      assert.ok(entry.hint?.length > 5, 'Sperre ohne Hinweis · ' + key)
      disabled.add(key)
    }
  }
  return list
}
async function invoke(key, query) {
  current = key
  const list = await search()
  const command = list.find((c) => normalize(c.id) === key)
  assert.ok(command, 'Fehlender Befehl · ' + key)
  assert.equal(command.disabled, false, key + ' · ' + command.hint)
  if (query) await at('#command-query').fill(query)
  await at('[data-command="' + command.id + '"]').click()
  await at('#modal[open] #command-list').waitFor({ state: 'hidden' })
  // Commands that replace a dialog can wait for its native close event.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
  executed.add(key)
}
async function dialog(key, title, apply = false) {
  await invoke(key)
  await heading(title)
  if (apply) await submit()
  else await close()
}
async function picker(key, id, file) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), invoke(key)])
  if (id) assert.equal(await chooser.element().getAttribute('id'), id)
  else assert.match(await chooser.element().getAttribute('accept'), /image\/png/)
  await chooser.setFiles(file || [])
}
async function save(command = false) {
  const [file] = await Promise.all([page.waitForEvent('download'), command ? invoke('save') : act('save')])
  assert.equal(await file.failure(), null)
  const buffer = await readFile(await file.path())
  const project = JSON.parse(buffer)
  assert.equal(project.format, 'CDESIGN')
  return project.design
}
const items = async () => (await save()).pages[0].elements
const layers = () => page.locator('.layer').count()
const pager = async (key, value) => {
  await invoke(key)
  assert.equal((await at('#pager [data-act=pages]').textContent()).trim(), value, key)
}
const tools = {
  templates: 'Vorlagen',
  elements: 'Elemente',
  text: 'Text',
  image: 'Bilder',
  models: '3D-Objekte',
  draw: 'Zeichnen',
  business: 'Business',
  motion: 'Medien',
  assist: 'KI-Studio',
}
const dialogs = {
  'pro:team': 'Team & Kommentare',
  pages: 'Seiten',
  'pro:projects': 'Meine Projekte',
  'pro:assets': 'Medienbibliothek',
  'pro:plugins': 'Erweiterungen',
  rename: 'Projekt umbenennen',
  'studio:versions': 'Versionen & Vorlagen',
  'studio:layout': 'Raster & Hilfslinien',
  'studio:check': 'Designcheck',
  'pro:variants': 'Formatvarianten',
  resize: 'Format ändern',
  export: 'Exportieren',
  help: 'Arbeiten mit CDESIGN',
  preview: 'Vorschau',
  'pro:path': 'Bézierpfad',
  'studio:chart': 'Diagramm',
  'pro:find': 'Suchen und Ersetzen',
  'pro:fonts': 'Eigene Schriften',
  'studio:brand': 'Marken verwalten',
  'pro:kits': 'Markenpakete',
  'pro:creative': 'Kreativwerkzeuge',
  'studio:series': 'Serie aus CSV',
  'pro:timeline': 'Zeitleiste & Musik',
  'studio:timing': 'Dauer & Übergang',
  'studio:notes': 'Sprechnotizen',
  'studio:ai': 'Design entwerfen',
  'pro:aiSettings': 'KI einrichten',
  'pro:editAI': 'Design per Anweisung bearbeiten',
  'pro:translate': 'Gesamtes Design übersetzen',
  'pro:generate': 'Bild, Grafik oder Video erstellen',
  'studio:draft': 'OpenTempl & MCP',
}

try {
  // A silent, synthetic track exercises start and cleanup without requesting a physical microphone.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext()
      const stream = ctx.createMediaStreamDestination().stream
      window.testTrack = stream.getAudioTracks()[0]
      return stream
    }
  })
  await page.goto(url, { timeout: 60000 })
  await at('body[data-ready]').waitFor()
  const initial = await search()
  assert.equal(initial.length, 103)
  assert.equal(initial.find((c) => c.id === 'crop').disabled, true)
  await close()
  assert.match((await save(true)).name, /NOVA/)
  await picker('open', 'project-input')
  for (const [key, title] of Object.entries(dialogs)) await dialog(key, title)
  for (const [key, title] of Object.entries(tools)) {
    await invoke('tool:' + key)
    await at('nav [data-act="tool:' + key + '"].on').waitFor()
    assert.equal(await at('#tools h2').evaluate((el) => el.firstChild.textContent.trim()), title)
  }
  console.log('✓ Datei, Werkzeuge, Business, KI-Dialoge und Medien')
  await invoke('studio:play')
  await heading('Wiedergabe')
  await page.waitForFunction(() => parseFloat(document.querySelector('#time').textContent) > 0.4)
  await close()
  const [screen] = await Promise.all([page.waitForEvent('popup'), invoke('pro:present')])
  await heading('Referentenansicht')
  await screen.locator('canvas').waitFor()
  await page.waitForFunction(() => document.querySelector('#timer').textContent !== '00:00')
  assert.equal(screen.isClosed(), false)
  await Promise.all([screen.waitForEvent('close'), close()])
  await invoke('pro:voice')
  await heading('Sprachaufnahme')
  await act('record')
  await page.waitForFunction(
    () =>
      window.testTrack?.readyState === 'live' &&
      document.querySelector('[data-act=record]').textContent.includes('stoppen'),
  )
  await close()
  await page.waitForFunction(() => window.testTrack.readyState === 'ended')
  console.log('✓ Laufende Wiedergabe, Präsentationsfenster und Aufräumen der Testaufnahme')
  await dialog('new', 'Neues Design', true)
  assert.equal(await layers(), 0)
  const zoom = async () => Number.parseInt(await at('#percent').textContent())
  const fitted = await zoom()
  await invoke('plus')
  assert.ok((await zoom()) > fitted)
  await invoke('minus')
  assert.equal(await zoom(), fitted)
  await invoke('actual')
  assert.equal(await zoom(), 100)
  await invoke('fit')
  assert.equal(await zoom(), fitted)
  await pager('copypage', '2 / 2')
  await pager('delpage', '1 / 1')
  await pager('blankpage', '2 / 2')
  await pager('prev', '1 / 2')
  await pager('next', '2 / 2')
  await pager('prev', '1 / 2')
  const shapes = ['rect', 'ellipse', 'line', 'arrow', 'star', 'triangle', 'polygon']
  for (const [index, shape] of shapes.entries()) {
    await invoke('add:' + shape)
    assert.equal(await layers(), index + 1)
    const last = (await items()).at(-1)
    assert.equal(last.type, shape === 'arrow' ? 'line' : shape)
    if (shape === 'arrow') assert.equal(last.arrowEnd, true)
    if (index === 1) {
      await invoke('selectAll')
      assert.equal(await page.locator('.layer.active').count(), 2)
      await dialog('arrange', 'Als Raster anordnen')
      await dialog('pro:boolean', 'Formen kombinieren')
      await dialog('distribute', 'Auf andere Seiten übertragen', true)
      assert.equal((await save()).pages[1].elements.length, 2)
      await invoke('group')
      const grouped = await items()
      assert.ok(grouped[0].groupId && grouped[0].groupId === grouped[1].groupId)
      await invoke('ungroup')
      assert.equal(
        (await items()).some((el) => el.groupId),
        false,
      )
    }
  }
  await invoke('undo')
  assert.equal(await layers(), 6)
  await invoke('redo')
  assert.equal(await layers(), 7)
  const polygon = (await items()).at(-1)
  await act('select:' + polygon.id)
  await invoke('down')
  assert.equal((await items()).at(-2).id, polygon.id)
  await invoke('up')
  assert.equal((await items()).at(-1).id, polygon.id)
  await invoke('duplicate')
  assert.equal(await layers(), 8)
  await invoke('remove')
  assert.equal(await layers(), 7)
  await act('select:' + polygon.id)
  for (const [cmd, prop] of [
    ['lock', 'locked'],
    ['visibility', 'visible'],
  ]) {
    for (const expected of [!polygon[prop], polygon[prop]]) {
      await invoke(cmd)
      assert.equal((await items()).at(-1)[prop], expected)
    }
  }
  await invoke('inspect')
  await at('#inspector.open h2').waitFor()
  await dialog('layername', 'Ebene umbenennen')
  await dialog('studio:animate', 'Animation')
  await dialog('studio:shadow', 'Schatten')
  await dialog('pro:link', 'PDF-Link')
  await invoke('studio:auto')
  assert.ok((await items()).some((el) => el.animation))
  await invoke('studio:clear')
  assert.ok((await items()).every((el) => !el.animation || el.animation.kind === 'none'))
  console.log('✓ Seiten, Zoom, Auswahl, Gruppen, Formen, Ebenen und Animation')
  await invoke('add:text')
  await at('[data-prop=text]').waitFor()
  await invoke('focus:listStyle', 'nummerierte listen')
  assert.equal(await page.evaluate(() => document.activeElement.dataset.prop), 'listStyle')
  await invoke('toggle:autoFit', 'einpassen')
  await at('[data-prop=maxLines]').waitFor()
  await dialog('pro:rich', 'Textstellen formatieren')
  await dialog('studio:field', 'Vorlagenfeld einrichten')
  await invoke('pro:copyFormat')
  await invoke('add:text')
  await invoke('pro:pasteFormat')
  assert.equal((await items()).at(-1).autoFit, true)
  await dialog('studio:table', 'Tabelle', true)
  await dialog('pro:cells', 'Zellen bearbeiten')
  await dialog('studio:data', 'Tabelle')
  await invoke('pro:qr')
  await heading('QR-Code erstellen')
  await field('value').fill('NOVA')
  await submit()
  await dialog('pro:editQr', 'QR-Code bearbeiten')
  await picker('image', 'image-input', {
    name: 'Probe.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#3377ee"/></svg>',
    ),
  })
  await heading('SVG importieren')
  await submit()
  await dialog('pro:editSvg', 'SVG-Farben ändern')
  await dialog('pro:frame', 'Bildrahmen einfügen', true)
  await picker('pro:fillFrame', null, {
    name: 'Probe.png',
    mimeType: 'image/png',
    buffer: await readFile(new URL('../apple-touch-icon.png', import.meta.url)),
  })
  await at('#inspector [data-act=crop]').waitFor()
  await invoke('crop')
  await at('#modal[open] #crop-box').waitFor()
  await close()
  await dialog('pro:photo', 'Fotowerkzeuge')
  await dialog('pro:retouch', 'Retusche & Zweiton')
  await dialog('pro:onDevice', 'Lokale Bildmodelle')
  await dialog('pro:vision', 'Motiv und Text trennen')
  // Half a second of silence in a mono 8 kHz 16-bit WAV container.
  const wav = Buffer.alloc(8044)
  wav.write('RIFF')
  wav.write('WAVEfmt ', 8)
  wav.write('data', 36)
  for (const [offset, value] of [
    [4, 8036],
    [16, 16],
    [24, 8000],
    [28, 16000],
    [40, 8000],
  ])
    wav.writeUInt32LE(value, offset)
  for (const [offset, value] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    wav.writeUInt16LE(value, offset)
  await picker('studio:media', 'media-input', { name: 'Stille.wav', mimeType: 'audio/wav', buffer: wav })
  await at('#inspector [data-act="studio:trim"]').waitFor()
  await dialog('studio:trim', 'Schnitt & Ton')
  assert.deepEqual(
    [...executed].sort(),
    [...inventory].sort(),
    'Prüfliste stimmt nicht mit Befehlsinventar überein',
  )
  assert.deepEqual(errors, [])
  console.log(
    '✓ ' +
      initial.length +
      ' feste Befehle + ' +
      (executed.size - initial.length) +
      ' Auswahlbefehle ausgeführt. ' +
      disabled.size +
      ' kontextabhängige Sperren mit Erklärung.',
  )
} catch (error) {
  console.error('Fehler bei', current, 'nach', executed.size, 'Befehlen.', errors)
  throw error
} finally {
  await browser.close()
}
