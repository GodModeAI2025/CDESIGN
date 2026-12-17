import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'

// The renderer only opens the bundled editor. Callers supply project data, never paths or URLs.
export async function renderProject(json, type, index) {
  if (Buffer.byteLength(json) > 12000000) throw Error('MCP project exceeds 12 MB.')
  const browser = await chromium.launch({
    channel:
      process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  })
  try {
    const page = await browser.newPage({ offline: true })
    page.setDefaultTimeout(20000)
    await page.goto(new URL('../index.html', import.meta.url).href)
    await page.waitForSelector('body[data-ready]')
    await page
      .locator('#project-input')
      .setInputFiles({ name: 'project.json', mimeType: 'application/json', buffer: Buffer.from(json) })
    await page.getByText('Projekt geöffnet.', { exact: true }).waitFor()
    if (index) {
      await page.locator('#page-name').click()
      await page.locator('[data-act="page:' + index + '"]').click()
    }
    await page.locator('header .actions [data-act="export"]').click()
    await page.locator('#modal select[name="type"]').selectOption(type)
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#modal button[type=submit]').click(),
    ])
    const data = await readFile(await file.path())
    if (data.length > 8000000) throw Error('MCP export exceeds 8 MB.')
    return data.toString('base64')
  } finally {
    await browser.close()
  }
}
