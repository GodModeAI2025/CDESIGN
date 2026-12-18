import { $, esc, button, field, options, modal, submitRow, toast } from './ui.js'
import { formats, parseProject, serialize, projectLimit, layerName } from './model.js'
import { archive, gif, pickPages, printPDF } from './outputs.js'
import { play, filmSize } from './movie.js'
import { raster, vector, pdf, imageBlob, office, rasterLayer, flatBlend } from './render.js'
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
function exportNotice(doc, pages, format) {
  const box = $('#export-preflight')
  box.replaceChildren()
  box.hidden = !['svg', 'vectorpdf', 'pptx'].includes(format)
  if (box.hidden) return
  const notes = []
  let count = 0,
    variable = false
  const add = (index, label, named) => {
    count++
    if (notes.length < 20)
      notes.push(
        '<li>' +
          index +
          ' · <span' +
          (named ? ' translate="no"' : '') +
          '>' +
          esc(label.slice(0, 80)) +
          '</span></li>',
      )
  }
  for (const page of pages) {
    const index = doc.pages.indexOf(page) + 1
    if (flatBlend(page)) {
      add(index, 'Ganze Seite wegen Mischmodus')
      continue
    }
    for (const e of page.elements) {
      if (!e.visible || e.type === 'audio') continue
      if (
        rasterLayer(e, format) ||
        (format === 'pptx' && ['chart', 'table', 'path', 'stroke'].includes(e.type)) ||
        (format === 'vectorpdf' && e.type === 'sticker')
      )
        add(index, layerName(e) || e.type, !!(e.name || e.text))
      else if (e.fontWeight && ![400, 700].includes(e.fontWeight)) variable = true
    }
  }
  if (count)
    box.innerHTML =
      '<details><summary><strong>Ausgabe als Bild</strong> (' +
      count +
      ')</summary><ul style="overflow-wrap:anywhere;max-height:9rem;overflow:auto">' +
      notes.join('') +
      (count > notes.length ? '<li>… +' + (count - notes.length) + '</li>' : '') +
      '</ul></details>'
  if (format === 'pptx')
    box.insertAdjacentHTML(
      'beforeend',
      '<p>Prüfe die Schriftarten auf dem Zielgerät. PowerPoint kann den Umbruch ändern.</p>',
    )
  if (variable && format !== 'svg')
    box.insertAdjacentHTML(
      'beforeend',
      '<p>Die mittleren Schriftstärken werden im PDF und in PowerPoint auf Normal oder Fett abgebildet.</p>',
    )
}
export function exportDialog(history) {
  const { doc: source, page, index } = history
  const doc = source
  const singlePage = ['png', 'jpeg', 'webp', 'svg']
  const types = {
    png: 'PNG',
    jpeg: 'JPG',
    webp: 'WebP',
    svg: 'SVG',
    pdf: 'PDF · Bildqualität',
    vectorpdf: 'Vektor-PDF · Text durchsuchbar',
    pptx: 'PowerPoint · PPTX',
    movie: 'Video mit Ton',
    gif: 'Animiertes GIF',
    zip: 'ZIP · Einzeldateien',
    print: 'Druck-PDF · 300 dpi',
  }
  const scales = [1, 2, 3].filter(
    (n) => doc.width * doc.height * n * n <= 32000000 && Math.max(doc.width, doc.height) * n <= 10000,
  )
  if (!scales.length) scales.push(0.5)
  modal(
    'Exportieren',
    `
    ${page.hidden ? '<p class="action-hint">Diese Seite ist ausgeblendet. Exportiere die sichtbaren Seiten oder blende diese Seite für ein Einzelbild wieder ein.</p>' : ''}
    ${field('Dateiformat', '<select name="type">' + options(types, 'png') + '</select>')}
    ${field('Auflösung', '<select name="scale">' + options(Object.fromEntries(scales.map((n) => [n, n + '×  ·  ' + Math.floor(doc.width * n) + ' × ' + Math.floor(doc.height * n) + ' px'])), scales[0]) + '</select>')}
    <label class="check"><input name="transparent" type="checkbox">Transparenter Hintergrund</label>
    <div id="range-box">${field('Seiten · leer für alle sichtbaren', '<input name="pages" placeholder="1, 3-5">')}</div>
    <div id="zip-box">${field('Dateien im ZIP', '<select name="format"><option value="png">PNG</option><option value="jpeg">JPG</option><option value="webp">WebP</option><option value="svg">SVG</option></select>')}</div>
    <div id="quality-box">${field('Bildqualität in % · JPG und WebP', '<input type="number" min="10" max="100" name="quality" value="96" required>')}</div>
    <div class="row" id="gif-box">${field('Längste Kante', '<select name="size"><option>360</option><option selected>540</option><option>720</option><option>900</option></select>')}${field('Bilder / Sekunde', '<select name="fps"><option>5</option><option selected>10</option><option>15</option><option>20</option></select>')}</div>
    <div class="row" id="print-box">${field('Breite in mm', '<input required type="number" min="10" max="800" name="mm" value="210">')}${field('Beschnitt in mm', '<input required type="number" name="bleed" min="0" max="12" value="3">')}</div>
    <p id="export-hint"></p><div id="export-preflight" aria-live="polite"></div><p class="muted">Für die weitere Bearbeitung nutze „Datei → Projekt speichern“.</p>
    ${submitRow('Herunterladen')}`,
    async ({ type, scale, transparent, pages, format, quality, fps, size, mm, bleed }) => {
      const doc = {
        ...source,
        pages: singlePage.includes(type) ? [page] : pickPages(source, pages),
      }
      if (!doc.pages.length || doc.pages.every((p) => p.hidden))
        throw Error('Bitte zuerst eine sichtbare Seite wählen.')
      const status = $('#export-hint')
      status.textContent = 'Export wird erstellt …'
      let blob
      let ext = type
      const progress = (n) => (status.textContent = 'Seite ' + n + ' von ' + doc.pages.length)
      if (type === 'zip') blob = await archive(doc, format, +scale, +quality / 100, progress)
      else if (type === 'print') {
        blob = await printPDF(doc, +mm, +bleed, progress)
        ext = 'pdf'
      } else if (type === 'gif') {
        const ctrl = new AbortController()
        $('#modal').addEventListener('close', () => ctrl.abort(), { once: true })
        blob = await gif(
          doc,
          +size,
          +fps,
          ctrl.signal,
          (t, total) => (status.textContent = t.toFixed(1) + ' / ' + total.toFixed(1) + ' s'),
        )
      } else if (type === 'movie') {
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
          +quality / 100,
        )
      download(
        blob,
        doc.name +
          (singlePage.includes(type) && source.pages.length > 1 ? '-' + (index + 1) : '') +
          '.' +
          (type === 'jpeg' ? 'jpg' : ext),
      )
    },
  )
  const formatSelect = $('#modal [name=type]')
  if (page.hidden) {
    for (const option of formatSelect.options) option.disabled = singlePage.includes(option.value)
    formatSelect.value = 'pdf'
  }
  const change = () => {
    const type = formatSelect.value
    const effective = type === 'zip' ? $('[name=format]').value : type
    const transparent = $('[name=transparent]'),
      scale = $('[name=scale]')
    transparent.disabled = transparent.parentElement.hidden = !['png', 'webp'].includes(type)
    scale.disabled = scale.parentElement.hidden = ['movie', 'svg', 'gif', 'print'].includes(effective)
    for (const k of ['gif', 'zip', 'print', 'range', 'quality']) {
      const box = $('#' + k + '-box')
      box.hidden =
        k === 'range'
          ? singlePage.includes(type)
          : k === 'quality'
            ? !['jpeg', 'webp'].includes(effective)
            : k !== type
      for (const input of box.querySelectorAll('input,select')) input.disabled = box.hidden
    }
    $('#export-hint').textContent =
      type === 'gif'
        ? 'Animation ohne Ton in Echtzeit. Lass den Tab im Vordergrund.'
        : type === 'print'
          ? 'RGB-Raster mit Schnittmarken und verlängerten Randpixeln.'
          : type === 'zip'
            ? 'Eine Datei pro sichtbarer Seite.'
            : type === 'movie'
              ? 'Sichtbare Seiten in Echtzeit · ' +
                filmSize(doc).join(' × ') +
                ' px. Je nach Browser WebM oder MP4. Lass den Tab im Vordergrund.'
              : type === 'pptx' || type === 'vectorpdf'
                ? 'Sichtbare Seiten mit Text und Formen. Spezialeffekte, 3D und Videostandbilder werden als Bilder eingebettet.'
                : type === 'pdf'
                  ? 'Sichtbare Seiten als hochauflösende Bilder in einer PDF-Datei.'
                  : 'Aktuelle Seite ' +
                    (index + 1) +
                    ' von ' +
                    doc.pages.length +
                    '.' +
                    (type === 'svg' ? ' 3D-Objekte werden als PNG eingebettet.' : '')
    let pages = [page]
    if (!singlePage.includes(type)) {
      try {
        pages = pickPages(source, $('#modal [name=pages]').value)
      } catch {
        pages = []
      }
    }
    exportNotice(source, pages, effective)
  }
  $('[name=type]').onchange = change
  $('[name=format]').onchange = change
  $('#modal [name=pages]').oninput = change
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
export function pagesDialog(history, change) {
  const { doc, index } = history
  modal(
    'Seiten',
    `<div class="grid three">${doc.pages.map((_, i) => `<div class="stack page-card"><button type="button" class="tile ${i === index ? 'active' : ''}" data-act="page:${i}"><span class="art" id="thumb-${i}"></span>Seite ${i + 1}</button><input data-label="${i}" aria-label="Seitenname ${i + 1}" placeholder="Seite ${i + 1}" maxlength="120" value="${esc(_.label)}"><div class="row">${button('left:' + i, 'ChevronLeft', 'Nach vorne', '', false, !i)}${button('right:' + i, 'ChevronRight', 'Nach hinten', '', false, i === doc.pages.length - 1)}${button('hidden:' + i, _.hidden ? 'EyeOff' : 'Eye', _.hidden ? 'Einblenden' : 'Ausblenden', _.hidden ? 'soft' : '')}</div></div>`).join('')}</div>
    <div class="row wrap">${button('blankpage', 'Plus', 'Neue Seite', 'soft', true)}${button('copypage', 'Copy', 'Duplizieren', 'outline', true)}${button('delpage', 'Trash2', 'Seite löschen', 'outline', true, doc.pages.length === 1)}</div>`,
    null,
    'wide',
  )
  for (const input of document.querySelectorAll('[data-label]'))
    input.onchange = () => change(() => (doc.pages[+input.dataset.label].label = input.value.trim()))
  for (const btn of document.querySelectorAll('.page-card .row button'))
    btn.onclick = () => {
      const [cmd, n] = btn.dataset.act.split(':'),
        i = +n,
        current = history.page
      change(() => {
        if (cmd === 'hidden') doc.pages[i].hidden = !doc.pages[i].hidden
        else doc.pages.splice(i + (cmd === 'left' ? -1 : 1), 0, ...doc.pages.splice(i, 1))
        history.index = doc.pages.indexOf(current)
      })
      pagesDialog(history, change)
    }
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
    details.innerHTML =
      '<summary>Sprechnotizen</summary><p translate="no">' + esc(doc.pages[i].notes) + '</p>'
    $('#modal form').append(details)
  }
  $('#modal form').insertAdjacentHTML(
    'beforeend',
    button('studio:play', 'Play', 'Alle Seiten abspielen', 'soft', true) +
      button('pro:present:' + i, 'NotebookPen', 'Referentenansicht', 'outline', true),
  )
  $('#preview-content').append(
    raster(doc, doc.pages[i], Math.min(1.5, 2200 / Math.max(doc.width, doc.height))),
  )
}
export function help() {
  modal(
    'Arbeiten mit CDESIGN',
    `<p>Wähle eine Vorlage oder beginne mit <b>Datei → Neues Design</b>. Zum Suchen eines Befehls drücke <b>⌘ K</b> oder <b>Strg K</b>. Du siehst bei gesperrten Befehlen, was noch fehlt.</p>
    <h3>Bearbeiten</h3><p>Ziehe Elemente auf der Seite. Die Eckpunkte ändern die Größe, der obere Griff dreht. Halte Alt gedrückt, um ohne Einrasten zu verschieben. Ein Doppelklick öffnet das Textfeld oder die Eigenschaften.</p>
    <p>Ziehe Ebenen in der Liste, um die Reihenfolge zu ändern. Auf kleinen Bildschirmen findest du dieselben Befehle unter „Eigenschaften“.</p>
    <h3>Gruppen & Layout</h3><p>Ziehe auf einer freien Stelle einen Auswahlrahmen oder wähle mehrere Ebenen mit Umschalt und Klick aus. Ein Rechtsklick oder langes Drücken öffnet passende Befehle. Mit zwei Fingern zoomst du. In den Eigenschaften kannst du deine Auswahl als Raster anordnen oder auf andere Seiten übertragen. Gruppiere sie mit ⌘/Strg G und löse die Gruppe mit ⇧ ⌘/Strg G. Unter „Business“ findest du Lineale, Hilfslinien und den Designcheck.</p>
    <h3>Text und Bild</h3><p>Wähle ein Textfeld. Stelle die Liste und das automatische Einpassen in den Eigenschaften ein. Für einen Zuschnitt wähle ein Foto und dann „Bild zuschneiden“.</p>
    <h3>Rückmeldungen</h3><p>Öffne „Datei → Team & Kommentare“. Verankere einen Kommentar auf der Seite oder an deiner Auswahl. In der gemeinsamen Sitzung siehst du auch Zeiger und Auswahl der anderen Person.</p>
    <h3>Serien & Medien</h3><p>Lege Vorlagenfelder in Text- oder Bildebenen an und wähle „Business → Serie aus CSV“. Unter „Medien“ kannst du die Seitendauer, Übergänge und Sprechnotizen anpassen.</p>
    <h3>Tastatur</h3><p>⌘ oder Strg mit Z für Rückgängig, ⇧ Z für Wiederholen, D zum Duplizieren, S zum Speichern und O zum Öffnen. Pfeiltasten verschieben um einen Pixel, mit ⇧ um zehn. Entf löscht die Auswahl.</p>
    <h3>Lokal speichern</h3><p>Speichere dein Projekt als Datei, bevor du den Tab schließt. Unter „Meine Projekte“ kannst du die Autosicherung ein- oder ausschalten. Bei aktiver Sicherung findest du am bisherigen Projekt über das Uhrsymbol auch den Stand vor einem Vorlagenwechsel, einer Formatänderung, Seitenlöschung oder Übersetzung. „Versionen & Vorlagen“ sichert auf Wunsch lokale Kopien im Browserprofil.</p>
    <p><a href="#impressum">Impressum</a> · <a href="#datenschutz">Datenschutz</a> · <a href="#ki-hinweise">KI-Hinweise</a></p>
    ${button('licenses', null, 'Quellen und Lizenzen', 'outline')}`,
  )
}
