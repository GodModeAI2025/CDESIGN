import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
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
  await c.locator('#code').fill(await get(a))
  await click(c, 'join')
  await a.locator('#code').fill(await get(c))
  await click(a, 'join')
  await Promise.all(
    [a, c].map((p) =>
      p.waitForFunction(() => document.querySelector('#live')?.textContent.includes('Direkt verbunden')),
    ),
  )
  await a.locator('#comment').fill('NOVA läuft')
  await a.locator('#modal [type=submit]').click()
  await c.getByText('NOVA läuft', { exact: true }).waitFor()
  await c.locator('#comment').fill('Antwort')
  await c.locator('#modal [type=submit]').click()
  await a.getByText('Antwort', { exact: true }).waitFor()
  await click(a, 'leave')
  console.log('✓ Direkte WebRTC-Sitzung zwischen getrennten Browserprofilen')
} finally {
  await b.close()
  server.close()
}
