import { $, esc, button, field, options, modal, submitRow, toast } from './ui.js'
import { formats, parseProject, serialize, projectLimit } from './model.js'
import { play, filmSize } from './movie.js'
import { raster, vector, pdf, imageBlob, office } from './render.js'
import { library, instantiate, categories } from './designs.js'

export function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name.replace(/[\\/:*?"<>|]/g, '-')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export function saveProject(doc) {
  const json = serialize(doc)
  const file = new Blob([json], { type: 'application/json' })
  if (file.size > projectLimit) {
    toast('Das Projekt ist größer als 100 MB. Verkleinere die eingebetteten Bilder vor dem Speichern.')
    return false
  }
  parseProject(json)
  download(file, doc.name + '.cdesign.json')
  toast('Projektdatei zum Download erstellt.')
  return true
}
export function exportDialog(history) {
  const { doc, page, index } = history
  const types = {
    png: 'PNG',
    jpeg: 'JPG',
    webp: 'WebP',
    svg: 'SVG',
    pdf: 'PDF · Bildqualität',
    vectorpdf: 'Vektor-PDF · Text durchsuchbar',
    pptx: 'PowerPoint · PPTX',
    movie: 'Video mit Ton',
  }
  const scales = [1, 2, 3].filter(
    (n) => doc.width * doc.height * n * n <= 32000000 && Math.max(doc.width, doc.height) * n <= 10000,
  )
  if (!scales.length) scales.push(0.5)
  modal(
    'Exportieren',
    `
    ${field('Dateiformat', '<select name="type">' + options(types, 'png') + '</select>')}
    ${field('Auflösung', '<select name="scale">' + options(Object.fromEntries(scales.map((n) => [n, n + '×  ·  ' + Math.floor(doc.width * n) + ' × ' + Math.floor(doc.height * n) + ' px'])), scales[0]) + '</select>')}
    <label class="check"><input name="transparent" type="checkbox">Transparenter Hintergrund</label>
    <p id="export-hint"></p><p class="muted">Für die weitere Bearbeitung nutze „Datei → Projekt speichern“.</p>
    ${submitRow('Herunterladen')}`,
    async ({ type, scale, transparent }) => {
      const status = $('#export-hint')
      status.textContent = 'Export wird erstellt …'
      let blob
      let ext = type
      if (type === 'movie') {
        const controller = new AbortController()
        const dlg = $('#modal'),
          stop = () => controller.abort()
        dlg.addEventListener('close', stop, { once: true })
        const screen = document.createElement('canvas')
        screen.className = 'proof'
        status.before(screen)
        try {
          blob = await play(
            doc,
            screen,
            controller.signal,
            (t, total) =>
              (status.textContent = 'Aufnahme · ' + t.toFixed(1) + ' / ' + total.toFixed(1) + ' s'),
            true,
          )
          ext = blob.type.split('/')[1]
        } finally {
          dlg.removeEventListener('close', stop)
          screen.remove()
        }
      } else if (type === 'vectorpdf' || type === 'pptx') {
        blob = await office(
          doc,
          type,
          Number(scale),
          (r) => (status.textContent = 'Export · ' + Math.round(r * 100) + ' %'),
        )
        if (type === 'vectorpdf') ext = 'pdf'
      } else if (type === 'pdf')
        blob = await pdf(doc, Number(scale), (n) => {
          status.textContent = 'Seite ' + n + ' von ' + doc.pages.length
        })
      else if (type === 'svg') blob = vector(doc, page)
      else
        blob = await imageBlob(
          raster(doc, page, Number(scale), transparent === 'on' && type !== 'jpeg'),
          type,
        )
      download(
        blob,
        doc.name +
          (['png', 'jpeg', 'webp', 'svg'].includes(type) && doc.pages.length > 1 ? '-' + (index + 1) : '') +
          '.' +
          (type === 'jpeg' ? 'jpg' : ext),
      )
    },
  )
  const change = () => {
    const type = $('[name=type]').value
    $('[name=transparent]').parentElement.hidden = !['png', 'webp'].includes(type)
    $('[name=scale]').parentElement.hidden = ['movie', 'svg'].includes(type)
    $('#export-hint').textContent =
      type === 'movie'
        ? 'Alle Seiten in Echtzeit · ' +
          filmSize(doc).join(' × ') +
          ' px. Je nach Browser WebM oder MP4. Lass den Tab im Vordergrund.'
        : type === 'pptx' || type === 'vectorpdf'
          ? 'Alle Seiten mit Text und Formen. Spezialeffekte, 3D und Videostandbilder werden als Bilder eingebettet.'
          : type === 'pdf'
            ? 'Alle Seiten als hochauflösende Bilder in einer PDF-Datei.'
            : 'Aktuelle Seite ' +
              (index + 1) +
              ' von ' +
              doc.pages.length +
              '.' +
              (type === 'svg' ? ' 3D-Objekte werden als PNG eingebettet.' : '')
  }
  $('[name=type]').onchange = change
  change()
}
export function formatDialog(doc, isNew, apply) {
  const sizes = Object.fromEntries(formats.map(([title, w, h], i) => [i, title + ' · ' + w + ' × ' + h]))
  sizes.custom = 'Eigene Größe'
  const idx = formats.findIndex(([_, w, h]) => doc.width === w && doc.height === h)
  const input = (key, n) =>
    `<input type="number" name="${key}" required min="32" max="8000" step="1" value="${n}">`
  modal(
    isNew ? 'Neues Design' : 'Format ändern',
    field('Format', '<select name="preset">' + options(sizes, idx < 0 ? 'custom' : idx) + '</select>') +
      '<div class="row">' +
      field('Breite (px)', input('width', doc.width)) +
      field('Höhe (px)', input('height', doc.height)) +
      '</div>' +
      (isNew
        ? ''
        : '<label class="check"><input type="checkbox" name="scale" checked>Inhalte aller Seiten proportional anpassen</label>') +
      submitRow(isNew ? 'Erstellen' : 'Übernehmen'),
    ({ width, height, scale }) => apply(Number(width), Number(height), !!scale),
  )
  const preset = $('[name=preset]')
  preset.onchange = () => {
    const f = formats[preset.value]
    if (f) {
      $('[name=width]').value = f[1]
      $('[name=height]').value = f[2]
    }
  }
  $('[name=width]').oninput = $('[name=height]').oninput = () => (preset.value = 'custom')
}
export function chooseTemplate(index, load) {
  const t = library[index]
  if (!t.fields) return load(instantiate(t))
  modal(
    t.name,
    t.fields
      .map((f) => field(f.label, `<input name="${f.key}" maxlength="500" value="${esc(f.example)}">`))
      .join('') + submitRow('Vorlage verwenden'),
    (data) => load(instantiate(t, data)),
  )
}
export function categoriesDialog() {
  modal(
    'Kategorien',
    '<div class="grid">' +
      Object.entries(categories)
        .map(([v, label]) => button('filter:' + v, null, label, 'outline'))
        .join('') +
      '</div>',
  )
}
export function pagesDialog({ doc, index }) {
  modal(
    'Seiten',
    `<div class="grid three">${doc.pages.map((_, i) => `<button type="button" class="tile ${i === index ? 'active' : ''}" data-act="page:${i}"><span class="art" id="thumb-${i}"></span>Seite ${i + 1}</button>`).join('')}</div>
    <div class="row wrap">${button('blankpage', 'Plus', 'Neue Seite', 'soft', true)}${button('copypage', 'Copy', 'Duplizieren', 'outline', true)}${button('delpage', 'Trash2', 'Seite löschen', 'outline', true, doc.pages.length === 1)}</div>`,
    null,
    'wide',
  )
  doc.pages.forEach((p, i) =>
    $('#thumb-' + i).append(raster(doc, p, Math.min(360 / doc.width, 370 / doc.height))),
  )
}
export function preview({ doc, index }, i = index) {
  modal(
    'Vorschau',
    `<div id="preview-content"></div><div class="spread">${button('preview:' + (i - 1), 'ChevronLeft', 'Zurück', 'outline', false, i <= 0)}<span>Seite ${i + 1} von ${doc.pages.length}</span>${button('preview:' + (i + 1), 'ChevronRight', 'Weiter', 'outline', false, i >= doc.pages.length - 1)}</div>`,
    null,
    'preview',
  )
  if (doc.pages[i].notes) {
    const details = document.createElement('details')
    details.innerHTML = '<summary>Sprechnotizen</summary><p>' + esc(doc.pages[i].notes) + '</p>'
    $('#modal form').append(details)
  }
  $('#modal form').insertAdjacentHTML(
    'beforeend',
    button('studio:play', 'Play', 'Alle Seiten abspielen', 'soft', true),
  )
  $('#preview-content').append(
    raster(doc, doc.pages[i], Math.min(1.5, 2200 / Math.max(doc.width, doc.height))),
  )
}
export function help() {
  modal(
    'Arbeiten mit CDESIGN',
    `<p>Wähle eine Vorlage oder beginne mit <b>Datei → Neues Design</b>. Ein Vorlagenwechsel lässt sich rückgängig machen.</p>
    <h3>Bearbeiten</h3><p>Ziehe Elemente auf der Seite. Die Eckpunkte ändern die Größe, der obere Griff dreht. Halte Alt gedrückt, um ohne Einrasten zu verschieben. Ein Doppelklick öffnet das Textfeld oder die Eigenschaften.</p>
    <p>Ziehe Ebenen in der Liste, um die Reihenfolge zu ändern. Auf kleinen Bildschirmen findest du dieselben Befehle unter „Eigenschaften“.</p>
    <h3>Gruppen & Layout</h3><p>Mit Umschalt und Klick oder dem Plus in der Ebenenliste wählst du mehrere Objekte aus. Gruppiere sie mit ⌘/Strg G und löse die Gruppe mit ⇧ ⌘/Strg G. Unter „Business“ findest du Lineale, Hilfslinien und den Designcheck.</p>
    <h3>Serien & Medien</h3><p>Lege Vorlagenfelder in Text- oder Bildebenen an und wähle „Business → Serie aus CSV“. Unter „Medien“ kannst du die Seitendauer, Übergänge und Sprechnotizen anpassen.</p>
    <h3>Tastatur</h3><p>⌘ oder Strg mit Z für Rückgängig, ⇧ Z für Wiederholen, D zum Duplizieren, S zum Speichern und O zum Öffnen. Pfeiltasten verschieben um einen Pixel, mit ⇧ um zehn. Entf löscht die Auswahl.</p>
    <h3>Lokal speichern</h3><p>Speichere dein Projekt als Datei, bevor du den Tab schließt. Es gibt keine automatische Speicherung. „Versionen & Vorlagen“ sichert auf Wunsch lokale Kopien im Browserprofil.</p>
    ${button('licenses', null, 'Quellen und Lizenzen', 'outline')}`,
  )
}
