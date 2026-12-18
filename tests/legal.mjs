import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const source = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
const url = /^(https?:|file:)\/\//i.test(source) ? new URL(source) : pathToFileURL(source)
url.hash = ''
url.search = ''
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const pages = {
  lizenzen: {
    title: 'Quellen und Lizenzen',
    terms: ['Canvix', 'OpenTempl', 'OpenDesign', 'Echo', 'Three.js', 'Ashiq Hussain Mir', 'Noah', 'Clawnify'],
  },
  impressum: { title: 'Impressum', terms: ['Karlsruhe'] },
  'ki-hinweise': {
    title: 'KI-Hinweise',
    terms: ['Grafikeditor', 'API-Schlüssel', 'Browser', 'Gemini', 'KI-Verordnung'],
  },
  datenschutz: {
    title: 'Datenschutzerklärung',
    terms: [
      'GitHub Pages',
      'Gemini',
      'WebRTC',
      'IndexedDB',
      'Widerspruch',
      'Google Fonts',
      'Fontsource',
      '52',
      'DM Sans und DM Serif Display direkt von GitHub Pages',
      'keine Verbindung zu Google Fonts',
    ],
  },
}

async function exercise(width, height, javaScriptEnabled) {
  const mobile = width === 390
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    javaScriptEnabled,
    serviceWorkers: 'block',
  })
  const errors = []
  context.on('page', (p) => p.on('pageerror', (error) => errors.push(error.message)))
  try {
    // Record attempts as well as successful opens. A failed database lookup would
    // otherwise go unnoticed when no database was created.
    if (javaScriptEnabled)
      await context.addInitScript(() => {
        window.legalDbCalls = []
        for (const name of ['open', 'deleteDatabase', 'databases']) {
          const original = IDBFactory.prototype[name]
          if (!original) continue
          IDBFactory.prototype[name] = function (...args) {
            window.legalDbCalls.push(name)
            return original.apply(this, args)
          }
        }
      })

    async function checkArticle(page, key) {
      const { title, terms } = pages[key]
      const article = page.locator('article#' + key)
      await article.waitFor()
      await article.getByRole('heading', { name: title, level: 1, exact: true }).waitFor()
      const copy = (await article.innerText()).replace(/\s+/g, ' ')
      for (const term of terms) assert.ok(copy.includes(term), key + ' · Angabe fehlt · ' + term)
      if (key === 'impressum' || key === 'datenschutz') {
        assert.ok(copy.includes('Mark Zimmermann'), key)
        const email = article.locator('a[href^="mailto:"]:visible').first()
        await email.waitFor()
        assert.ok(/^mailto:[^\s@?]+@[^\s@?]+\.[^\s@?]+/i.test(await email.getAttribute('href')), key)
      }
      if (key === 'lizenzen') {
        for (const repo of [
          'mir-ashiq/canvix',
          'noah-thing/opentempl',
          'clawnify/OpenDesign',
          'GodModeAI2025/Echo',
        ]) {
          const base = 'https://github.com/' + repo
          assert.equal(await article.locator('a[href="' + base + '"]').count(), 1)
          assert.equal(await article.locator('a[href^="' + base + '/tree/"]').count(), 1)
          assert.equal(await article.locator('a[href^="' + base + '/blob/"][href$="/LICENSE"]').count(), 1)
        }
        await article.locator('summary').click()
        const text = await article.locator('pre').innerText()
        for (const s of [
          'MIT License',
          '2026 Ashiq Hussain Mir',
          '2026 Noah',
          'Apache License',
          'SIL OPEN FONT LICENSE',
        ])
          assert.ok(text.includes(s), 'Lizenztext fehlt · ' + s)
      }
      const fits = await article.evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().width <= innerWidth + 1,
      )
      assert.ok(fits, key + ' · Text läuft seitlich aus dem sichtbaren Bereich')
    }

    for (const key of Object.keys(pages)) {
      // Use a fresh document for each fragment. A hash-only navigation would
      // miss initialization work specific to a direct link.
      const page = await context.newPage()
      const requests = []
      let documentSeen = false
      await page.route('**/*', async (route) => {
        const request = route.request()
        const target = new URL(request.url())
        target.hash = ''
        if (['data:', 'blob:'].includes(target.protocol)) return route.continue()
        if (
          !documentSeen &&
          request.isNavigationRequest() &&
          request.frame() === page.mainFrame() &&
          target.href === url.href
        ) {
          documentSeen = true
          return route.continue()
        }
        requests.push(request.resourceType() + ' · ' + target.origin)
        return route.abort()
      })
      page.on('websocket', () => requests.push('WebSocket'))
      await page.goto(url.href + '#' + key, { timeout: 60000 })
      await checkArticle(page, key)
      await page.waitForLoadState('networkidle')
      if (javaScriptEnabled)
        assert.deepEqual(await page.evaluate(() => window.legalDbCalls), [], key + ' · IndexedDB-Zugriff')
      assert.deepEqual(requests, [], key + ' · unerwartete Netzwerkanfragen')
      await page.close()
    }
    console.log('✓', width, 'Direktlinks', javaScriptEnabled ? 'mit JavaScript' : 'ohne JavaScript')

    if (javaScriptEnabled) {
      const page = await context.newPage()
      const external = []
      page.on('request', (request) => {
        if (!/^https?:/.test(request.url())) return
        if (
          request.isNavigationRequest() &&
          request.frame() === page.mainFrame() &&
          [url.href, url.href + '?ki'].includes(request.url())
        )
          return
        external.push(request.resourceType() + ' · ' + new URL(request.url()).origin)
      })
      page.on('websocket', () => external.push('WebSocket'))
      const first = (selector) => page.locator(selector).first()
      const press = async (selector) => (mobile ? first(selector).tap() : first(selector).click())
      const dialog = first('#legal-dialog[open]')
      const link = (parent, key) => parent + ' a[href="#' + key + '"]'
      async function open(parent, key) {
        await press(link(parent, key))
        await dialog.waitFor()
        await checkArticle(page, key)
        assert.equal(context.pages().length, 1, 'Rechtstext öffnete ein zusätzliches Fenster')
      }
      async function close(escape) {
        if (escape) await page.keyboard.press('Escape')
        else await press('#legal-back')
        await dialog.waitFor({ state: 'detached' })
      }
      await page.goto(url.href, { timeout: 60000 })
      await first('body[data-ready]').waitFor()
      const fonts = await page.evaluate(async () => {
        await document.fonts.ready
        const faces = [...document.fonts]
        const rules = [...document.getElementById('fonts').sheet.cssRules]
        const families = new Set(faces.map((face) => face.family.replaceAll('"', '')))
        return {
          families: families.size,
          total: faces.length,
          local: rules.filter((r) => r.style.getPropertyValue('src').includes('data:font/woff2;base64,'))
            .length,
          loaded: faces.filter((face) => face.status === 'loaded').length,
          names: ['Manrope', 'Inter'].every((name) => families.has(name)),
          preconnect: document.querySelectorAll(
            'link[rel="preconnect"],link[rel="dns-prefetch"],link[rel="stylesheet"],script[src]',
          ).length,
          policy: document.querySelector('meta[http-equiv="Content-Security-Policy"]').content,
        }
      })
      assert.equal(fonts.families, 52)
      assert.ok(fonts.names)
      assert.equal(fonts.loaded, fonts.total)
      assert.equal(fonts.local, fonts.total)
      assert.equal(fonts.preconnect, 0)
      assert.match(fonts.policy, /font-src data:;/)
      for (const key of Object.keys(pages)) {
        const item = first(link('#legal-links', key))
        await item.waitFor()
        const box = await item.boundingBox()
        assert.ok(
          box &&
            box.x >= -1 &&
            box.y >= -1 &&
            box.x + box.width <= width + 1 &&
            box.y + box.height <= height + 1,
          key + ' · Link außerhalb der Editoransicht',
        )
      }
      await open('#legal-links', 'impressum')
      await open('#legal-dialog', 'ki-hinweise')
      await open('#legal-dialog', 'datenschutz')
      await open('#legal-dialog', 'impressum')
      await close(false)
      await open('#legal-links', 'datenschutz')
      await close(true)
      await first('#legal-links').waitFor()
      await page.goto(url.href + '?ki', { timeout: 60000 })
      const settings = first('#modal[open] #modal-heading')
      await settings.waitFor()
      assert.equal(await settings.innerText(), 'KI einrichten')
      await open('#modal', 'datenschutz')
      await close(true)
      assert.ok(await settings.isVisible(), 'Escape hat auch die KI-Einstellungen geschlossen')
      assert.equal(await settings.innerText(), 'KI einrichten')
      await page.waitForLoadState('networkidle')
      assert.deepEqual(
        external,
        [],
        'Zusätzliche Anfragen beim Editorstart oder beim Öffnen der KI-Einstellungen',
      )
      console.log(
        '✓',
        width,
        fonts.families,
        'Schriftfamilien mit',
        fonts.loaded,
        'eingebetteten Schriftschnitten, keine zusätzlichen Netzwerkanfragen',
      )
      console.log('✓', width, 'Editorlinks, Wechsel, Zurück, Escape und KI-Einstellungen')
    }
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
  }
}

try {
  for (const [width, height] of [
    [1440, 940],
    [390, 844],
  ]) {
    await exercise(width, height, true)
    await exercise(width, height, false)
  }
} finally {
  await browser.close()
}
