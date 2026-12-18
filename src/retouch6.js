import { $, field, modal, submitRow, toast } from './ui.js'
import { decode } from './render.js'
import { canvasOf } from './imports.js'
import { clamp, serialize, projectLimit } from './model.js'
import { validRetouch, strokeLimit, pointLimit } from './retouch-data6.js'
import { applyStroke, patchBounds, colorize, sampleTones } from './retouch-pixels6.js'

const label = 'Retusche & Zweiton'
const hint = {
  pixel: 'Übermale die Stelle zum Verpixeln. Die Blockgröße bestimmt das Raster.',
  heal: 'Übermale das Objekt samt Rand. Die Umgebung füllt die Stelle beim Loslassen.',
  restore: 'Male über die Retusche, um die ursprünglichen Bildpunkte wiederherzustellen.',
}
const cap = 'Zu viele Striche. Nimm einen Strich zurück oder bearbeite kleinere Bereiche.'
const changed = 'Das Bild hat sich geändert. Öffne die Retusche erneut.'
const tools = ['pixel', 'heal', 'restore']
const range = (id, name, min, max, initial) =>
  '<label class="field"><span class="spread"><span>' +
  name +
  '</span><output for="' +
  id +
  '"></output></span>' +
  '<input type="range" id="' +
  id +
  '" min="' +
  min +
  '" max="' +
  max +
  '" value="' +
  initial +
  '"></label>'
const control = (key, text, extra = '') =>
  '<button type="button" class="outline" id="rt-' + key + '" ' + extra + '>' + text + '</button>'

// Bound replay, including imported paths. The working canvas never contains
// more than four million pixels. Reopening or changing colours always starts
// with the source, so no additional generation of resampling is introduced.
function checkCost(strokes, w, h) {
  let area = 0,
    points = 0
  for (const s of strokes) {
    const patch = patchBounds(s, w, h)
    area += patch.w * patch.h
    points += s.path.length / 2
    if (area > 32000000 || points > pointLimit || strokes.length > strokeLimit) throw Error(cap)
  }
}

