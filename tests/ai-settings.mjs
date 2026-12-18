import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile, mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'

const channel =
  process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined)
const browser = await chromium.launch({ channel, args: ['--enable-unsafe-swiftshader'] })
const url = new URL(process.env.CDESIGN_URL || new URL('../index.html', import.meta.url))
url.search = '?ki'
const key = 'fixture-' + randomUUID()
const password = randomUUID()
const errors = []
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.setDefaultTimeout(9000)
const at = (q) => page.locator(q).first()
const act = (k) => at('[data-act="' + k + '"]:visible').click()
const field = (k) => at('#modal [name="' + k + '"]')
const submit = () => at('#modal button[type=submit]').click()
const closed = () => at('#modal').waitFor({ state: 'hidden' })
const memory = () => page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
const stored = () => page.evaluate(() => localStorage.getItem('cdesign.gemini.v1'))
const open = async () => {
  await page.goto(url.href, { timeout: 35000 })
  await at('body[data-ready]').waitFor()
  await at('#modal[open]').waitFor()
}
const snapshot = async (name) => {
  if (process.env.SCREENSHOTS) await at('#modal').screenshot({ path: 'test-results/' + name + '.png' })
}
let calls = []
try {
  await mkdir('test-results', { recursive: true })
  await page.route('**/*', async (route) => {
    const req = route.request()
    if (req.url() === 'https://generativelanguage.googleapis.com/v1beta/interactions') {
      const body = req.postDataJSON()
      calls.push({
        auth: req.headers()['x-goog-api-key'] === key,
        store: body.store,
        model: body.model,
        leaks: JSON.stringify(body).includes(key),
        input: body.input,
      })
      const text = body.input.startsWith('Erstelle')
        ? '{"title":"Entwurf","subtitle":"Unterzeile","color":"#f04436"}'
        : body.input.startsWith('Edit')
          ? JSON.stringify([
              {
                page: 0,
                id: JSON.parse(body.input.split(' Design: ').at(-1))[0].find((e) => e.type === 'text').id,
                set: { text: 'Teständerung' },
              },
            ])
          : body.input.startsWith('Translate')
            ? JSON.stringify(JSON.parse(body.input.slice(body.input.indexOf('['))).map((x) => 'EN ' + x))
            : '{"pathData":"M0 0 L40 70 L0 60 Z","fill":"#1100aa"}'
      await route.fulfill({ json: { steps: [{ type: 'model_output', content: [{ type: 'text', text }] }] } })
    } else if (req.isNavigationRequest() && req.url() === url.href) await route.continue()
    else if (/^(data|blob):/.test(req.url())) await route.continue()
    else {
      errors.push('Unexpected request: ' + new URL(req.url()).origin)
      await route.abort()
    }
  })
  await open()
  await field('apiKey').waitFor()
  await snapshot('KI-Einrichtung')
  assert.equal(await at('.logo img').evaluate((i) => i.naturalWidth), 512)
  for (const [sizes, width] of [
    ['32x32', 32],
    ['any', 512],
    ['180x180', 180],
  ]) {
    assert.equal(
      await at('link[sizes="' + sizes + '"]').evaluate(async (link) => {
        const img = new Image()
        img.src = link.href
        await img.decode()
        return img.naturalWidth
      }),
      width,
    )
  }
  await field('apiKey').fill(key)
  await submit()
  await closed()
  assert.equal(await stored(), null)
  assert.ok(!(await memory()).includes(key))
  assert.equal(await field('apiKey').inputValue(), '')
  await open()
  await field('apiKey').waitFor()
  await field('remember').check()
  await snapshot('KI-Speichern')
  await field('apiKey').fill(key)
  await at('#modal summary').click()
  await field('text').fill('gemini-test')
  await field('password').fill(password)
  await field('repeat').fill(password)
  await submit()
  await closed()
  assert.ok(await stored())
  assert.ok(!(await memory()).includes(key))
  assert.ok(!(await memory()).includes(password))
  await open()
  assert.equal(await field('apiKey').count(), 0)
  await field('password').fill('wrong-password')
  await submit()
  await at('#modal [role=alert]:visible').waitFor()
  assert.ok(await stored())
  await field('password').fill(password)
  await submit()
  await closed()
  assert.equal(calls.length, 0)
  await act('studio:ai')
  await field('prompt').fill('Demo')
  await field('gemini').check()
  await submit()
  await at('#proof canvas').waitFor()
  await at('#draft-back').click()
  assert.equal(await field('gemini').isChecked(), false)
  await page.keyboard.press('Escape')
  await closed()
  for (const action of ['editAI', 'translate', 'generate']) {
    await act('pro:' + action)
    assert.equal(await field('provider').inputValue(), 'direct')
    assert.equal(await field('code').isVisible(), false)
    if (action === 'generate') await field('mode').selectOption('graphic')
    if (action !== 'translate') await field('prompt').fill('Demo')
    const before = calls.length
    await submit()
    await at('#modal [role=alert]:visible').waitFor()
    assert.equal(calls.length, before)
    await field('send').check()
    await submit()
    await closed()
    assert.ok(calls.length > before)
  }
  assert.ok(calls.length >= 4)
  assert.ok(calls.every((c) => c.auth && !c.leaks && c.store === false && c.model === 'gemini-test'))
  const [file] = await Promise.all([page.waitForEvent('download'), act('save')])
  const project = await readFile(await file.path(), 'utf8')
  assert.ok(project.includes('EN Teständerung'))
  for (const secret of [key, password, 'gemini-test']) assert.ok(!project.includes(secret))
  await act('file')
  await at('#file-menu [data-act="pro:projects"]').click()
  await at('#recent [data-act=backup]').click()
  assert.match(await field('version').innerText(), /Vor Übersetzung/)
  await page.keyboard.press('Escape')
  await closed()
  await act('pro:aiSettings')
  await at('#lock-key').click()
  await closed()
  await act('pro:aiSettings')
  await field('password').waitFor()
  page.once('dialog', (d) => d.accept())
  await at('#forget-key').click()
  await closed()
  assert.equal(await stored(), null)
  await open()
  await field('apiKey').waitFor()
  await page.setViewportSize({ width: 360, height: 800 })
  await snapshot('KI-Mobil')
  assert.ok(await at('#modal').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  assert.deepEqual(errors, [])
  console.log(
    '✓ App-Icons, Tab-Schlüssel, verschlüsseltes Speichern, Entsperren, Sperren, Entfernen, Bestätigung und vier simulierte Gemini-Abläufe',
  )
} finally {
  await browser.close()
}
