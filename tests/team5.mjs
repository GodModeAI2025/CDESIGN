import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const url = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
const context = await browser.newContext({ viewport: { width: 1440, height: 940 } })
const errors = []
async function tab() {
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('dialog', (d) => d.accept())
  await page.goto(url, { timeout: 35000 })
  const at = (q) => page.locator(q).first()
  await at('body[data-ready]').waitFor()
  const click = (k) => at('[data-act="' + k + '"]:visible').click()
  async function open() {
    await click('file')
    await click('pro:team')
  }
  async function post(text) {
    await at('#comment').fill(text)
    await at('#modal [type=submit]').click()
    await at('#messages').getByText(text, { exact: true }).waitFor()
  }
  async function save() {
    const [download] = await Promise.all([page.waitForEvent('download'), click('save')])
    return JSON.parse(await readFile(await download.path())).design
  }
  return { page, at, click, open, post, save, close: () => page.keyboard.press('Escape') }
}
try {
  const a = await tab()
  await a.click('file')
  await a.click('new')
  await a.at('#modal [type=submit]').click()
  await a.click('tool:elements')
  await a.click('add:rect')
  await a.open()
  assert.equal(await a.at('#comment-anchor').inputValue(), 'element')
  await a.at('#modal input[name="name"]').fill('Mara')
  await a.post('Bitte weiter nach rechts')
  await a.click('startLocal')
  const room = await a.at('#modal input[readonly]').inputValue()
  await a.close()
  const b = await tab()
  await b.open()
  await b.at('#code').fill(room)
  await b.click('join')
  await b.at('#modal [data-act=sync]:enabled').waitFor()
  await b.close()
  const pin = b.at('.comment-pin')
  await pin.waitFor()
  const old = await pin.boundingBox()
  await b.at('.peer-selection').waitFor()
  const sheet = await a.at('#sheet').boundingBox()
  await a.page.mouse.move(sheet.x + 40, sheet.y + 30)
  await b.at('.peer-cursor').getByText('Mara').waitFor()
  await a.page.keyboard.press('Shift+ArrowRight')
  await b.page.waitForFunction(
    (x) => document.querySelector('.comment-pin')?.getBoundingClientRect().x > x,
    old.x,
  )
  await pin.click()
  await b.at('#messages .focused .reply').click()
  await b.post('Verschoben')
  await a.open()
  await a.at('.chat-reply').getByText('Verschoben').waitFor()
  await a.at('#comment').fill('Entwurf')
  await b.at('.chat .resolve').click()
  await a.at('.chat').waitFor({ state: 'detached' })
  assert.equal(await a.at('#comment').inputValue(), 'Entwurf')
  assert.equal(await a.page.locator('.comment-pin').count(), 0)
  await a.at('#comment-filter').selectOption('done')
  await a.at('.chat .resolve').click()
  await b.at('.chat-reply').waitFor()
  await a.at('#comment-filter').selectOption('all')
  await a.at('#pick-point').click()
  await a.close()
  assert.equal(await a.at('#comment').inputValue(), 'Entwurf')
  await a.at('#pick-point').click()
  await a.page.mouse.click(sheet.x + 0.25 * sheet.width, sheet.y + 0.7 * sheet.height)
  assert.equal(await a.at('#comment-anchor').inputValue(), 'point')
  await a.post('Hier ergänzen')
  await b.page.locator('.chat').nth(1).waitFor()
  await b.click('leave')
  await a.at('#live').waitFor({ state: 'detached' })
  await b.at('.peer-selection').waitFor({ state: 'detached' })
  await a.close()
  const doc = await a.save()
  const [thread, reply, point] = doc.comments
  assert.equal(thread.anchor.element, doc.pages[0].elements[0].id)
  assert.equal(reply.reply, thread.id)
  assert.equal(thread.resolved, false)
  assert.ok(Math.abs(point.anchor.x - 0.25) < 0.01 && Math.abs(point.anchor.y - 0.7) < 0.01)
  assert.equal(doc.presence, undefined)
  await a.page.setViewportSize({ width: 390, height: 844 })
  await a.page.locator('.comment-pin').nth(1).click()
  await a.at('#messages .focused').getByText('Hier ergänzen').waitFor()
  assert.deepEqual(errors, [])
  console.log('✓ Team · Ebene, Punkt, Antworten, Filter, Status, Live-Auswahl und Zeiger in zwei Tabs')
} finally {
  await browser.close()
}
