import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { makeServer } from '../scripts/server.mjs'
const server = makeServer().listen(0, '127.0.0.1')
await once(server, 'listening')
const b = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const a = await b.newPage(),
  c = await b.newPage()
const click = (p, k) =>
  p
    .locator('[data-act="' + k + '"]:visible')
    .first()
    .click()
try {
  for (const p of [a, c]) {
    p.setDefaultTimeout(18000)
    p.on('pageerror', (e) => console.error(e.message))
    await p.goto('http://127.0.0.1:' + server.address().port)
    await p.waitForSelector('body[data-ready]')
    await click(p, 'tool:business')
    await click(p, 'pro:team')
    p.on('dialog', (d) => d.accept())
  }
  await click(a, 'startRTC')
  const get = (p) => p.locator('textarea[readonly]').inputValue()
  await a.waitForSelector('textarea[readonly]')
  assert.equal(await a.locator('[data-act=sync]').isDisabled(), true)
  await c.locator('#code').fill(await get(a))
  await click(c, 'join')
  await a.locator('#code').fill(await get(c))
  await click(a, 'join')
  await Promise.all(
    [a, c].map((p) =>
      p.waitForFunction(() => document.querySelector('#live')?.textContent.includes('Direkt verbunden')),
    ),
  )
  for (const p of [a, c]) {
    await p.locator('#modal [data-act=sync]:enabled').waitFor()
    assert.equal(await p.locator('#modal [data-act=join]').count(), 0)
  }
  await a.locator('#comment').fill('NOVA läuft')
  await a.locator('#modal [type=submit]').click()
  await c.getByText('NOVA läuft', { exact: true }).waitFor()
  await c.locator('.chat .reply').click()
  await c.locator('#comment').fill('Antwort')
  await c.locator('#modal [type=submit]').click()
  await a.locator('.chat-reply').getByText('Antwort', { exact: true }).waitFor()
  for (const p of [a, c]) await p.keyboard.press('Escape')
  const positions = async (p) => {
    const [download] = await Promise.all([p.waitForEvent('download'), click(p, 'save')])
    return JSON.parse(await readFile(await download.path())).design.pages[0].elements
  }
  const original = await positions(a)
  const moved = original.filter((e) => !e.locked && e.visible).slice(0, 2)
  assert.equal(moved.length, 2)
  for (const [i, p] of [a, c].entries()) await click(p, 'select:' + moved[i].id)
  for (const p of [a, c]) await p.locator('.peer-selection').first().waitFor()
  const sheet = await a.locator('#sheet').boundingBox()
  await a.mouse.move(sheet.x + 30, sheet.y + 35)
  await c.locator('.peer-cursor').waitFor()
  await Promise.all([a, c].map((p) => p.keyboard.press('ArrowRight')))
  await a.waitForTimeout(1000)
  for (const p of [a, c]) {
    const current = await positions(p)
    for (const e of moved) assert.equal(current.find((t) => t.id === e.id).x, e.x + 1)
  }
  await click(a, 'pro:team')
  await click(a, 'leave')
  await c.locator('.peer-selection,.peer-cursor').first().waitFor({ state: 'detached' })
  console.log('✓ Direkte WebRTC-Sitzung zwischen getrennten Browserprofilen')
} finally {
  await b.close()
  server.close()
}
