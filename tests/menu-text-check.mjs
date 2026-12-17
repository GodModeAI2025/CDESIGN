import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const target = process.env.CDESIGN_URL ?? new URL('../index.html', import.meta.url).href
const url = /^(https?:|file:)/.test(target) ? target : pathToFileURL(target).href
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const p = await browser.newPage({ viewport: { width: 1440, height: 940 }, serviceWorkers: 'block' })
p.setDefaultTimeout(15000)
const errors = [],
  failures = []
p.on('pageerror', (err) => errors.push(err.message))
p.on('dialog', (d) => d.dismiss())
await p.route(/^https?:/, (route) => {
  const request = route.request()
  if (request.resourceType() === 'document' && request.url() === url) return route.continue()
  errors.push('Externer Abruf blockiert ' + new URL(request.url()).hostname)
  return route.abort()
})
const first = (selector) => p.locator(selector).first()
const act = (key) => first('[data-act="' + key + '"]:visible')
const prop = (key) => first('#inspector [data-prop="' + key + '"]')
const field = (key) => first('#modal [name="' + key + '"]')
const submit = () => first('#modal [type=submit]').click()
const draw = () =>
  p.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
async function save() {
  const [file] = await Promise.all([p.waitForEvent('download'), act('save').click()])
  return JSON.parse(await readFile(await file.path(), 'utf8'))
}
async function blank() {
  await act('file').click()
  await act('new').click()
  await submit()
}
async function prepare(rich) {
  await blank()
  await act('tool:text').click()
  await act('add:text').click()
  await prop('text').fill('Rot Blau')
  if (rich) {
    await act('pro:rich').click()
    await field('color').fill('#de1234')
    await field('italic').check()
    await first('#words').evaluate((t) => t.setSelectionRange(0, 3))
    await submit()
  }
  await p.evaluate(() => document.fonts.ready.then(() => true))
  await draw()
}
// Compare the artwork canvas and the preview separately. No handles, labels or menus.
async function pixels() {
  const capture = (locator) =>
    locator.evaluateHandle((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height))
  await draw()
  const board = await capture(first('#stage canvas'))
  await act('preview').click()
  const preview = await capture(first('#preview-content canvas'))
  await p.keyboard.press('Escape')
  return [board, preview]
}
async function diff(old, current) {
  return p.evaluate(
    ([a, b]) => {
      if (a.width !== b.width || a.height !== b.height) throw Error('Bildgröße gewechselt')
      let delta = 0,
        red = 0
      for (let i = 0; i < a.data.length; i += 4) {
        if (
          Math.abs(a.data[i] - b.data[i]) +
            Math.abs(a.data[i + 1] - b.data[i + 1]) +
            Math.abs(a.data[i + 2] - b.data[i + 2]) >
          8
        )
          delta++
        if (b.data[i] === 222 && b.data[i + 1] === 18 && b.data[i + 2] === 52) red++
      }
      return { delta, red }
    },
    [old, current],
  )
}
const pixelChange = async (before, after) => Promise.all(before.map((img, i) => diff(img, after[i])))
async function blocked(control, option) {
  const owner = option && (await option.isDisabled()) ? option : control
  if ((await control.isVisible()) && (await control.isEnabled()) && (await owner.isEnabled())) return ''
  const reason = await first('#inspector').evaluate(
    (box, el) => {
      const near = el?.closest('.block') || box
      const described = (el?.getAttribute('aria-describedby') || '')
        .split(/\s+/)
        .map((id) => id && document.getElementById(id)?.innerText)
        .join(' ')
      return [el?.title, el?.parentElement?.title, described, near.innerText, box.innerText]
        .filter(Boolean)
        .join('\n')
        .split('\n')
        .find(
          (line) =>
            /einzel(?:format|stil)|mischtext|mischformat|textstellen|formatierte[nmrs]? (?:text|wörter)|gemischt|zeichenstil|teilformat|wortformat|formatierung/i.test(
              line,
            ) && line.trim().length > 27,
        )
    },
    (await owner.count()) ? await owner.elementHandle() : null,
  )
  assert.ok(reason, 'Bedienelement fehlt oder ist gesperrt, aber eine Erklärung fehlt')
  return reason
}
const choices = [
  ['Verlauf', () => act('paint:gradient'), (ctrl) => ctrl.click(), (e) => !!e.fillGradient],
  ...['neon', 'outline', 'hollow'].map((name) => [
    name,
    () => prop('effect'),
    (ctrl) => ctrl.selectOption(name),
    (e) => e.effect === name,
    name,
  ]),
  [
    'Schatten',
    () => act('studio:shadow'),
    async (ctrl) => {
      await ctrl.click()
      await field('enabled').check()
      await field('x').fill('24')
      await field('y').fill('28')
      await submit()
    },
    (e) => e.shadow?.enabled,
  ],
  ['Biegung', () => prop('curve'), (ctrl) => ctrl.fill('80'), (e) => e.curve === 80],
]
async function check([name, selector, apply, recorded, option], rich) {
  const label = (rich ? 'Mischtext' : 'Standardtext') + ' · ' + name
  const handles = []
  try {
    await prepare(rich)
    const before = await pixels()
    handles.push(...before)
    const original = (await save()).design.pages[0].elements[0]
    if (rich) {
      assert.equal(original.runs?.length, 1)
      assert.equal(original.text.slice(original.runs[0].start, original.runs[0].end), 'Rot')
      assert.equal(original.runs[0].fill.toLowerCase(), '#de1234')
      assert.ok((await diff(before[1], before[1])).red > 100, 'Die Ausgangsfarbe des Wortes ist unsichtbar')
    }
    const control = selector()
    const choice = option ? control.locator('option[value="' + option + '"]') : null
    const reason = await blocked(control, choice)
    if (reason) {
      assert.ok(rich, 'Standardtext muss diese Funktion anbieten')
      console.log('✓', label, 'gesperrt und erklärt', reason)
      return
    }
    await apply(control)
    await draw()
    const after = await pixels()
    handles.push(...after)
    const changes = await pixelChange(before, after)
    const file = await save()
    const edited = file.design.pages[0].elements[0]
    console.log(
      label,
      'geänderte Pixel auf Fläche / Vorschau',
      changes.map((c) => c.delta).join(' / '),
      'Stilbereiche',
      edited.runs?.length || 0,
    )
    assert.ok(recorded(edited), 'Änderung fehlt in der Projektdatei')
    assert.equal(edited.text, original.text)
    assert.deepEqual(edited.runs, original.runs, 'Zeichenstil wurde verändert oder entfernt')
    assert.ok(
      changes.every((c) => c.delta > 80),
      'Aktive Option ohne sichtbare Wirkung',
    )
    if (rich && name !== 'hollow') assert.ok(changes[1].red > 100, 'Die markierte Farbe ging verloren')
    if (name === 'Verlauf' || name === 'Schatten') {
      if (name === 'Verlauf') await act('gradient:radial').click()
      else await prop('effect').selectOption('neon')
      const combo = await pixels()
      handles.push(...combo)
      const comboDiff = await pixelChange(after, combo)
      const mode = name === 'Verlauf' ? 'Radial' : 'Schatten und Neon'
      console.log(label, '→', mode, comboDiff.map((c) => c.delta).join(' / '))
      assert.ok(
        comboDiff.every((c) => c.delta > 80),
        mode + ' ohne sichtbare Wirkung',
      )
      const confirmed = (await save()).design.pages[0].elements[0]
      assert.ok(
        name === 'Verlauf'
          ? confirmed.fillGradient.type === 'radial'
          : confirmed.shadow.enabled && confirmed.effect === 'neon',
      )
      assert.deepEqual(confirmed.runs, original.runs)
      if (rich) assert.ok(comboDiff[1].red > 100)
    }
    if (name === 'Biegung' && rich) {
      await prop('curve').fill('0')
      const restored = await pixels()
      handles.push(...restored)
      assert.equal((await diff(before[1], restored[1])).delta, 0, 'Entbiegen verändert die Darstellung')
      assert.deepEqual((await save()).design.pages[0].elements[0].runs, original.runs)
    }
  } catch (e) {
    const message = label + ' — ' + e.message.slice(0, 190)
    console.error('✗', message)
    failures.push(message)
    if (await first('#modal').isVisible()) await p.keyboard.press('Escape')
  } finally {
    for (const handle of handles) await handle.dispose()
  }
}
async function graphics(kind) {
  const label = kind === 'table' ? 'Neue Tabellenkopfzeile' : 'Hintergrund bei Fortschritt'
  try {
    await blank()
    await act('tool:business').click()
    await act('studio:' + kind).click()
    if (kind === 'table') await field('accent').fill('#de1234')
    else await field('kind').selectOption('progress')
    await submit()
    if (kind === 'table') {
      await act('pro:cells').click()
      await act('dropRow:0').click()
      await act('colAdd').click()
      await submit()
    } else {
      const hex = first('[data-hex=fill]')
      await hex.fill('#de1234')
      await hex.press('Tab')
    }
    const after = await pixels()
    try {
      const values = (await pixelChange(after, after)).map((c) => c.red)
      console.log(label, 'farbige Pixel auf Fläche / Vorschau', values.join(' / '))
      assert.ok(
        values.every((n) => n > 5000),
        'Eingestellte Hintergrundfarbe fehlt im Bild',
      )
    } finally {
      for (const h of after) await h.dispose()
    }
  } catch (e) {
    const message = label + ' — ' + e.message.slice(0, 190)
    console.error('✗', message)
    failures.push(message)
    if (await first('#modal').isVisible()) await p.keyboard.press('Escape')
  }
}
try {
  await p.goto(url, { timeout: 45000 })
  await p.waitForSelector('body[data-ready]')
  console.log('CDESIGN', await first('.release').innerText())
  for (const rich of [false, true]) for (const test of choices) await check(test, rich)
  for (const kind of ['table', 'chart']) await graphics(kind)
  console.log(
    'Prüffälle',
    2 * choices.length + 2,
    'Abweichungen',
    failures.length,
    'Seitenfehler',
    errors.length,
  )
  if (errors.length) console.error(errors)
  if (errors.length || failures.length) process.exitCode = 1
} finally {
  await browser.close()
}
