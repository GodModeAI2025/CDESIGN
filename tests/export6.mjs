import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { unzipSync, strFromU8 } from 'fflate'
import assert from 'node:assert/strict'

const source = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
const url = /^(https?:|file:)/.test(source) ? source : pathToFileURL(source).href
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const p = await browser.newPage({ viewport: { width: 1440, height: 940 }, serviceWorkers: 'block' })
p.setDefaultTimeout(20000)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('dialog', (d) => d.accept())
const at = (q) => p.locator(q).first()
const click = (k) => at('[data-act="' + k + '"]:visible').click()
const prop = (k) => at('#inspector [data-prop="' + k + '"]')
const field = (k) => at('#modal [name="' + k + '"]')
const submit = async () => {
  await at('#modal button[type=submit]').click()
  await at('#modal').waitFor({ state: 'hidden' })
}
const download = async (fn) => {
  const [file] = await Promise.all([p.waitForEvent('download'), fn()])
  return readFile(await file.path())
}
const save = async () => JSON.parse(await download(() => click('save'))).design
const output = async (type, raster = false) => {
  await click('export')
  await field('type').selectOption(type)
  assert.equal(await at('#export-preflight summary').isVisible(), raster, type + ' preflight')
  return download(submit)
}
const importText = async (buffer, name) => {
  await at('#project-input').setInputFiles({ name, buffer, mimeType: 'application/octet-stream' })
  await submit()
  return (await save()).pages[0].elements.filter((e) => e.type === 'text')
}
const slide = (data) => strFromU8(unzipSync(data)['ppt/slides/slide1.xml'])
const canvas = () => at('#stage canvas').evaluate((c) => c.toDataURL())
try {
  await p.goto(url, { timeout: 60000 })
  await at('body[data-ready]').waitFor()
  await click('file')
  await click('new')
  await submit()
  await click('tool:text')
  await click('add:text')
  await prop('fontFamily').selectOption('Inter')
  await prop('text').fill('Heute feiern wir den längsten Tag des Jahres')
  await prop('fontWeight').selectOption('400')
  await click('align:left')
  const normal = await canvas()
  await prop('fontWeight').selectOption('600')
  assert.ok(normal !== (await canvas()))
  const semibold = await canvas()
  await click('align:justify')
  assert.ok(semibold !== (await canvas()))
  const style = (await save()).pages[0].elements[0]
  assert.equal(style.fontWeight, 600)
  assert.equal(style.align, 'justify')
  assert.ok(await prop('curve').isDisabled())
  assert.match((await output('svg')).toString(), /font-weight="600"/)
  assert.match(slide(await output('pptx')), /algn="just"/)
  await click('align:left')
  await prop('direction').selectOption('rtl')
  await prop('text').fill('שלום')
  assert.equal(await prop('text').getAttribute('dir'), 'rtl')
  assert.equal((await save()).pages[0].elements[0].align, 'right')
  assert.match((await output('svg')).toString(), /direction="rtl"/)
  assert.match(slide(await output('pptx')), /rtl="1"/)
  assert.ok((await output('vectorpdf', true)).includes('/Subtype /Image'))
  await prop('direction').selectOption('ltr')
  assert.ok(await prop('curve').isEnabled())
  console.log('✓ Schriftstärke, Blocksatz, Schreibrichtung, Vorschau der Bildausgabe')
  await prop('fontWeight').selectOption('400')
  const words = 'München & Berlin\nGrüße aus Wien'
  await prop('text').fill(words)
  await click('toggle:autoFit')
  await prop('maxLines').fill('2')
  await prop('maxLines').press('Tab')
  await prop('listStyle').selectOption('bullet')
  await click('pro:rich')
  await field('color').fill('#cc5544')
  await field('bold').check()
  await field('italic').check()
  await at('#words').evaluate((t) => t.setSelectionRange(0, 7))
  await submit()
  const svg = (await output('svg')).toString()
  assert.equal(svg.match(/>•<\/tspan>/g)?.length, 2)
  assert.match(svg, /<tspan [^>]+fill="#cc5544"[^>]+>München<\/tspan>/)
  assert.ok(svg.includes('&amp; Berlin') && !svg.includes('<image '))
  const pdf = await output('vectorpdf')
  assert.ok(pdf.includes('/ToUnicode') && !pdf.includes('/Subtype /Image'))
  const pptx = await output('pptx')
  const xml = slide(pptx)
  assert.equal(xml.match(/<a:buChar/g)?.length, 2)
  assert.ok(xml.includes('<a:normAutofit fontScale=') && !xml.includes('<p:pic>'))
  assert.match(xml, /<a:t>München<\/a:t>/)
  const [copy] = await importText(pptx, 'liste.pptx')
  assert.equal(copy.text, words)
  assert.equal(copy.listStyle, 'bullet')
  assert.equal(copy.autoFit, true)
  assert.equal(copy.fill.toLowerCase(), '#cc5544')
  assert.ok(copy.italic && copy.bold && copy.runs.length)
  const extracted = (await importText(pdf, 'liste.pdf'))
    .map((e) => e.text)
    .join('')
    .replace(/\s/g, '')
  assert.ok(extracted.includes('München&Berlin') && extracted.includes('GrüßeausWien'), extracted)
  assert.equal(extracted.match(/•/g)?.length, 2)
  console.log(
    '✓ Echte SVG-Textspannen, bearbeitbare PowerPoint-Liste und durchsuchbarer PDF-Text mit Umlauten nach erneutem Öffnen',
  )
  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  mobile.on('pageerror', (e) => errors.push(e.message))
  const target = new URL(url)
  target.searchParams.set('lang', 'en')
  await mobile.goto(target.href, { timeout: 60000 })
  const touch = (q) => mobile.locator(q).first()
  await touch('body[data-ready]').waitFor()
  await touch('[data-act="tool:text"]:visible').tap()
  await touch('[data-act="add:text"]:visible').tap()
  const panel = touch('#inspector')
  await panel.getByText('Right to left', { exact: true }).waitFor({ state: 'attached' })
  assert.ok(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  await touch('#inspector [data-prop=fontFamily]').selectOption('Inter')
  await touch('#inspector [data-prop=fontWeight]').selectOption('500')
  await touch('#inspector [data-prop=direction]').selectOption('rtl')
  await panel.getByRole('button', { name: 'Justify', exact: true }).tap()
  assert.ok(
    await touch('#inspector [data-act="align:justify"]').evaluate((el) => el.classList.contains('on')),
  )
  assert.equal(await touch('#inspector textarea').getAttribute('dir'), 'rtl')
  await mobile.close()
  console.log('✓ Englische Typografie-Bedienung bei 390 px mit Touch')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