export async function retouch({ current, change, history }) {
  const e = current()
  if (e?.type !== 'image' || e.locked || !e.visible || e.qr || e.svg || e.frame === 'empty')
    return toast('Wähle ein sichtbares, entsperrtes Foto oder einen gefüllten Fotorahmen.')
  const previous = e.src
  const source = e.retouch?.source || previous
  const photo = await decode(source)
  if (current() !== e || e.src !== previous) return toast(changed)
  const scale = Math.min(
    1,
    4096 / Math.max(photo.width, photo.height),
    Math.sqrt(4e6 / (photo.width * photo.height)),
  )
  const original = canvasOf(Math.floor(photo.width * scale), Math.floor(photo.height * scale))
  const w = original.width,
    h = original.height,
    longest = Math.max(w, h)
  const strokes = e.retouch?.strokes.slice() || []
  checkCost(strokes, w, h)
  const redo = []
  const raw = original.getContext('2d', { willReadFrequently: true })
  raw.imageSmoothingQuality = 'high'
  raw.drawImage(photo, 0, 0, w, h)
  const edited = canvasOf(w, h)
  const context = edited.getContext('2d', { willReadFrequently: true })
  function replay() {
    context.clearRect(0, 0, w, h)
    context.drawImage(original, 0, 0)
    for (const s of strokes) applyStroke(context, original, s)
  }
  replay()
  const sampled = sampleTones(original)
  const [shadows, lights] = e.retouch?.duo || sampled
  const maxBrush = Math.min(600, Math.max(12, Math.round(longest * 0.52)))
  const maxBlock = Math.min(180, Math.max(3, Math.round(longest * 0.22)))
  const title = 'Mit den Pfeiltasten bewegen und mit der Leertaste malen.'
  modal(
    label,
    '<div class="rt-layout"><div class="rt-image">' +
      '<div id="rt-view"><div id="rt-area"><canvas id="rt-photo" width="' +
      w +
      '" height="' +
      h +
      '"></canvas>' +
      '<canvas tabindex="0" aria-label="' +
      title +
      '" aria-describedby="rt-hint" id="rt-mask" width="' +
      w +
      '" height="' +
      h +
      '"></canvas>' +
      '<i id="rt-brush" hidden></i></div></div>' +
      '<div class="rt-bar">' +
      control('before', 'Original anzeigen') +
      '<span translate="no">' +
      w +
      ' × ' +
      h +
      ' px</span>' +
      '<div class="row">' +
      control('pan', 'Verschieben', 'hidden') +
      control('minus', '−', 'aria-label="Verkleinern"') +
      control('fit', 'Einpassen') +
      control('plus', '+', 'aria-label="Vergrößern"') +
      '</div></div></div>' +
      '<div class="rt-controls"><div class="rt-tools">' +
      control('pixel', 'Verpixeln') +
      control('heal', 'Entfernen') +
      control('restore', 'Wiederherstellen') +
      '</div>' +
      '<p id="rt-hint"></p><div class="rt-scales">' +
      range('rt-size', 'Pinselgröße', 1, maxBrush, clamp(Math.round(longest * 0.09), 4, maxBrush)) +
      range('rt-block', 'Blockgröße', 2, maxBlock, clamp(Math.round(longest * 0.025), 3, maxBlock)) +
      '</div><div class="rt-history">' +
      control('undo', 'Rückgängig') +
      control('redo', 'Wiederholen') +
      control('reset', 'Zurücksetzen') +
      '</div>' +
      '<label class="check"><input id="rt-duo" type="checkbox">Zweitonbild</label>' +
      '<div id="rt-tones">' +
      field('Tiefen', '<input type="color" name="shadows" id="rt-low" value="' + shadows + '">') +
      field('Lichter', '<input type="color" name="lights" id="rt-high" value="' + lights + '">') +
      '<div class="rt-history">' +
      control('swap', 'Farben tauschen') +
      control('sample', 'Aus Foto') +
      '</div></div>' +
      '<p id="rt-note" class="danger" role="status" hidden></p>' +
      '</div></div>' +
      '<small class="rt-privacy">Das Original bleibt in Projektdatei und Teamsitzung enthalten. Verpixeln schützt vertrauliche Inhalte nicht sicher.</small>' +
      (scale < 1
        ? '<small><span>Die Retusche verwendet eine kleinere Auflösung. Zurücksetzen stellt die Originalgröße wieder her.</span> <b translate="no">' +
          w +
          ' × ' +
          h +
          ' px</b></small>'
        : '') +
      submitRow('Übernehmen'),
    save,
    'retouch6',
  )
  const dialog = $('#modal'),
    form = dialog.querySelector('form')
  const get = (id) => form.querySelector('#rt-' + id)
  const view = get('view'),
    area = get('area'),
    canvas = get('photo'),
    brush = get('brush')
  const output = canvas.getContext('2d', { willReadFrequently: true })
  const mask = get('mask'),
    pen = mask.getContext('2d')
  const submit = form.querySelector('button[type=submit]')
  const duo = get('duo'),
    low = get('low'),
    high = get('high')
  const size = get('size'),
    block = get('block')
  duo.checked = !!e.retouch?.duo
  let zoom = 1,
    mode = 'pixel',
    panning = false,
    panStart = null,
    before = false,
    drawing = null,
    pointer = null,
    frame
  let coords = [Math.floor(w / 2), Math.floor(h / 2)]
  const tones = () => (duo.checked ? [low.value, high.value] : undefined)
  const initial = JSON.stringify([strokes, tones()])
  function report(message) {
    get('note').textContent = message || ''
    get('note').hidden = !message
  }
  function cursor() {
    brush.style.left = ((coords[0] + 0.5) * 100) / w + '%'
    brush.style.top = ((coords[1] + 0.5) * 100) / h + '%'
    brush.style.width = (+size.value * 100) / w + '%'
    brush.style.height = (+size.value * 100) / h + '%'
  }
  function layout() {
    const fit = Math.min(view.clientWidth / w, view.clientHeight / h)
    area.style.width = w * fit * zoom + 'px'
    area.style.height = h * fit * zoom + 'px'
    get('fit').disabled = get('minus').disabled = zoom === 1
    get('plus').disabled = zoom === 4
    cursor()
  }
  const observer = new ResizeObserver(layout)
  observer.observe(view)
  function magnify(step) {
    const px = (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth
    const py = (view.scrollTop + view.clientHeight / 2) / view.scrollHeight
    zoom = clamp(step, 1, 4)
    if (zoom === 1) panning = false
    update()
    layout()
    view.scrollTo(
      view.scrollWidth * px - view.clientWidth / 2,
      view.scrollHeight * py - view.clientHeight / 2,
    )
  }
  get('minus').onclick = () => magnify(zoom / 2)
  get('fit').onclick = () => magnify(1)
  get('plus').onclick = () => magnify(zoom * 2)
  get('pan').onclick = () => {
    panning = !panning
    update()
  }
  function display() {
    output.clearRect(0, 0, w, h)
    output.drawImage(before ? original : edited, 0, 0)
    if (!before && duo.checked) colorize(output, w, h, tones())
  }
  function pressed(button, active) {
    button.setAttribute('aria-pressed', String(active))
    button.classList.toggle('on', active)
  }
  function scales() {
    for (const input of [size, block])
      form.querySelector('output[for="' + input.id + '"]').value = input.value + ' px'
    cursor()
  }
  function update() {
    const active = !!strokes.length || duo.checked
    if (!active) before = false
    if (!strokes.length && mode === 'restore') mode = 'pixel'
    pressed(get('before'), before)
    get('before').textContent = before ? 'Retusche anzeigen' : 'Original anzeigen'
    get('before').disabled = !active
    get('restore').disabled = !strokes.length
    get('undo').disabled = !strokes.length
    get('redo').disabled = !redo.length
    get('reset').disabled = !active
    get('pan').hidden = zoom === 1
    pressed(get('pan'), panning)
    get('hint').textContent = panning
      ? 'Verschiebe die Ansicht. Zum Malen einen Pinsel wählen.'
      : before
        ? 'Du siehst das Original. Wechsle zur Retusche, um weiterzumalen.'
        : hint[mode]
    mask.style.cursor = panning ? 'grab' : before ? 'default' : 'crosshair'
    if (before || panning) brush.hidden = true
    for (const key of tools) pressed(get(key), !panning && mode === key)
    block.disabled = mode !== 'pixel'
    get('tones').hidden = !duo.checked
    low.disabled = high.disabled = !duo.checked
    get('sample').disabled = sampled[0] === low.value && sampled[1] === high.value
    get('swap').disabled = low.value === high.value
    submit.disabled = before || !!drawing || JSON.stringify([strokes, tones()]) === initial
    scales()
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(display)
  }
  for (const key of tools)
    get(key).onclick = () => {
      mode = key
      panning = false
      before = false
      update()
    }
  get('before').onclick = () => {
    before = !before
    update()
  }
  size.oninput = block.oninput = scales
  function setColors(a, b) {
    low.value = a
    high.value = b
    for (const input of [low, high]) input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  get('swap').onclick = () => setColors(high.value, low.value)
  get('sample').onclick = () => setColors(...sampled)
  low.oninput =
    high.oninput =
    duo.onchange =
      () => {
        before = false
        update()
      }
  get('undo').onclick = () => {
    if (!strokes.length || drawing) return
    redo.push(strokes.pop())
    before = false
    replay()
    report()
    update()
  }
  get('redo').onclick = () => {
    if (!redo.length || drawing) return
    const stroke = redo.pop()
    applyStroke(context, original, stroke)
    strokes.push(stroke)
    before = false
    report()
    update()
  }
  get('reset').onclick = () => {
    if (drawing) return
    redo.length = strokes.length = 0
    duo.checked = false
    before = false
    replay()
    report()
    setColors(...sampled)
    update()
  }
  function shortcuts(ev) {
    if (form.isConnected && dialog.open && (ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
      ev.preventDefault()
      get(ev.shiftKey ? 'redo' : 'undo').click()
    }
  }
  document.addEventListener('keydown', shortcuts)
  function position(ev) {
    const rect = mask.getBoundingClientRect()
    coords = [
      clamp(Math.floor(((ev.clientX - rect.left) * w) / rect.width), 0, w - 1),
      clamp(Math.floor(((ev.clientY - rect.top) * h) / rect.height), 0, h - 1),
    ]
    brush.hidden = before
    cursor()
  }
  function begin() {
    report()
    drawing = { tool: mode, size: +size.value, pixel: +block.value, path: [...coords] }
    pen.fillStyle = pen.strokeStyle = mode === 'heal' ? '#ff3e72' : mode === 'restore' ? '#54ffc7' : '#6d43fd'
    pen.lineWidth = drawing.size
    pen.lineCap = 'round'
    pen.beginPath()
    pen.arc(coords[0] + 0.5, coords[1] + 0.5, drawing.size / 2, 0, 2 * Math.PI)
    pen.fill()
    submit.disabled = true
  }
  function extend() {
    const path = drawing.path,
      x = path.at(-2),
      y = path.at(-1)
    if (coords[0] === x && coords[1] === y) return
    if (path.length >= 2 * pointLimit) {
      finish(false)
      report(cap)
      return
    }
    pen.beginPath()
    pen.moveTo(x + 0.5, y + 0.5)
    pen.lineTo(coords[0] + 0.5, coords[1] + 0.5)
    pen.stroke()
    path.push(...coords)
  }
  function finish(commit) {
    const stroke = drawing
    drawing = pointer = null
    pen.clearRect(0, 0, w, h)
    if (commit && stroke) {
      try {
        checkCost([...strokes, stroke], w, h)
        applyStroke(context, original, stroke)
        strokes.push(stroke)
        redo.length = 0
      } catch (err) {
        report(err.message)
      }
    }
    update()
  }
  mask.onpointerdown = (ev) => {
    if (pointer !== null || ev.button !== 0 || (before && !panning)) return
    pointer = ev.pointerId
    mask.setPointerCapture(pointer)
    if (panning) {
      panStart = [ev.clientX + view.scrollLeft, ev.clientY + view.scrollTop]
      mask.style.cursor = 'grabbing'
      return
    }
    position(ev)
    begin()
  }
  mask.onpointermove = (ev) => {
    if (pointer !== null && ev.pointerId !== pointer) return
    if (panStart) return view.scrollTo(panStart[0] - ev.clientX, panStart[1] - ev.clientY)
    if (panning && !drawing) return
    position(ev)
    if (drawing) extend()
  }
  mask.onpointerup = (ev) => {
    if (ev.pointerId !== pointer) return
    if (panStart) return
    position(ev)
    extend()
    finish(true)
    if (ev.pointerType === 'touch') brush.hidden = true
  }
  mask.onpointercancel = mask.onlostpointercapture = (ev) => {
    if (ev.pointerId !== pointer) return
    panStart = null
    finish(false)
  }
  mask.onpointerleave = mask.onblur = () => {
    brush.hidden = true
  }
  mask.onkeydown = (ev) => {
    if (before || drawing || panning) return
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    if (Object.hasOwn(directions, ev.key)) {
      ev.preventDefault()
      const delta = directions[ev.key]
      coords = coords.map((v, i) => clamp(v + delta[i] * (ev.shiftKey ? 10 : 1), 0, (i ? h : w) - 1))
      brush.hidden = false
      cursor()
    } else if (ev.key === ' ') {
      ev.preventDefault()
      if (!ev.repeat) {
        begin()
        finish(true)
      }
    }
  }
  dialog.addEventListener('close', function cleanup() {
    if (dialog.open && form.isConnected) return
    dialog.removeEventListener('close', cleanup)
    document.removeEventListener('keydown', shortcuts)
    observer.disconnect()
    cancelAnimationFrame(frame)
    for (const c of [edited, original, canvas, mask]) c.width = c.height = 0
  })
  layout()
  update()

  async function save() {
    if (before || drawing || JSON.stringify([strokes, tones()]) === initial) return false
    const active = strokes.length || duo.checked
    const data = { source, strokes: strokes.slice(), ...(duo.checked ? { duo: tones() } : {}) }
    if (active && !validRetouch(data)) throw Error(cap)
    display()
    const src = active ? canvas.toDataURL() : source
    if (src.length > 30000000 || src === 'data:,')
      throw Error('Ausgabe zu groß. Bitte ein kleineres Bild verwenden.')
    const result = await decode(src)
    if (!form.isConnected || !dialog.open) return false
    if (current() !== e || e.src !== previous || e.locked) throw Error(changed)
    const next = { ...e, src, naturalWidth: result.width, naturalHeight: result.height }
    if (active) next.retouch = data
    else delete next.retouch
    const doc = history.doc
    const candidate = {
      ...doc,
      pages: doc.pages.map((page) => ({ ...page, elements: page.elements.map((t) => (t === e ? next : t)) })),
    }
    if (new Blob([serialize(candidate)]).size > projectLimit) throw Error('Projekt zu groß.')
    change(() => {
      Object.assign(e, next)
      if (!active) delete e.retouch
    })
  }
}
