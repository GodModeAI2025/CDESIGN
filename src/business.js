import { createChartElement, createTableElement } from './canvix/types.ts'
import { editText } from './text-edit.js'
import { textRanges } from './text-layout.js'
import { parseCsv, extractFieldKeys } from './canvix/templates/fields.ts'
import { copyPage, layerName, parseProject, serialize } from './model.js'

const hex = (c) => /^#[0-9a-f]{6}$/i.test(c)
export function luminance(c) {
  return c
    .slice(1)
    .match(/../g)
    .reduce((sum, p, i) => {
      const v = parseInt(p, 16) / 255
      return sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    }, 0)
}
// Keep the lightness order when assigning a palette, as in OpenDesign.
export function applyBrand(doc, brand) {
  if (new Set(brand.colors.map((c) => c.toLowerCase())).size < 2)
    throw Error('Zum Anwenden brauchst du mindestens zwei verschiedene Farben.')
  const slots = []
  function collect(o) {
    if (!o) return
    for (const key of [
      'color',
      'fill',
      'from',
      'to',
      'stroke',
      'borderColor',
      'textColor',
      'headerFill',
      'headerTextColor',
      'effectColor',
    ]) {
      if (hex(o[key])) slots.push([o, key])
    }
  }
  for (const p of doc.pages) {
    collect(p.background)
    for (const e of p.elements) {
      if (e.locked) continue
      collect(e)
      collect(e.fillGradient)
      e.cells?.forEach(collect)
      e.series?.forEach(collect)
      if (e.fontFamily)
        e.fontFamily = brand.heading && (e.bold || e.fontSize > doc.width * 0.05) ? brand.heading : brand.font
    }
  }
  const rank = (a, b) => luminance(a) - luminance(b)
  const tones = [...new Set(slots.map(([o, key]) => o[key].toLowerCase()))].sort(rank)
  const target = [...brand.colors].sort(rank)
  for (const [o, key] of slots) {
    const i = tones.indexOf(o[key].toLowerCase())
    o[key] = target[Math.round((i * (target.length - 1)) / Math.max(1, tones.length - 1))]
  }
  doc.brand = structuredClone(brand)
}
export function csv(text) {
  text = text.replace(/^\uFEFF/, '')
  const first = text.split(/\r?\n/)[0],
    sep = first.includes('\t') ? '\t' : first.includes(';') ? ';' : ','
  if (sep !== ',') {
    let quoted = false
    text = text.replace(/[";,\t]/g, (c) => {
      if (c === '"') quoted = !quoted
      if (quoted) return c
      return c === sep ? ',' : c === ',' ? '\u001f' : c
    })
  }
  const rows = parseCsv(text).map((row) => row.map((c) => c.replaceAll('\u001f', ',')))
  if (!rows.length || rows.some((r) => r.length !== rows[0].length))
    throw Error('Bitte gleich viele Spalten in jeder Zeile verwenden.')
  return rows
}
export function dataElement(type, doc, text, kind, accent, old) {
  const rows = csv(text),
    cols = rows[0].length
  const width = old?.width || doc.width * 0.76,
    height = old?.height || Math.min(width * 0.65, doc.height * 0.72)
  const box = {
    width,
    height,
    x: (doc.width - width) / 2,
    y: (doc.height - height) / 2,
    fontSize: Math.max(1, Math.round(width * 0.034)),
  }
  if (old)
    for (const k of [
      'id',
      'x',
      'y',
      'opacity',
      'rotation',
      'fontSize',
      'fontFamily',
      'fill',
      'textColor',
      'animation',
      'groupId',
    ])
      if (old[k] !== undefined) box[k] = old[k]
  if (type === 'table') {
    if (cols > 12 || rows.length > 40 || rows.flat().some((s) => s.length > 1000))
      throw Error('Maximal 40 Zeilen, 12 Spalten und 1.000 Zeichen je Zelle.')
    return createTableElement({
      ...box,
      cols,
      rows: rows.length,
      headerFill: accent,
      fill: box.fill || '#ffffff',
      rowHeight: height / rows.length,
      cells: rows.flat().map((text) => ({ text })),
    })
  }
  if (cols < 2 || cols > 7 || rows.length < 2 || rows.length > 25 || rows.flat().some((s) => s.length > 120))
    throw Error('Benötigt werden eine Kopfzeile, 1 bis 24 Zeilen und 1 bis 6 Zahlenreihen.')
  if (['line', 'area', 'scatter'].includes(kind) && rows.length < 3)
    throw Error('Ein Liniendiagramm benötigt mindestens zwei Datenpunkte.')
  if (
    kind === 'scatter' &&
    rows.slice(1).some((r) => !r[0].trim() || !Number.isFinite(Number(r[0].replace(',', '.'))))
  )
    throw Error('Für XY-Punkte bitte in der ersten Spalte Zahlen einsetzen.')
  if (['donut', 'pie', 'progress'].includes(kind) && cols !== 2)
    throw Error('Für ein Ringdiagramm bitte nur eine Zahlenreihe verwenden.')
  const colors = [accent, '#00ac99', '#ff7054', '#fcc44b', '#1876da', '#e7468a']
  const series = rows[0].slice(1).map((name, i) => ({
    name,
    color: colors[i],
    values: rows.slice(1).map((r) => {
      const s = r[i + 1].trim(),
        n = Number(s.replace(',', '.'))
      if (
        !s ||
        !Number.isFinite(n) ||
        Math.abs(n) > 1e9 ||
        (['donut', 'pie', 'progress'].includes(kind) && n < 0) ||
        (kind === 'progress' && n > 100)
      )
        throw Error('Bitte gültige Zahlen für die Datenreihen eintragen.')
      return n
    }),
  }))
  return {
    ...createChartElement('bar', {
      barMode: kind === 'stack' ? 'stack' : 'group',
      ...box,
      series,
      labels: rows.slice(1).map((row) => row[0]),
      showValues: true,
    }),
    kind: kind === 'stack' ? 'bar' : kind,
  }
}
export function dataText(e) {
  const rows =
    e.type === 'table'
      ? Array.from({ length: e.rows }, (_, i) =>
          e.cells.slice(i * e.cols, (i + 1) * e.cols).map((c) => c.text),
        )
      : [
          ['Kategorie', ...e.series.map((s) => s.name)],
          ...e.labels.map((v, i) => [v, ...e.series.map((s) => s.values[i])]),
        ]
  return rows.map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(';')).join('\n')
}
export function fields(doc) {
  const keys = new Map(extractFieldKeys(doc.pages).map((k) => [k, 'text']))
  for (const p of doc.pages)
    for (const e of p.elements)
      if (e.fieldName) {
        if (keys.has(e.fieldName) && keys.get(e.fieldName) !== e.type)
          throw Error('Feld „' + e.fieldName + '“ wird zugleich für Text und Bilder verwendet.')
        keys.set(e.fieldName, e.type)
      }
  return keys
}
export function series(doc, text, pictures = new Map(), fit = () => {}) {
  const keys = fields(doc)
  const [first, ...rows] = csv(text)
  const header = first.map((s) => s.trim().toLowerCase())
  if (!keys.size) throw Error('Lege zuerst ein Text- oder Bildfeld an.')
  for (const k of keys.keys()) if (!header.includes(k)) throw Error('Spalte fehlt – ' + k)
  if (new Set(header).size !== header.length) throw Error('Spaltennamen müssen eindeutig sein.')
  if (rows.some((row) => row.some((v) => v.length > 500))) throw Error('Maximal 500 Zeichen je Feld.')
  if (!rows.length || rows.length * doc.pages.length > 100)
    throw Error('Die Serie muss 1 bis 100 Seiten ergeben.')
  const pages = rows.flatMap((row) => {
    const values = new Map(header.map((k, i) => [k, row[i]]))
    return doc.pages.map((page) => {
      const p = copyPage(page)
      for (const e of p.elements) {
        if (e.type === 'text') {
          const before = e.text
          const edits = e.fieldName
            ? [[0, before.length, values.get(e.fieldName)]]
            : Array.from(before.matchAll(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/gi), (m) => [
                m.index,
                m.index + m[0].length,
                values.get(m[1].toLowerCase()),
              ])
          editText(e, edits)
          if (e.text !== before) fit(e, before)
        } else if (e.type === 'image' && e.fieldName) {
          const file = values.get(e.fieldName),
            img = pictures.get(file)
          if (!img) throw Error('Lokales Bild fehlt – ' + file)
          Object.assign(e, { src: img.src, naturalWidth: img.width, naturalHeight: img.height })
          delete e.svg
          delete e.qr
          delete e.retouch
          if (e.frame) e.frame = 'filled'
        }
      }
      return p
    })
  })
  return parseProject(serialize({ ...doc, name: (doc.name + ' · Serie').slice(0, 150), pages }))
}
// Store indices rather than whole runs so separate size and contrast repairs
// compose in a single undo step without replacing the other style properties.
export function applyDesignFix(e, { fix, targets }) {
  if (!e || e.locked || !fix) return
  for (const index of targets) {
    const style = index === -1 ? e : e.runs?.[index]
    if (style) Object.assign(style, fix)
  }
}
export function checkDesign(doc) {
  const issues = []
  doc.pages.forEach((p, page) => {
    p.elements.forEach((e, i) => {
      if (!e.visible || e.type === 'audio') return
      function warn(reason, fix, styles = [e]) {
        issues.push({
          page,
          id: e.id,
          title: String(layerName(e)).slice(0, 48),
          reason,
          fix: e.locked ? null : fix,
          targets: styles.map((style) => (style === e ? -1 : e.runs.indexOf(style))),
        })
      }
      if (e.x > doc.width || e.y > doc.height || e.x + e.width < 0 || e.y + e.height < 0)
        warn('Außerhalb der Seite', { x: 0, y: 0 })
      if (e.type === 'image') {
        if (!e.alt) warn('Alternativtext fehlt')
        if (
          e.naturalWidth < e.width * (e.cropZoom || 1) * 0.8 ||
          e.naturalHeight < e.height * (e.cropZoom || 1) * 0.8
        )
          warn('Geringe Bildauflösung')
      }
      if (e.type !== 'text') return
      if (!e.text.trim()) warn('Leeres Textfeld')
      const styles = new Set()
      if (e.curve || !e.runs?.length || (e.listStyle && e.listStyle !== 'none')) styles.add(e)
      if (!e.curve && e.runs?.length)
        for (const { start, end, style } of textRanges(e))
          if (e.text.slice(start, end).trim()) styles.add(style)
      const minimum = Math.max(10, doc.width * 0.012)
      const sizes = new Set([...styles].map((style) => (style.fontSize == null ? e : style)))
      const small = [...sizes].filter((style) => style.fontSize < minimum)
      if (small.length) warn('Sehr kleine Schrift', { fontSize: Math.ceil(minimum) }, small)
      const x = e.x + e.width / 2,
        y = e.y + e.fontSize / 2
      const below = p.elements
        .slice(0, i)
        .reverse()
        .find(
          (b) =>
            b.visible &&
            b.type !== 'audio' &&
            x >= b.x &&
            x <= b.x + b.width &&
            y >= b.y &&
            y <= b.y + b.height,
        )
      const bg = below
        ? below.type === 'rect' && !below.fillGradient && below.opacity === 1 && below.fill
        : p.background.color
      if (!hex(bg)) return
      const l = luminance(bg) + 0.05
      let lowest = Infinity
      const faint = [...styles].filter((style) => {
        if (!hex(style.fill) || (style === e && e.fillGradient)) return false
        const t = luminance(style.fill) + 0.05
        const ratio = Math.max(l / t, t / l)
        if (ratio >= ((style.fontSize ?? e.fontSize) >= 24 ? 3 : 4.5)) return false
        lowest = Math.min(lowest, ratio)
        return true
      })
      if (faint.length)
        warn('Wenig Kontrast · ' + lowest.toFixed(1) + ' ∶ 1', { fill: l > 0.229 ? '#000000' : '#ffffff' }, faint)
    })
  })
  return issues
}
export function storeItem(action, key, value) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('cdesign-studio', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('library')
    request.onerror = () => reject(Error('Lokaler Speicher ist nicht verfügbar.'))
    request.onsuccess = () => {
      const db = request.result,
        tx = db.transaction('library', action === 'get' || action === 'getAllKeys' ? 'readonly' : 'readwrite')
      const store = tx.objectStore('library')
      if (action === 'batch') {
        for (const [name, value] of key) {
          if (value === undefined) store.delete(name)
          else store.put(value, name)
        }
      }
      const job =
        action === 'batch'
          ? {}
          : action === 'put'
            ? store.put(value, key)
            : action === 'getAllKeys'
              ? store.getAllKeys()
              : store[action](key)
      tx.oncomplete = () => {
        db.close()
        resolve(job.result)
      }
      tx.onabort = () => {
        db.close()
        reject(Error('Speicherzugriff fehlgeschlagen. Prüfe den freien Speicherplatz.'))
      }
    }
  })
}
