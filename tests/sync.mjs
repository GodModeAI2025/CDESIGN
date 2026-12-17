import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 940 } })
const errors = []
const url = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
try {
  async function tab() {
    const p = await ctx.newPage()
    p.setDefaultTimeout(7500)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('dialog', (d) => d.accept())
    await p.goto(url, { timeout: 35000 })
    await p.waitForSelector('body[data-ready]')
    const at = (q) => p.locator(q).first(),
      btn = (k) => at('[data-act="' + k + '"]:visible').click(),
      field = (k) => at('#modal [name="' + k + '"]'),
      submit = () => at('#modal button[type=submit]').click(),
      close = () => p.keyboard.press('Escape')
    async function save() {
      const [dl] = await Promise.all([p.waitForEvent('download'), btn('save')])
      return JSON.parse(await readFile(await dl.path())).design
    }
    return { at, btn, field, submit, close, save, p }
  }
  const a = await tab(),
    { at, btn, field, submit, close, save, p } = a
  assert.equal(await at('.release').innerText(), '4.0.1')
  await btn('file')
  await btn('new')
  await submit()
  await btn('tool:text')
  await btn('add:text')
  const phrase = 'Hallo {{name}} am See'
  await at('[data-prop=text]').fill(phrase)
  await btn('pro:rich')
  await at('#words').evaluate((t) => t.setSelectionRange(6, 14))
  await submit()
  await btn('tool:business')
  await btn('studio:series')
  await field('csv').fill('name\nEva\nAlexandria')
  await submit()
  await at('#modal').waitFor({ state: 'hidden' })
  let doc = await save()
  assert.deepEqual(
    doc.pages.map((p) => {
      const e = p.elements[0]
      return e.runs?.map((r) => e.text.substring(r.start, r.end))
    }),
    [['Eva'], ['Alexandria']],
  )
  await btn('tool:elements')
  await btn('add:rect')
  await btn('copypage')
  const h = await save()
  assert.equal(h.pages.length, 3)
  await btn('tool:business')
  await btn('pro:team')
  await btn('startLocal')
  const code = await at('#modal input[readonly]').inputValue()
  await close()
  const guest = await tab()
  await guest.btn('tool:business')
  await guest.btn('pro:team')
  await guest.at('#code').fill(code)
  await guest.btn('join')
  await guest.p.waitForFunction(() => document.querySelector('#pager')?.textContent.includes('/ 3'))
  await guest.at('#modal [data-act=sync]:enabled').waitFor()
  await btn('pro:team')
  await at('#comment').fill('Meine Rückfrage')
  await btn('sync')
  await p.waitForFunction(() => document.querySelector('#team-status')?.textContent.includes('gesendet'))
  assert.equal(await at('#comment').inputValue(), 'Meine Rückfrage')
  await close()
  await guest.close()

  for (const t of [a, guest]) {
    await t.btn('pages')
    await t.btn('page:0')
  }
  const ids = h.pages[0].elements.map((e) => e.id)
  const positions = async (t) => (await t.save()).pages[0].elements.map((e) => e.x)
  const baseline = h.pages[0].elements.map((e) => e.x)
  for (const [t, i] of [
    [a, 0],
    [guest, 1],
  ]) {
    await t.btn('select:' + ids[i])
    await t.p.keyboard.press('ArrowRight')
    await p.waitForTimeout(650)
  }
  const old = await positions(a)
  assert.deepEqual(old, await positions(guest))
  assert.deepEqual(
    old.map((x, i) => x - baseline[i]),
    [1, 1],
  )
  for (const [t, i] of [
    [a, 0],
    [guest, 1],
  ])
    await t.btn('select:' + ids[i])

  await Promise.all([a.p.keyboard.press('ArrowRight'), guest.p.keyboard.press('ArrowRight')])
  await p.waitForTimeout(1000)
  for (const t of [a, guest])
    assert.deepEqual(
      (await positions(t)).map((x, i) => x - old[i]),
      [1, 1],
    )
  console.log('✓ CSV-Stile und zwei gleichzeitige Verschiebungen')
  for (const t of [a, guest]) await t.btn('select:' + ids[0])
  await Promise.all([a.p.keyboard.press('ArrowRight'), guest.p.keyboard.press('ArrowLeft')])
  await field('pick0').selectOption('theirs')
  await submit()
  await p.waitForTimeout(750)
  for (const t of [a, guest]) assert.equal((await positions(t))[0], old[0])
  console.log('✓ Widersprüchliche Änderungen entschieden und in beiden Tabs übernommen')
  await btn('pro:team')
  await guest.btn('pro:team')
  await guest.btn('leave')
  for (const t of [a, guest]) await t.at('#modal [data-act=startLocal]:enabled').waitFor()
  console.log('✓ Manuelles Senden, Kommentarentwurf und Ende der Sitzung in beiden Tabs')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
