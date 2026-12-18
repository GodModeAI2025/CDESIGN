import { $, $$, field, esc, modal, submitRow, toast } from './ui.js'
import { copyElement, round, resizeElement, projectLimit, serialize, parseProject } from './model.js'
import { uid } from './canvix/types.ts'
import { raster } from './render.js'

function validate(doc) {
  const json = serialize(doc)
  if (new Blob([json]).size > projectLimit)
    throw Error('Projekt größer als 100 MB. Wähle weniger Seiten oder Ebenen aus.')
  parseProject(json)
}

// Design coordinates, including the rotated bounds. Keep the drawing order independent
// of the visual order of cells. Scale all cells together only when space runs out.
export function gridLayout(boxes, doc, columns, gap) {
  const rows = Math.ceil(boxes.length / columns)
  const width = Math.max(...boxes.map((b) => b.width), 1)
  const height = Math.max(...boxes.map((b) => b.height), 1)
  const sx = gap * (columns - 1),
    sy = gap * (rows - 1)
  const scale = Math.min(1, (doc.width - sx) / (columns * width), (doc.height - sy) / (rows * height))
  if (scale <= 0 || boxes.some(({ e }) => [e.width, e.height].some((n) => n > 0 && n * scale < 0.01)))
    throw Error('Zu wenig Platz. Verringere den Abstand oder ändere die Spaltenzahl.')
  const start = (prop, size, n, cell, spaces) => {
    const center =
      (Math.min(...boxes.map((b) => b[prop])) + Math.max(...boxes.map((b) => b[prop] + b[size]))) / 2
    const total = n * cell * scale + spaces
    return Math.max(0, Math.min(doc[size] - total, center - total / 2))
  }
  const left = start('x', 'width', columns, width, sx),
    top = start('y', 'height', rows, height, sy)
  const positions = new Map()
  const sorted = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x)
  for (let i = 0; i < sorted.length; i++) {
    const b = sorted[i],
      e = b.e,
      copy = copyElement(e)
    copy.id = e.id
    if (scale < 1) resizeElement(copy, e.width * scale, e.height * scale)
    copy.x = round(left + (i % columns) * (width * scale + gap) + (e.x - b.x + (width - b.width) / 2) * scale)
    copy.y = round(
      top + Math.floor(i / columns) * (height * scale + gap) + (e.y - b.y + (height - b.height) / 2) * scale,
    )
    positions.set(e.id, copy)
  }
  return { positions, scale, rows }
}

export function arrangeDialog({ history, board, items, change }) {
  if (items.length < 2 || items.some((e) => e.locked || !e.visible || !board.nodes.has(e.id)))
    throw Error('Wähle mindestens zwei sichtbare, entsperrte Ebenen.')
  const { doc, page } = history
  const boxes = items.map((e) => ({
    e,
    ...board.nodes.get(e.id).getClientRect({ relativeTo: board.design, skipShadow: true }),
  }))
  const plan = ({ columns, gap }) => gridLayout(boxes, doc, +columns, +gap)
  const result = (positions) => page.elements.map((e) => positions.get(e.id) || e)
  modal(
    'Als Raster anordnen',
    '<div class="row">' +
      field(
        'Spalten',
        '<input required type="number" name="columns" min="1" max="' +
          items.length +
          '" value="' +
          Math.ceil(Math.sqrt(items.length)) +
          '">',
      ) +
      field(
        'Abstand in px',
        '<input required type="number" name="gap" min="0" max="8000" value="' +
          Math.min(16, Math.floor(Math.min(doc.width, doc.height) / items.length / 3)) +
          '">',
      ) +
      '</div><div class="arrange-preview"></div><small id="grid-info" role="status"></small>' +
      submitRow('Anordnen'),
    (data) => {
      const { positions } = plan(data)
      const elements = result(positions)
      validate({ ...doc, pages: doc.pages.map((p) => (p === page ? { ...p, elements } : p)) })
      change(() => {
        page.elements = elements
      })
    },
  )
  const form = $('#modal form')
  const preview = () => {
    const send = form.querySelector('button[type=submit]')
    send.disabled = true
    const area = $('.arrange-preview'),
      info = $('#grid-info')
    area.replaceChildren()
    if (!form.checkValidity()) {
      info.textContent = 'Prüfe die Spaltenzahl und den Abstand.'
      return
    }
    try {
      const { positions, scale, rows } = plan(Object.fromEntries(new FormData(form)))
      area.append(
        raster(doc, { ...page, elements: result(positions) }, Math.min(660 / doc.width, 420 / doc.height)),
      )
      info.textContent =
        items.length +
        ' Ebenen · ' +
        rows +
        (rows === 1 ? ' Zeile' : ' Zeilen') +
        ' · ' +
        (scale < 1 ? 'Größe auf ' + round(scale * 100) + ' % angepasst' : 'Originalgröße')
      send.disabled = false
    } catch (e) {
      info.textContent = e.message
    }
  }
  form.oninput = preview
  preview()
}

