import { editText } from './text-edit.js'
import paper from 'paper/dist/paper-core.js'
import qrCode from 'qrcode-generator'
import { $, $$, field, modal, submitRow, esc, button, options } from './ui.js'
import { createShapeElement, createImageElement } from './canvix/types.ts'
import { polygonPoints, starPointsEx, stretchPts } from './canvix/shapes.ts'
import { webLink } from './model.js'
import { svgDialog, canvasOf } from './imports.js'
import { decode } from './render.js'

const checkPath = (s) => {
  if (!s || s.length > 100000 || !/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$/.test(s))
    throw Error('Pfad ist zu komplex oder leer.')
}
function setup() {
  if (!paper.project) paper.setup(new paper.Size(512, 512))
  paper.project.clear()
  paper.settings.insertItems = false
}
function asPath(e) {
  const { width: w, height: h, x, y } = e,
    box = new paper.Rectangle(0, 0, w, h)
  let p
  if (e.type === 'rect') p = new paper.Path.Rectangle(box, Math.min(w / 2, h / 2, e.cornerRadius || 0))
  else if (e.type === 'ellipse') p = new paper.Path.Ellipse(box)
  else if (e.type === 'path') {
    p = new paper.CompoundPath(e.pathData)
    p.scale(w / 100, h / 100, new paper.Point(0, 0))
  } else {
    const points =
      e.type === 'star'
        ? starPointsEx(e.numPoints || 5, e.innerRatio)
        : polygonPoints(e.type === 'triangle' ? 3 : e.sides)
    p = new paper.Path({ segments: stretchPts(points, 0, 0, w, h), closed: true })
  }
  p.rotate(
    e.rotation,
    new paper.Point(...(['ellipse', 'star', 'polygon'].includes(e.type) ? [w / 2, h / 2] : [0, 0])),
  )
  p.translate([x, y])
  return p
}
export function combine(ctx) {
  const items = ctx.chosen()
  modal(
    'Formen kombinieren',
    field(
      'Operation',
      '<select name="op">' +
        options({
          unite: 'Vereinigen',
          subtract: 'Obere von unterer Form abziehen',
          intersect: 'Schnittmenge',
          exclude: 'Überschneidung ausschließen',
        }) +
        '</select>',
    ) +
      '<p>Die unterste Ebene gibt die Farbe vor. Das Ergebnis lässt sich als Pfad bearbeiten.</p>' +
      submitRow('Kombinieren'),
    ({ op }) => {
      setup()
      const paths = items.map(asPath)
      const p = paths.reduce((a, b) => a[op](b))
      const { x, y, width, height } = p.bounds
      if (width < 0.1 || height < 0.1 || !p.pathData) throw Error('Die Operation ergibt keine Fläche.')
      p.translate([-x, -y])
      p.scale(100 / width, 100 / height, new paper.Point(0, 0))
      const pathData = p.getPathData(null, 4)
      checkPath(pathData)
      const e = createShapeElement('path', {
        x,
        y,
        width,
        height,
        pathData,
        fill: items[0].fill,
        name: 'Kombinierter Pfad',
      })
      const page = ctx.history.page
      ctx.change(() => {
        page.elements = page.elements.filter((t) => !items.includes(t))
        page.elements.push(e)
        ctx.select(e.id)
      })
    },
  )
}
export function paths(ctx) {
  setup()
  const old = ctx.current(),
    e = old?.type === 'path' && !old.locked ? old : null
  const path = new paper.CompoundPath(e?.pathData || 'M12 80 C24 12 70 8 88 60 L76 86 Z')
  const all = path.children
  let selected = all[0]?.firstSegment
  modal(
    'Bézierpfad',
    '<p>Ziehe Ankerpunkte und Griffe. Ein Klick in die freie Fläche fügt nach dem gewählten Punkt einen Anker ein.</p><canvas id="curves" width="600" height="600" class="pro-canvas"></canvas><div class="row wrap">' +
      button('smooth', null, 'Glätten', 'soft') +
      button('edge', null, 'Ecke', 'outline') +
      button('deletePoint', null, 'Anker entfernen', 'outline') +
      button('seal', null, 'Öffnen / schließen', 'outline') +
      '</div>' +
      submitRow(e ? 'Pfad aktualisieren' : 'Als Form einfügen'),
    () => {
      const pathData = path.getPathData(null, 4)
      checkPath(pathData)
      if (e) ctx.change(() => (e.pathData = pathData))
      else {
        const { width: w, height: h } = ctx.history.doc,
          size = Math.min(w, h) * 0.6
        ctx.insert(
          createShapeElement('path', {
            pathData,
            width: size,
            height: size,
            x: (w - size) / 2,
            y: (h - size) / 2,
            fill: '#6744ee',
          }),
        )
      }
    },
  )
  const c = $('#curves'),
    g = c.getContext('2d')
  c.style.aspectRatio = '1'
  let handles = [],
    drag
  function draw() {
    $('[data-act=deletePoint]').disabled = selected.path.segments.length <= 2
    $('[data-act=edge]').disabled = !selected.handleIn.length && !selected.handleOut.length
    $('[data-act=seal]').textContent = selected.path.closed ? 'Pfad öffnen' : 'Pfad schließen'
    g.setTransform(5, 0, 0, 5, 50, 50)
    g.clearRect(-10, -10, 120, 120)
    g.strokeStyle = '#c9c1ef'
    g.lineWidth = 0.25
    g.strokeRect(0, 0, 100, 100)
    const shape = new Path2D(path.pathData)
    g.fillStyle = '#cec3ff'
    g.fill(shape)
    g.strokeStyle = '#5e34ed'
    g.lineWidth = 0.6
    g.stroke(shape)
    handles = []
    function handle(s, key, pt) {
      handles.push({ s, key, pt })
      g.beginPath()
      g.arc(pt.x, pt.y, key ? 1.35 : 1.75, 0, 2 * Math.PI)
      g.fillStyle = key ? '#ff8b47' : selected === s ? '#5e34ed' : 'white'
      g.fill()
      g.stroke()
    }
    for (const p of all)
      for (const s of p.segments) {
        if (s === selected)
          for (const key of ['handleIn', 'handleOut']) {
            if (s[key].length < 0.1) continue
            const pt = s.point.add(s[key])
            g.beginPath()
            g.moveTo(s.point.x, s.point.y)
            g.lineTo(pt.x, pt.y)
            g.stroke()
            handle(s, key, pt)
          }
        handle(s, null, s.point)
      }
  }
  function at(ev) {
    const b = c.getBoundingClientRect(),
      size = Math.min(b.width, b.height)
    return new paper.Point(
      ((ev.clientX - b.left - (b.width - size) / 2) * 120) / size - 10,
      ((ev.clientY - b.top - (b.height - size) / 2) * 120) / size - 10,
    )
  }
  c.onpointerdown = (ev) => {
    const pt = at(ev)
    drag = handles
      .sort((a, b) => a.pt.getDistance(pt) - b.pt.getDistance(pt))
      .find((h) => h.pt.getDistance(pt) < 4)
    if (!drag) {
      const p = selected.path
      selected = p.insert(selected.index + 1, pt)
      drag = { s: selected }
    }
    selected = drag.s
    c.setPointerCapture(ev.pointerId)
    draw()
  }
  c.onpointermove = (ev) => {
    if (!drag) return
    const pt = at(ev)
    if (drag.key) selected[drag.key] = pt.subtract(selected.point)
    else selected.point = pt
    draw()
  }
  c.onpointerup = c.onpointercancel = () => (drag = null)
  $('[data-act=smooth]').onclick = () => {
    selected.smooth()
    draw()
  }
  $('[data-act=edge]').onclick = () => {
    selected.handleIn = selected.handleOut = [0, 0]
    draw()
  }
  $('[data-act=deletePoint]').onclick = () => {
    const p = selected.path
    if (p.segments.length > 2) {
      selected.remove()
      selected = p.firstSegment
      draw()
    }
  }
  $('[data-act=seal]').onclick = () => {
    selected.path.closed = !selected.path.closed
    draw()
  }
  draw()
}
export function editSvg(ctx) {
  const e = ctx.current()
  if (!e?.svg || e.locked) return
  return svgDialog(
    new Blob([e.svg], { type: 'image/svg+xml' }),
    (img, source) => {
      ctx.change(() =>
        Object.assign(e, { src: img.src, naturalWidth: img.width, naturalHeight: img.height, svg: source }),
      )
    },
    true,
  )
}
export function link(ctx) {
  const e = ctx.current()
  if (!e || e.locked || e.type === 'audio') return
  modal(
    'PDF-Link',
    field(
      'Webadresse',
      '<input type="url" name="url" maxlength="2048" placeholder="https://…" value="' +
        esc(e.link || '') +
        '">',
    ) +
      '<p>Im exportierten PDF führt ein Klick auf diese Ebene zur Webseite. Zum Entfernen das Feld leeren.</p>' +
      submitRow('Übernehmen'),
    ({ url }) => {
      const value = webLink(url.trim())
      if (url.trim() && !value)
        throw Error('Bitte eine gültige Adresse mit https:// oder http:// ohne Zugangsdaten eingeben.')
      ctx.change(() => {
        if (value) e.link = value
        else delete e.link
      })
    },
  )
}
export function editQr(ctx) {
  return qr(ctx, ctx.current())
}
export function qr(ctx, original) {
  if (original && (!original.qr || original.locked)) return
  const old = original?.qr
  modal(
    old ? 'QR-Code bearbeiten' : 'QR-Code erstellen',
    field(
      'Link oder Text',
      '<textarea name="value" maxlength="1200" required placeholder="https://">' +
        esc(old?.value || '') +
        '</textarea>',
    ) +
      '<div class="row">' +
      field('Farbe', '<input name="ink" type="color" value="' + (old?.ink || '#181727') + '">') +
      field('Hintergrund', '<input name="paper" type="color" value="' + (old?.paper || '#ffffff') + '">') +
      '</div>' +
      submitRow(old ? 'Änderungen übernehmen' : 'QR-Code einfügen'),
    async ({ value, ink, paper }) => {
      if (!value.trim()) throw Error('Bitte Text eintragen.')
      if (
        parseInt(ink.slice(1, 3), 16) * 0.3 +
          parseInt(ink.slice(3, 5), 16) * 0.59 +
          parseInt(ink.slice(5), 16) * 0.11 >
        150
      )
        throw Error('Bitte für gute Lesbarkeit eine dunklere Farbe wählen.')
      const q = qrCode(0, 'M')
      qrCode.stringToBytes = (s) => Array.from(new TextEncoder().encode(s))
      q.addData(value)
      q.make()
      const n = q.getModuleCount(),
        side = (n + 8) * 10,
        c = canvasOf(side, side),
        g = c.getContext('2d')
      if (
        [1, 3, 5].reduce(
          (sum, i) =>
            sum +
            (parseInt(paper.slice(i, i + 2), 16) - parseInt(ink.slice(i, i + 2), 16)) *
              { 1: 0.3, 3: 0.59, 5: 0.11 }[i],
          0,
        ) < 100
      )
        throw Error('Wähle einen helleren Hintergrund oder eine dunklere Codefarbe.')
      g.fillStyle = paper
      g.fillRect(0, 0, side, side)
      g.fillStyle = ink
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect(40 + x * 10, 40 + y * 10, 10, 10)
      const img = await decode(c.toDataURL()),
        { width: w, height: h } = ctx.history.doc,
        s = Math.min(w, h) * 0.32
      const qr = { value, ink, paper }
      if (original) {
        ctx.change(() =>
          Object.assign(original, { qr, src: img.src, naturalWidth: side, naturalHeight: side }),
        )
        return
      }
      ctx.insert({
        ...createImageElement(img.src, side, side, {
          name: 'QR-Code',
          x: (w - s) / 2,
          y: (h - s) / 2,
          width: s,
          height: s,
          radius: 0,
        }),
        qr,
      })
    },
  )
}
export function rich(ctx) {
  const e = ctx.current()
  if (e.curve) throw Error('Bitte die Biegung auf 0 stellen.')
  modal(
    'Textstellen formatieren',
    '<p>Markiere Wörter, bevor du den Stil anwendest. Bei Serien übernimmt der eingesetzte Wert den Stil des Platzhalters.</p><textarea id="words" readonly>' +
      esc(e.text) +
      '</textarea>' +
      field('Textfarbe', '<input type="color" name="color" value="#6841e8">') +
      '<div class="row"><label><input type="checkbox" name="bold" checked> Fett</label><label><input type="checkbox" name="italic"> Kursiv</label></div>' +
      button('plain', null, 'Einzelformate entfernen', 'outline', false, !e.runs?.length) +
      submitRow('Auswahl formatieren'),
    (data) => {
      const el = $('#words'),
        start = el.selectionStart,
        end = el.selectionEnd
      if (start === end) throw Error('Bitte einen Textabschnitt markieren.')
      if (e.runs?.length >= 100) throw Error('Maximal 100 Stile.')
      ctx.change(
        () =>
          (e.runs = [
            ...(e.runs || []),
            { start, end, fill: data.color, bold: !!data.bold, italic: !!data.italic },
          ]),
      )
    },
  )
  $('#words').select()
  $('[data-act=plain]').onclick = () => {
    ctx.change(() => delete e.runs)
    $('#modal').close()
  }
}
export function find(ctx) {
  const entries = []
  for (const [i, p] of ctx.history.doc.pages.entries()) {
    const add = (e, key) => {
      if (e[key]) entries.push({ i, e, key })
    }
    add(p, 'notes')
    for (const e of p.elements)
      if (!e.locked) {
        add(e, 'text')
        e.cells?.forEach((c) => add(c, 'text'))
      }
  }
  modal(
    'Suchen und Ersetzen',
    field('Suchtext', '<input name="needle" maxlength="2000" required>') +
      field('Ersetzen durch', '<input name="replacement" maxlength="2000">') +
      '<p id="matches"></p>' +
      submitRow('Alle ersetzen'),
    ({ needle, replacement }) => {
      const results = matches(needle).map(({ e, key }) => {
        const parts = e[key].split(needle)
        if (
          e[key].length + (parts.length - 1) * (replacement.length - needle.length) >
          (key === 'notes' ? 10000 : e.type ? 50000 : 1000)
        )
          throw Error('Ein Text würde zu lang.')
        return [e, key, parts.join(replacement)]
      })
      if (!results.length) throw Error('Keine Treffer.')
      ctx.change(() => {
        for (const [e, key, v] of results) {
          if (e.runs && key === 'text') {
            const edits = []
            for (let i = e.text.indexOf(needle); i >= 0; i = e.text.indexOf(needle, i + needle.length))
              edits.push([i, i + needle.length, replacement])
            editText(e, edits)
          } else e[key] = v
        }
      })
    },
  )
  function matches(q) {
    return entries.filter(({ e, key }) => e[key].includes(q))
  }
  $('[name=needle]').oninput = (ev) => {
    const hits = ev.target.value ? matches(ev.target.value) : []
    $('#matches').textContent =
      hits.length +
      ' Textfelder, Zellen oder Notizen · Seiten ' +
      [...new Set(hits.map((m) => m.i + 1))].join(', ')
  }
}
export function cells(ctx) {
  const e = ctx.current()
  let rows = Array.from({ length: e.rows }, (_, i) =>
    e.cells.slice(i * e.cols, (i + 1) * e.cols).map((c) => ({ ...c })),
  )
  modal(
    'Zellen bearbeiten',
    '<div class="row wrap">' +
      button('rowAdd', null, '+ Zeile', 'soft') +
      button('colAdd', null, '+ Spalte', 'soft') +
      '</div><div class="pro-scroll"><table id="cells"></table></div><p>Mit × entfernst du eine Zeile oder Spalte. Möglich sind 1 bis 40 Zeilen und 1 bis 12 Spalten.</p>' +
      submitRow('Tabelle übernehmen'),
    () => {
      const n = rows[0].length
      ctx.change(() =>
        Object.assign(e, {
          rows: rows.length,
          cols: n,
          cells: rows.flat(),
          rowHeight: e.height / rows.length,
          colWidths: Array(n).fill(e.width / n),
        }),
      )
    },
    'wide',
  )
  function draw() {
    $('[data-act=rowAdd]').disabled = rows.length >= 40
    $('[data-act=colAdd]').disabled = rows[0].length >= 12
    $('#cells').innerHTML =
      '<tr><th></th>' +
      rows[0]
        .map((_, i) => '<th>' + button('dropCol:' + i, null, '×', '', false, rows[0].length <= 1) + '</th>')
        .join('') +
      '</tr>' +
      rows
        .map(
          (r, i) =>
            '<tr><td>' +
            button('dropRow:' + i, null, '×', '', false, rows.length <= 1) +
            '</td>' +
            r
              .map(
                (v, j) =>
                  '<td><input aria-label="Zelle ' +
                  (i + 1) +
                  ' / ' +
                  (j + 1) +
                  '" maxlength="1000" value="' +
                  esc(v.text) +
                  '" data-cell="' +
                  i +
                  ',' +
                  j +
                  '"></td>',
              )
              .join('') +
            '</tr>',
        )
        .join('')
    for (const el of $$('[data-cell]'))
      el.oninput = () => {
        const [i, j] = el.dataset.cell.split(',')
        rows[i][j].text = el.value
      }
    for (const btn of $$('#cells button')) {
      const [action, index] = btn.dataset.act.split(':')
      btn.title = (action === 'dropCol' ? 'Spalte ' : 'Zeile ') + (Number(index) + 1) + ' entfernen'
      btn.setAttribute('aria-label', btn.title)
      btn.onclick = () => {
        const [cmd, i] = btn.dataset.act.split(':')
        if (cmd === 'dropRow') {
          if (rows.length > 1) rows.splice(+i, 1)
        } else if (rows[0].length > 1) rows.forEach((r) => r.splice(+i, 1))
        draw()
      }
    }
  }
  $('[data-act=rowAdd]').onclick = () => {
    if (rows.length < 40) rows.push(rows[0].map(() => ({ text: '' })))
    draw()
  }
  $('[data-act=colAdd]').onclick = () => {
    if (rows[0].length < 12) rows.forEach((r) => r.push({ text: '' }))
    draw()
  }
  draw()
}
