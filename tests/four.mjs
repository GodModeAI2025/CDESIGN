import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { zipSync, strToU8, unzipSync } from 'fflate'
const browser = await chromium.launch({
  channel:
    process.env.CHROME_CHANNEL ?? (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
const context = await browser.newContext({ viewport: { width: 1440, height: 920 } })
const p = await context.newPage()
const errors = []
p.setDefaultTimeout(12500)
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message.slice(0, 200))
})
p.on('console', (e) => {
  if (e.type() === 'error') {
    errors.push(e.text())
    console.error(e.text().slice(0, 200))
  }
})
p.on('request', (r) => {
  if (/^https?:/.test(r.url()) && r.resourceType() !== 'document') errors.push(r.url())
})
const a = (q) => p.locator(q).first(),
  btn = (k) => a('[data-act="' + k + '"]:visible').click(),
  field = (k) => a('#modal [name="' + k + '"]'),
  submit = () => a('#modal button[type=submit]').click(),
  close = () => p.keyboard.press('Escape')

const download = async (fn) => {
  const [f] = await Promise.all([p.waitForEvent('download', { timeout: 24000 }), fn()])
  return readFile(await f.path())
}
const save = async () => JSON.parse((await download(() => btn('save'))).toString())
async function output(type) {
  await btn('export')
  await field('type').selectOption(type)
  return download(submit)
}
async function load(file) {
  await a('#project-input').setInputFiles(file)
}
try {
  await mkdir('test-results', { recursive: true })
  const url = process.env.CDESIGN_URL || new URL('../index.html', import.meta.url).href
  // The standalone HTML exceeds Chrome's inspector cache size for one resource.
  if (process.env.CDESIGN_URL) {
    const response = await context.request.get(url)
    assert.equal(response.status(), 200)
    assert.ok((await response.body()).equals(await readFile('index.html')))
    await response.dispose()
  }
  await p.goto(url, { timeout: 45000 })
  await a('body[data-ready]').waitFor()
  await a('#gallery canvas').waitFor()
  assert.equal(await a('.release').innerText(), '4.0.1')
  const original = await save()
  await btn('pro:variants')
  await a('#format-2 canvas').waitFor()
  await a('#modal').screenshot({ path: 'test-results/v4-layout.png' })
  await field('destination').selectOption('zip')
  const z = unzipSync(await download(submit))
  const sizes = Object.values(z)
    .map((b) => JSON.parse(new TextDecoder().decode(b)).design)
    .map((d) => [d.width, d.height])
  assert.deepEqual(sizes, [
    [1080, 1920],
    [1080, 1080],
    [1920, 1080],
  ])
  await btn('pro:variants')
  await submit()
  await p.locator('#recent article').nth(2).waitFor()
  await close()
  assert.deepEqual(await save(), original)
  await a('#append-template').check()
  await btn('template:1')
  let two = await save()
  assert.equal(two.design.pages.length, 2)
  assert.deepEqual(two.design.pages[0], original.design.pages[0])
  console.log('✓ Drei Projektkopien, ZIP, unverändertes Original und Vorlage als Seite')
  await btn('tool:elements')
  await btn('add:rect')
  await a('[data-hex="fill"]').fill('#1250ab')
  await a('[data-hex="fill"]').press('Tab')
  await btn('pro:copyFormat')
  await btn('add:ellipse')
  await btn('pro:pasteFormat')
  assert.equal((await save()).design.pages[1].elements.at(-1).fill.toLowerCase(), '#1250ab')
  await btn('pro:frame')
  await field('mask').selectOption('circle')
  await submit()
  const empty = (await save()).design.pages[1].elements.at(-1)
  assert.equal(empty.frame, 'empty')
  await a('#sheet').evaluate(
    (sheet, bytes) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File([Uint8Array.from(bytes)], 'foto.png', { type: 'image/png' }))
      const rect = sheet.getBoundingClientRect()
      sheet.dispatchEvent(
        new DragEvent('drop', {
          bubbles: true,
          dataTransfer,
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
        }),
      )
    },
    [...(await readFile('icons/cdesign-512.png'))],
  )
  await p.getByText('Bild austauschen').first().waitFor()
  const dropped = (await save()).design.pages[1].elements.at(-1)
  assert.equal(dropped.id, empty.id)
  assert.equal(dropped.naturalWidth, 512)
  const [picker] = await Promise.all([p.waitForEvent('filechooser'), btn('pro:fillFrame')])
  await picker.setFiles('apple-touch-icon.png')
  await p.waitForTimeout(300)
  const filled = (await save()).design.pages[1].elements.at(-1)
  assert.equal(filled.naturalWidth, 180)
  assert.equal(filled.mask, 'circle')
  for (const k of ['id', 'width', 'height', 'x', 'y']) assert.equal(filled[k], empty[k])
  console.log('✓ Format übertragen und Rahmen gefüllt und ausgetauscht')
  await btn('file')
  await btn('new')
  await submit()
  await btn('tool:elements')
  await btn('pro:qr')
  await field('value').fill('https://example.org/a')
  await submit()
  await a('[data-act="pro:editQr"]').waitFor()
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" fill="#22aacc" stroke="#111"/><script>window.bad=true</script></svg>'
  await a('#image-input').setInputFiles({
    name: 'logo.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(svg),
  })
  await field('c0').fill('#cc1277')
  await submit()
  await a('[data-act="pro:editSvg"]').waitFor()
  const first = await save()
  const [qr, logo] = first.design.pages[0].elements
  assert.ok(logo.svg.includes('#cc1277') && !logo.svg.includes('script'))
  const reopen = async (doc) => {
    await load({
      name: 'sample.cdesign.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(doc)),
    })
    await a('#toast').filter({ hasText: 'Projekt geöffnet' }).waitFor()
  }
  await reopen(first)
  await btn('select:' + qr.id)
  await btn('pro:editQr')
  assert.equal(await field('value').inputValue(), 'https://example.org/a')
  await field('value').fill('https://example.org/b')
  await field('ink').fill('#1122aa')
  await field('paper').fill('#fffbef')
  await submit()
  await btn('select:' + logo.id)
  await btn('pro:editSvg')
  assert.equal(await field('c0').inputValue(), '#cc1277')
  await field('c0').fill('#339933')
  await submit()
  const edited = await save()
  const [newQr, newSvg] = edited.design.pages[0].elements
  assert.equal(newQr.qr.value, 'https://example.org/b')
  assert.equal(newQr.qr.paper, '#fffbef')
  assert.ok(newSvg.svg.includes('#339933'))
  for (const [i, e] of [newQr, newSvg].entries()) {
    const old = first.design.pages[0].elements[i]
    for (const k of ['id', 'x', 'y', 'width', 'height']) assert.equal(e[k], old[k])
    assert.notEqual(edited.images[e.src], first.images[old.src])
  }
  console.log('✓ QR-Code und SVG nach dem Öffnen geändert')
  await btn('pro:link')
  const href = 'https://example.org/info?q=Test(4)&id=42'
  await field('url').fill(href)
  await submit()
  assert.equal((await save()).design.pages[0].elements[1].link, href)
  for (const type of ['vectorpdf', 'pdf', 'print']) {
    const pdf = await output(type)
    assert.ok(pdf.includes('/Subtype /Link') && pdf.includes('/URI (https://example.org/info'))
    await writeFile('test-results/v4-' + type + '.pdf', pdf)
  }
  console.log('✓ PDF-Verweise in drei Ausgabearten')
  const built = await build({
    entryPoints: ['src/canvix/pdf-writer.ts'],
    bundle: true,
    format: 'esm',
    write: false,
  })
  const { PdfWriter } = await import(
    'data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].contents).toString('base64')
  )
  const writer = new PdfWriter()
  const tree = writer.reserveObject()
  const font = writer.addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-BoldOblique >>')
  const content = writer.addStreamObject(
    '',
    'BT /F1 24 Tf 1 0 0 rg 15 190 Td (Titel) Tj 0 -45 Td 0 0 1 rg (Blau) Tj ET',
  )
  const page = writer.addObject(
    '<< /Type /Page /Parent ' +
      writer.ref(tree) +
      ' /MediaBox [0 0 520 260] /Resources << /Font << /F1 ' +
      writer.ref(font) +
      ' >> >> /Contents ' +
      writer.ref(content) +
      ' >>',
  )
  writer.defineObject(tree, '<< /Type /Pages /Kids [' + writer.ref(page) + '] /Count 1 >>')
  const data = writer.finalize(writer.addObject('<< /Type /Catalog /Pages ' + writer.ref(tree) + ' >>'))
  await load({ name: 'farben.pdf', mimeType: 'application/pdf', buffer: Buffer.from(data) })
  await a('#modal button[type=submit]').waitFor()
  await submit()
  const pdfText = (await save()).design.pages[0].elements.filter((e) => e.type === 'text')
  console.log(pdfText.map((e) => [e.text, e.fill, e.fontFamily, e.bold, e.italic]))
  assert.deepEqual(
    pdfText.map((e) => e.fill.toLowerCase()),
    ['#ff0000', '#0000ff'],
  )
  assert.ok(pdfText.every((e) => e.bold && e.italic && e.fontFamily === 'DM Mono'))
  const deck = zipSync(
    Object.fromEntries(
      Object.entries({
        'ppt/presentation.xml':
          '<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId r:id="r1"/></p:sldIdLst><p:sldSz cx="9525000" cy="5715000"/></p:presentation>',
        'ppt/_rels/presentation.xml.rels':
          '<Relationships><Relationship Id="r1" Target="slides/slide1.xml"/></Relationships>',
        'ppt/slides/_rels/slide1.xml.rels':
          '<Relationships><Relationship Id="r2" Target="../slideLayouts/layout1.xml"/></Relationships>',
        'ppt/slideLayouts/layout1.xml':
          '<p:sldLayout xmlns:p="p" xmlns:a="a"><p:sp><p:ph idx="2"/><a:xfrm><a:off x="952500" y="952500"/><a:ext cx="7620000" cy="1905000"/></a:xfrm></p:sp></p:sldLayout>',
        'ppt/slides/slide1.xml':
          '<p:sld xmlns:p="p" xmlns:a="a"><p:spTree><p:sp><p:ph idx="2"/><p:txBody><a:p><a:r><a:rPr b="1" sz="3000"><a:solidFill><a:srgbClr val="AA2200"/></a:solidFill></a:rPr><a:t>Rot </a:t></a:r><a:r><a:rPr i="1" u="sng" sz="1800"><a:solidFill><a:srgbClr val="22AA00"/></a:solidFill><a:latin typeface="Lora"/></a:rPr><a:t>Gruen</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:sld>',
      }).map(([k, v]) => [k, strToU8(v)]),
    ),
  )
  await load({ name: 'farben.pptx', mimeType: 'application/octet-stream', buffer: Buffer.from(deck) })
  await a('#modal button[type=submit]').waitFor()
  await submit()
  const text = (await save()).design.pages[0].elements.find((e) => e.type === 'text')
  assert.equal(text.text, 'Rot Gruen')
  assert.ok(text.bold && text.x === 100 && text.y === 100 && text.fontSize === 40)
  const run = text.runs[0]
  assert.deepEqual(
    [run.start, run.end, run.fill, run.bold, run.italic, run.underline, run.fontSize, run.fontFamily],
    [4, 9, '#22AA00', false, true, true, 24, 'Lora'],
  )
  console.log('✓ PDF-Farben und Schriften, Folienlayout und gemischte PowerPoint-Stile')
  await btn('select:' + text.id)
  await p.waitForTimeout(1000)
  for (let i = 1; i <= 2; i++) {
    await p.clock.setFixedTime(new Date(Date.now() + i * 670000))
    await a('[data-prop=x]').fill(String(100 + i * 10))
    await a('[data-prop=x]').press('Tab')
    await p.waitForTimeout(1100)
  }
  await btn('file')
  await btn('pro:projects')
  await a('[data-act=backup]').click()
  assert.equal(await p.locator('[name=version] option').count(), 2)
  await field('version').selectOption('1')
  await submit()
  const restored = (await save()).design
  assert.equal(restored.pages[0].elements[0].x, 100)
  assert.ok(restored.name.includes('Wiederhergestellt'))
  console.log('✓ Zwei automatische Stände mit vorgerückter Browserzeit und Wiederherstellung als Kopie')
  await p.setViewportSize({ width: 390, height: 844 })
  await btn('file')
  await a('#file-menu [data-act="pro:variants"]').click()
  await a('#modal .variant-grid').waitFor()
  assert.equal(await p.locator('#modal .variant canvas').count(), 3)
  assert.ok(await a('#modal').evaluate((d) => d.scrollWidth <= d.clientWidth + 1))
  await a('#modal').screenshot({ path: 'test-results/v4-mobile.png' })
  await close()
  console.log('✓ Formatvarianten bei 390 Pixeln Fensterbreite')
  assert.deepEqual(errors, [])
} catch (err) {
  console.error(
    (
      await a('#modal')
        .innerText()
        .catch(() => '')
    ).slice(0, 320),
  )
  await p.screenshot({ path: 'test-results/four-error.png' })
  throw err
} finally {
  await browser.close()
}
