import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { companion } from '../scripts/companion.mjs'
const token = randomUUID()
const image = (await readFile('CDESIGN-Vorschau.png')).toString('base64')
const local = companion(token, async (mode, prompt) => {
  if (mode === 'image') return { data: image, mime: 'image/png' }
  if (mode === 'video')
    return { data: (await readFile('test-results/clip.webm')).toString('base64'), mime: 'video/webm' }
  if (prompt.startsWith('Translate'))
    return { text: JSON.stringify(JSON.parse(prompt.slice(prompt.indexOf('['))).map((s) => 'EN ' + s)) }
  if (prompt.startsWith('Create'))
    return { text: JSON.stringify({ pathData: 'M0 0 L50 80 L100 10 Z', fill: '#2255aa' }) }
  const layer = JSON.parse(prompt.split(' Design: ').at(-1))[0].find((e) => e.type === 'text')
  return { text: JSON.stringify([{ page: 0, id: layer.id, set: { text: 'Änderung' } }]) }
}).listen(4174, '127.0.0.1')
await once(local, 'listening')
const b = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--enable-unsafe-swiftshader',
  ],
})
const p = await b.newPage()
const url = new URL('../index.html', import.meta.url).href
p.setDefaultTimeout(25000)
const errors = []
p.on('pageerror', (err) => errors.push(err.message))
p.on('request', (req) => {
  if (/^https?:/.test(req.url()) && req.url() !== 'http://127.0.0.1:4174/v3') errors.push(req.url())
})
const a = (q) => p.locator(q).first(),
  btn = (k) => a('[data-act="' + k + '"]:visible').click(),
  field = (k) => a('#modal [name="' + k + '"]'),
  submit = () => a('#modal button[type=submit]').click()
async function accept(timeout = 45000) {
  await submit()
  await p.waitForFunction(
    () =>
      !document.querySelector('#modal[open]') ||
      !!document.querySelector('#modal [role=alert]:not([hidden])')?.innerText.trim(),
    null,
    { timeout },
  )
  if (await a('#modal').isVisible()) throw Error(await a('#modal [role=alert]').innerText())
}
async function verifyText(text) {
  const [download] = await Promise.all([p.waitForEvent('download'), btn('save')])
  const doc = JSON.parse(await readFile(await download.path())).design
  assert.ok(doc.pages[0].elements.some((e) => e.text === text))
}
async function cloud(key, mode) {
  await btn('pro:' + key)
  if (key === 'generate') {
    await field('mode').selectOption(mode)
    await field('prompt').fill('Test')
  } else {
    await field('provider').selectOption('remote')
    if (key === 'editAI') await field('prompt').fill('Titel ändern')
  }
  await field('code').fill(token)
  await field('send').check()
  await accept()
}
try {
  await p.goto(url)
  await a('body[data-ready]').waitFor()
  await btn('tool:motion')
  await btn('pro:voice')
  await btn('record')
  await p.getByText('● Aufnahme stoppen').waitFor()
  await p.waitForTimeout(1200)
  await btn('record')
  await a('#listen').waitFor()
  await accept()
  await btn('copypage')
  await btn('pro:timeline')
  await field('music0').check()
  await field('fade0').fill('.1')
  await field('loop0').check()
  await field('duration0').fill('0.8')
  await field('duration1').fill('0.8')
  await accept()
  await btn('export')
  await field('type').selectOption('movie')
  const [film] = await Promise.all([p.waitForEvent('download'), submit()])
  await film.saveAs('test-results/timeline.webm')
  console.log('✓ Synthetisches Mikrofon, Aufnahme, Spur und Film')
  await btn('tool:assist')
  await cloud('editAI')
  await verifyText('Änderung')
  await cloud('translate')
  await verifyText('EN Änderung')
  await cloud('generate', 'graphic')
  if (existsSync('test-results/clip.webm')) await cloud('generate', 'video')
  await cloud('generate', 'image')
  await a('#inspector [data-act="pro:photo"]').waitFor()
  console.log('✓ Lokale KI-Testantworten, Übersetzung, Bearbeitung und Generierung')
  if (process.env.VISION_TEST === '1') {
    for (const mode of ['ocr', 'split']) {
      await btn('pro:vision')
      await field('mode').selectOption(mode)
      await field('code').fill(token)
      // The local companion allows up to two minutes for a cold Swift start.
      await accept(130000)
      console.log('✓ Apple Vision · ' + mode)
    }
    await p.getByText('Motiv', { exact: true }).first().waitFor()
    console.log('✓ Lokaler Vision-Dienst mit Texterkennung und Motivtrennung')
  }
  await btn('tool:business')
  await btn('studio:brand')
  await field('heading').selectOption('Anton')
  await a('#brand-logo').setInputFiles(['CDESIGN-3D.png', 'CDESIGN-Vorschau.png'])
  await accept()
  await btn('pro:kits')
  const [f] = await Promise.all([p.waitForEvent('download'), btn('pack')])
  const kit = JSON.parse(await readFile(await f.path()))
  assert.equal(kit.brand.logos.length, 2)
  assert.equal(kit.brand.heading, 'Anton')
  await field('kit').setInputFiles({
    name: 'kit.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(kit)),
  })
  await accept()
  console.log('✓ Markenpaket mit zwei Logos, Export und Import')
  await btn('pro:projects')
  p.once('dialog', (dlg) => dlg.accept('NOVA'))
  await btn('move')
  await p.waitForFunction(() => document.querySelector('#dir')?.textContent.includes('NOVA'))
  await a('#dir').selectOption('/NOVA')
  await btn('trash')
  await a('#dir:enabled').selectOption('!')
  await p.getByRole('button', { name: 'Zurücklegen' }).first().click()
  await a('#dir:enabled').waitFor()
  await p.keyboard.press('Escape')
  assert.deepEqual(errors, [])
  console.log('✓ Ordner, Papierkorb und Wiederherstellung')
} catch (err) {
  console.error(
    await a('#modal [role=alert]')
      .textContent({ timeout: 500 })
      .catch(() => ''),
  )
  throw err
} finally {
  await b.close()
  local.close()
}