export function distributeDialog({ history, items, change }) {
  const { doc, page } = history
  if (!items.length || items.some((e) => !e.visible || e.type === 'audio') || doc.pages.length < 2)
    throw Error('Wähle sichtbare Ebenen und füge eine weitere Seite hinzu.')
  const targets = doc.pages.map((p, i) => ({ p, i })).filter((t) => t.p !== page)
  modal(
    'Auf andere Seiten übertragen',
    '<p>' +
      items.length +
      (items.length === 1 ? ' Ebene' : ' Ebenen') +
      ' von Seite ' +
      (history.index + 1) +
      '. Position, Größe und Gruppen bleiben erhalten.</p>' +
      '<div class="row"><button id="all-pages" type="button" class="soft">Alle Seiten</button><button id="no-pages" type="button" class="outline">Keine</button></div>' +
      '<div class="target-pages">' +
      targets
        .map(
          ({ p, i }) =>
            '<label class="check"><input type="checkbox" name="target" value="' +
            i +
            '" checked> Seite ' +
            (i + 1) +
            (p.label ? ' · ' + esc(p.label) : '') +
            (p.hidden ? ' (ausgeblendet)' : '') +
            '</label>',
        )
        .join('') +
      '</div>' +
      '<small role="status" id="page-count"></small>' +
      submitRow('Auswahl kopieren'),
    () => {
      const indices = new Set(chosen().map((n) => Number(n.value)))
      if (!indices.size) throw Error('Wähle eine Zielseite.')
      const pages = doc.pages.map((p, i) => {
        if (!indices.has(i)) return p
        if (p.elements.length + items.length > 1000)
          throw Error('Auf Seite ' + (i + 1) + ' wären mehr als 1.000 Ebenen.')
        const groups = new Map()
        const copies = items.map((e) => {
          const copy = copyElement(e)
          if (e.groupId) {
            if (!groups.has(e.groupId)) groups.set(e.groupId, uid('group'))
            copy.groupId = groups.get(e.groupId)
          }
          return copy
        })
        return { ...p, elements: [...p.elements, ...copies] }
      })
      validate({ ...doc, pages })
      change(() => {
        doc.pages = pages
      })
      toast('Auswahl auf ' + indices.size + (indices.size === 1 ? ' Seite kopiert.' : ' Seiten kopiert.'))
    },
  )
  const chosen = () => $$('#modal [name=target]:checked')
  const refresh = () => {
    const n = chosen().length
    $('#page-count').textContent =
      n + (n === 1 ? ' Zielseite' : ' Zielseiten') + ' · Die ursprüngliche Auswahl bleibt erhalten.'
    $('#modal [type=submit]').disabled = !n
    $('#all-pages').disabled = n === targets.length
    $('#no-pages').disabled = !n
  }
  for (const id of ['all-pages', 'no-pages'])
    $('#' + id).onclick = () => {
      for (const input of $$('#modal [name=target]')) input.checked = id === 'all-pages'
      refresh()
    }
  $('#modal form').onchange = refresh
  refresh()
}
