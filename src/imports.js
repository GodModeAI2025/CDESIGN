import { pdfStyles, pptText, placeholder } from './import-styles.js'
import { unzipSync, strFromU8 } from 'fflate'
import {
  createTextElement,
  createShapeElement,
  createImageElement,
  createPage,
  createLineElement,
} from './canvix/types.ts'
import { parseProject, serialize, projectLimit, clamp } from './model.js'
import { decode, prepareImages } from './render.js'
import { $, esc, modal, field, submitRow } from './ui.js'

export const urlOf = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(file)
  })
export function canvasOf(w, h) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}
const all = (node, tag) => Array.from(node?.getElementsByTagNameNS('*', tag) || [])
const first = (node, tag) => all(node, tag)[0]
function xml(text) {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error('XML mit externen Definitionen ist nicht zugelassen.')
  const d = new DOMParser().parseFromString(text, 'application/xml')
  if (first(d, 'parsererror')) throw Error('Ungültiges XML.')
  return d
}

async function renderSvg(source, scale = 1) {
  const blob = new Blob([source], { type: 'image/svg+xml' })
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const s = Math.min(scale, 4096 / Math.max(img.width, img.height))
    const c = canvasOf(img.width * s, img.height * s)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    return c
  } finally {
    URL.revokeObjectURL(url)
  }
}
export async function svgDialog(file, add, editing = false) {
  if (file.size > 20000000) throw Error('SVG maximal 20 MB.')
  const doc = xml(await file.text()),
    root = doc.documentElement
  if (root.localName !== 'svg') throw Error('SVG fehlt.')
  // Never insert SVG nodes into the live editor. Re-validate saved sources on each edit.
  for (const node of [root, ...root.querySelectorAll('*')]) {
    if (
      ['script', 'foreignObject', 'animate', 'animateMotion', 'animateTransform', 'set', 'iframe'].includes(
        node.localName,
      )
    ) {
      node.remove()
      continue
    }
    for (const a of [...node.attributes]) {
      if (
        /^on/i.test(a.name) ||
        (a.localName === 'href' && !/^(#|data:image\/(?:jpeg|png|webp);base64,)/i.test(a.value))
      )
        node.removeAttributeNode(a)
    }
  }
  const view = root.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number)
  if (!root.hasAttribute('width') && view?.[2]) {
    root.setAttribute('width', view[2])
    root.setAttribute('height', view[3])
  }
  const raw = new XMLSerializer().serializeToString(root)

  const colors = [
    ...new Set(
      Array.from(
        raw.matchAll(
          /(?:fill|stroke|stop-color|color|flood-color)\s*(?:=|:)\s*["']?(#[0-9a-f]{3}(?:[0-9a-f]{3})?)\b/gi,
        ),
        (m) => m[1],
      ),
    ),
  ].slice(0, 32)
  const full = (s) =>
    s.length === 4
      ? '#' +
        s
          .slice(1)
          .split('')
          .map((v) => v + v)
          .join('')
      : s
  modal(
    editing ? 'SVG-Farben ändern' : 'SVG importieren',
    '<div id="svg-sample" class="demo"></div><div class="grid three">' +
      colors
        .map((c, i) => field(c, '<input type="color" name="c' + i + '" value="' + full(c) + '">'))
        .join('') +
      '</div><p>' +
      (colors.length
        ? 'Du kannst die Hex-Farben auch später an der Bildebene ändern.'
        : 'Keine bearbeitbaren Hex-Farben gefunden.') +
      '</p>' +
      submitRow(editing ? 'Farben übernehmen' : 'Bild einfügen'),
    async (data) => {
      const source = tinted(data)
      const c = await renderSvg(source, 2)
      const img = await decode(c.toDataURL())
      if (!form.isConnected || !$('#modal').open) return false
      await add(img, source)
    },
  )
  function tinted(data) {
    return raw.replace(
      /((?:fill|stroke|stop-color|color|flood-color)\s*(?:=|:)\s*["']?)(#[0-9a-f]{3}(?:[0-9a-f]{3})?)\b/gi,
      (_, p, c) => p + (data['c' + colors.indexOf(c)] || c),
    )
  }
  const sample = $('#svg-sample'),
    form = $('#modal form')
  let rev = 0
  const redraw = async () => {
    const n = ++rev
    const c = await renderSvg(tinted(Object.fromEntries(new FormData(form))), 0.8)
    if (n === rev) sample.replaceChildren(c)
  }
  form.oninput = () =>
    redraw().catch(() => {
      sample.textContent = 'Vorschau nicht verfügbar.'
    })
  await redraw()
}

async function pdfImport(data, progress) {
  const { getDocument, OPS, Util } = await import('pdfjs-dist/build/pdf.mjs')
  const { WorkerMessageHandler } = await import('pdfjs-dist/build/pdf.worker.mjs')
  globalThis.pdfjsWorker = { WorkerMessageHandler }
  const task = getDocument({
    data,
    isEvalSupported: false,
    useWasm: false,
    disableFontFace: false,
    fontExtraProperties: true,
    maxImageSize: 25000000,
    enableXfa: false,
    useSystemFonts: true,
  })
  try {
    const pdf = await task.promise
    if (pdf.numPages > 100) throw Error('Maximal 100 Seiten.')
    const doc = { pages: [] }
    let total = 0
    for (let i = 1; i <= pdf.numPages; i++) {
      progress(i, pdf.numPages)
      const p = await pdf.getPage(i),
        base = p.getViewport({ scale: 1 })
      if (i === 1) {
        const s = Math.min(4 / 3, 2400 / Math.max(base.width, base.height))
        doc.width = clamp(Math.round(base.width * s), 32, 8000)
        doc.height = clamp(Math.round(base.height * s), 32, 8000)
      }
      const scale = Math.min(doc.width / base.width, doc.height / base.height)
      const viewport = p.getViewport({ scale })
      const page = createPage(),
        texts = []
      const { items, styles } = await p.getTextContent()
      const styling = await pdfStyles(p, OPS, styles)
      const bitmap = canvasOf(viewport.width, viewport.height)
      for (const item of items) {
        if (!item.str?.trim()) continue
        const [a, b, c, d, x, y] = Util.transform(viewport.transform, item.transform)
        const size = Math.hypot(c, d)
        if (!size || size > 4000) continue
        texts.push(
          createTextElement({
            x,
            y: y - size * 0.9,
            rotation: (Math.atan2(b, a) * 180) / Math.PI,
            width: Math.max(size, item.width * scale * 1.18),
            height: size * 1.1,
            text: item.str,
            fontSize: Math.max(1, size),
            align: 'left',
            lineHeight: 1.1,
            ...styling(item),
          }),
        )
      }
      if (texts.length > 999) throw Error('Zu viele Textabschnitte auf Seite ' + i + '.')
      const skip = new Set([
        OPS.showText,
        OPS.showSpacedText,
        OPS.nextLineShowText,
        OPS.nextLineSetSpacingShowText,
      ])
      await p.render({
        canvas: bitmap,
        viewport,
        operationsFilter: (j, ops) => !texts.length || !skip.has(ops.fnArray[j]),
      }).promise
      const src = bitmap.toDataURL('image/png')
      total += src.length
      if (total > projectLimit || src.length > 30000000) throw Error('PDF-Bilder sind zu groß.')
      page.elements.push(
        createImageElement(src, bitmap.width, bitmap.height, {
          x: 0,
          y: 0,
          width: bitmap.width,
          height: bitmap.height,
          radius: 0,
          name: 'PDF · Hintergrund',
        }),
        ...texts,
      )
      doc.pages.push(page)
      bitmap.width = 0
      p.cleanup()
    }
    return {
      doc,
      info: 'Textfelder mit erkannten Farben und Schrifteigenschaften rekonstruiert. Grafiken und Scans bleiben im Hintergrund. Bitte prüfe die Ersatzschriften und Umbrüche.',
    }
  } finally {
    await task.destroy()
  }
}
function parts(data) {
  let total = 0
  const files = unzipSync(data, {
    filter: (f) => {
      if (
        !/^ppt\/(?:_rels\/|slides\/|slideLayouts\/|slideMasters\/|notesSlides\/|media\/|presentation\.xml|theme\/)/.test(
          f.name,
        )
      )
        return false
      total += f.originalSize
      if (total > 120000000 || f.originalSize > 25000000)
        throw Error('Die entpackte Präsentation ist zu groß.')
      return true
    },
  })
  const read = (path) => (files[path] ? xml(strFromU8(files[path])) : null)
  function links(path) {
    const dir = path.slice(0, path.lastIndexOf('/') + 1)
    const entries = all(read(dir + '_rels/' + path.slice(dir.length) + '.rels'), 'Relationship')
    return new Map(
      entries
        .filter((r) => r.getAttribute('TargetMode') !== 'External')
        .map((r) => [
          r.getAttribute('Id'),
          new URL(r.getAttribute('Target'), 'https://local.invalid/' + dir).pathname.slice(1),
        ]),
    )
  }
  return { files, read, links }
}
async function pptxImport(data, progress) {
  const { files, read, links } = parts(data),
    main = 'ppt/presentation.xml',
    root = read(main),
    size = first(root, 'sldSz')
  if (!size) throw Error('Keine gültige PowerPoint-Präsentation.')
  const [w, h] = ['cx', 'cy'].map((k) => Number(size.getAttribute(k)))
  const scale = Math.min(1 / 9525, 2400 / Math.max(w, h))
  const doc = { width: Math.round(w * scale), height: Math.round(h * scale), pages: [] }
  const rels = links(main)
  const slidePaths = all(root, 'sldId').map((n) => rels.get(n.getAttribute('r:id')))
  if (!slidePaths.length || slidePaths.length > 100)
    throw Error('Bitte eine Datei mit 1 bis 100 Folien wählen.')
  const scheme = first(read('ppt/theme/theme1.xml'), 'clrScheme')
  function color(fill, fallback) {
    const raw = first(fill, 'schemeClr')?.getAttribute('val')
    const key = { tx1: 'dk1', tx2: 'dk2', bg1: 'lt1', bg2: 'lt2' }[raw] || raw
    const tone = key && first(scheme, key)
    const hex =
      first(fill, 'srgbClr')?.getAttribute('val') ||
      first(tone, 'srgbClr')?.getAttribute('val') ||
      first(tone, 'sysClr')?.getAttribute('lastClr')
    return /^[0-9a-f]{6}$/i.test(hex) ? '#' + hex : fallback
  }
  let skipped = 0
  for (const path of slidePaths) {
    progress(doc.pages.length + 1, slidePaths.length)
    const slide = read(path),
      refs = links(path)
    if (!slide) throw Error('Folie fehlt.')
    const layoutPath = [...refs.values()].find((s) => s.startsWith('ppt/slideLayouts/'))
    const layout = layoutPath && read(layoutPath)
    const masterPath =
      layoutPath && [...links(layoutPath).values()].find((s) => s.startsWith('ppt/slideMasters/'))
    const master = masterPath && read(masterPath)
    const page = createPage({ type: 'solid', color: color(first(slide, 'bg'), '#ffffff') })
    const notes = [...refs.values()].find((s) => s.startsWith('ppt/notesSlides/'))
    if (notes)
      page.notes = all(read(notes), 'sp')
        .filter((n) => !['sldNum', 'dt', 'ftr'].includes(first(n, 'ph')?.getAttribute('type')))
        .flatMap((n) => all(n, 't').map((t) => t.textContent))
        .join('\n')
        .slice(0, 10000)
    for (const node of first(slide, 'spTree')?.children || []) {
      if (['nvGrpSpPr', 'grpSpPr'].includes(node.localName)) continue
      const baseShape = placeholder(node, layout)
      const masterShape = placeholder(baseShape || node, master)
      const tf = [node, baseShape, masterShape]
          .map((s) => first(s, 'xfrm'))
          .find((t) => first(t, 'off') && first(t, 'ext')),
        off = first(tf, 'off'),
        ext = first(tf, 'ext')
      if (!off || !ext || !['sp', 'pic', 'cxnSp'].includes(node.localName)) {
        skipped++
        continue
      }
      const box = {
        x: off.getAttribute('x') * scale,
        y: off.getAttribute('y') * scale,
        width: ext.getAttribute('cx') * scale,
        height: ext.getAttribute('cy') * scale,
        rotation: Number(tf.getAttribute('rot') || 0) / 60000,
      }
      if (node.localName === 'pic') {
        const imgPath = refs.get(first(node, 'blip')?.getAttribute('r:embed')),
          bytes = files[imgPath]
        const ext = imgPath?.split('.').pop().toLowerCase().replace(/^jpg$/, 'jpeg')
        if (!bytes || !['jpeg', 'webp', 'png'].includes(ext)) {
          skipped++
          continue
        }
        let src = await urlOf(new Blob([bytes], { type: 'image/' + ext }))
        let img = await decode(src)
        const crop = first(node, 'srcRect')
        if (crop) {
          const [l, t, r, b] = ['l', 't', 'r', 'b'].map((k) =>
            clamp((Number(crop.getAttribute(k)) || 0) / 100000, 0, 1),
          )
          if (l + r < 1 && t + b < 1 && l + t + r + b > 0) {
            const c = canvasOf(img.width * (1 - l - r), img.height * (1 - t - b))
            c.getContext('2d').drawImage(img, -img.width * l, -img.height * t)
            src = c.toDataURL()
            img = await decode(src)
          }
        }
        page.elements.push(createImageElement(src, img.width, img.height, { ...box, radius: 0 }))
        continue
      }
      const props = first(node, 'spPr'),
        geom = first(node, 'prstGeom')?.getAttribute('prst'),
        line = first(props, 'ln')
      const rich = pptText(node, baseShape, masterShape, color, scale)
      const { text } = rich
      const solid = [...(props?.children || [])].find((n) => n.localName === 'solidFill')
      if (geom === 'line' || node.localName === 'cxnSp')
        page.elements.push(
          createLineElement({
            ...box,
            stroke: color(line, '#202020'),
            strokeWidth: Math.max(1, Number(line?.getAttribute('w') || 0) * scale),
          }),
        )
      else if (solid || !text)
        page.elements.push(
          createShapeElement({ ellipse: 'ellipse', triangle: 'triangle', star5: 'star' }[geom] || 'rect', {
            ...box,
            fill: color(solid, first(props, 'noFill') ? 'transparent' : '#dddddd'),
            cornerRadius: geom === 'roundRect' ? 12 : 0,
            stroke: color(line, 'transparent'),
            strokeWidth: Number(line?.getAttribute('w') || 0) * scale,
          }),
        )
      if (text) page.elements.push(createTextElement({ ...box, ...rich }))
    }
    doc.pages.push(page)
  }
  return {
    doc,
    info:
      skipped +
      ' Objekte ausgelassen. Gruppen, Masterlayouts, Tabellen, Diagramme und Spezialeffekte werden nur eingeschränkt übernommen.',
  }
}
export async function importDocument(file, replace) {
  if (file.size > projectLimit) throw Error('Datei größer als 100 MB.')
  modal('Dokument importieren', '<p id="reading">Datei wird lokal gelesen …</p>')
  const el = $('#reading')
  const importer = /\.pdf$/i.test(file.name) ? pdfImport : pptxImport
  try {
    const { doc, info } = await importer(new Uint8Array(await file.arrayBuffer()), (i, n) => {
      if (!el.isConnected || !$('#modal').open) throw Error('Abgebrochen')
      el.textContent = 'Seite ' + i + ' / ' + n
    })
    doc.name = file.name.replace(/\.[^.]+$/, '').slice(0, 150)
    const json = serialize(doc)
    if (new Blob([json]).size > projectLimit) throw Error('Import größer als 100 MB.')
    const project = parseProject(json)
    await prepareImages(project)
    if (!el.isConnected || !$('#modal').open) return
    modal(
      'Import prüfen',
      '<b>' +
        esc(doc.name) +
        '</b><p>' +
        doc.pages.length +
        (doc.pages.length === 1 ? ' Seite · ' : ' Seiten · ') +
        doc.pages.flatMap((p) => p.elements).filter((e) => e.type === 'text').length +
        ' Textfelder</p><p>' +
        esc(info) +
        '</p>' +
        submitRow('Design öffnen'),
      () => replace(project),
    )
  } catch (err) {
    el.textContent = 'Import fehlgeschlagen. ' + err.message
  }
}
