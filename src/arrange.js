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
      '<button class="outline" type="button" id="move-pages" ' +
      (items.some((e) => e.locked) ? 'disabled' : '') +
      '>Auf eine andere Seite verschieben</button>' +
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
  $('#move-pages').onclick = () => moveDialog({ history, items, change }, targets)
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

// A move preserves element identities, unlike distribute/copy, so comments can follow.
function moveDialog({ history, items, change }, targets) {
  const { doc, page } = history
  const ids = new Set(items.map((e) => e.id))
  const w = doc.width,
    h = doc.height,
    scale = Math.min(240 / w, 180 / h)
  const center = (axis, size) =>
    (Math.min(...items.map((e) => e[axis])) + Math.max(...items.map((e) => e[axis] + e[size]))) / 2
  let pending
  modal(
    'Auswahl verschieben',
    '<p>Ziehe die Auswahl von der Vorschau auf eine Zielseite. Ein Klick auf eine Seite behält die Position bei.</p>' +
      '<div class="page-move"><div id="move-source"><strong>Auswahl</strong></div><div id="move-targets"></div></div>' +
      '<div id="move-status" role="status"></div>' +
      submitRow('Verschieben'),
    () => {
      if (
        !pending ||
        history.doc !== doc ||
        history.page !== page ||
        !doc.pages.includes(pending.target) ||
        pending.target === page ||
        items.some((e) => !page.elements.includes(e) || e.locked)
      )
        throw Error('Die Auswahl hat sich geändert. Öffne das Werkzeug erneut.')
      const { target, copies } = pending
      const pages = doc.pages.map((p) =>
        p === page
          ? { ...p, elements: p.elements.filter((t) => !ids.has(t.id)) }
          : p === target
            ? { ...p, elements: [...p.elements, ...copies] }
            : p,
      )
      const next = { ...doc, pages }
      const threads = new Set(
        doc.comments?.filter((c) => c.page === page.id && ids.has(c.anchor?.element)).map((c) => c.id),
      )
      if (doc.comments)
        next.comments = doc.comments.map((c) =>
          c.page === page.id && (threads.has(c.id) || threads.has(c.reply)) ? { ...c, page: target.id } : c,
        )
      validate(next)
      change(() => {
        history.index = doc.pages.indexOf(target)
        doc.pages = pages
        if (next.comments) doc.comments = next.comments
      })
      toast('Auswahl verschoben.')
    },
    'wide',
  )
  const submit = $('#modal [type=submit]'),
    holder = $('#move-targets'),
    source = $('#move-source')
  submit.disabled = true
  const pic = raster(doc, { ...page, elements: items }, scale)
  source.append(pic)
  const thumbs = new Map()
  const highlight = (btn) => {
    for (const b of holder.children) b.classList.toggle('over', b === btn)
  }
  function choose(btn, event) {
    if (!btn || btn.disabled) return
    const index = Number(btn.dataset.destination),
      target = doc.pages[index]
    const rect = btn.querySelector('canvas').getBoundingClientRect()
    const delta = (key, size, n, fraction) => {
      if (!event) return 0
      const lo = Math.min(...items.map((e) => e[key])),
        hi = Math.max(...items.map((e) => e[key] + e[size]))
      const raw = n * fraction - center(key, size)
      return hi - lo <= n ? Math.min(n - hi, Math.max(-lo, raw)) : 0
    }
    const dx = delta('x', 'width', w, event ? (event.clientX - rect.x) / rect.width : 0)
    const dy = delta('y', 'height', h, event ? (event.clientY - rect.y) / rect.height : 0)
    // Duplicated pages can still refer to the same group IDs. Preserve the
    // element IDs for comments, but keep the incoming groups independent.
    const occupied = new Set(target.elements.map((e) => e.groupId).filter(Boolean))
    const groups = new Map()
    const copies = items.map((e) => {
      const copy = { ...e, x: round(e.x + dx), y: round(e.y + dy) }
      if (occupied.has(e.groupId)) {
        if (!groups.has(e.groupId)) groups.set(e.groupId, uid('group'))
        copy.groupId = groups.get(e.groupId)
      }
      return copy
    })
    pending = { target, copies }
    for (const [b, canvas] of thumbs) {
      b.setAttribute('aria-pressed', String(b === btn))
      if (b !== btn && b.firstChild !== canvas) b.firstChild.replaceWith(canvas)
    }
    btn.firstChild.replaceWith(raster(doc, { ...target, elements: [...target.elements, ...copies] }, scale))
    $('#move-status').textContent = 'Zielseite ' + (index + 1)
    submit.disabled = false
  }
  for (const { p, i } of targets) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'outline'
    b.dataset.destination = i
    const canvas = raster(doc, p, scale)
    thumbs.set(b, canvas)
    b.append(canvas, document.createTextNode('Seite ' + (i + 1) + (p.hidden ? ' (ausgeblendet)' : '')))
    b.disabled = p.elements.length + items.length > 1000
    if (b.disabled) b.title = 'Maximal 1.000 Ebenen pro Seite.'
    b.onclick = () => choose(b)
    holder.append(b)
  }
  if (Array.from(thumbs.keys()).every((b) => b.disabled))
    $('#move-status').textContent = 'Maximal 1.000 Ebenen pro Seite.'
  const hit = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-destination]')
  pic.onpointerdown = (e) => {
    if (e.button !== 0) return
    pic.setPointerCapture(e.pointerId)
    pic.classList.add('dragging')
  }
  pic.onpointermove = (e) => {
    if (pic.hasPointerCapture(e.pointerId)) highlight(hit(e))
  }
  pic.onpointerup = (e) => {
    if (pic.hasPointerCapture(e.pointerId)) choose(hit(e), e)
  }
  pic.onlostpointercapture = () => {
    highlight(null)
    pic.classList.remove('dragging')
  }
}
