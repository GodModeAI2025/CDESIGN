import { photo } from './graphics.js'
import { decode } from './render.js'
import { languageButtons } from './i18n.js'
import { $, modal, submitRow, toast } from './ui.js'

const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const defaults = { cropZoom: 1, cropX: 50, cropY: 50 }
const instructions =
  'Ecken nach innen ziehen zum Vergrößern. Bild mit Maus, Finger oder Pfeiltasten verschieben.'

// The saved percentages describe the hidden part of each axis, not the whole source image.
function cropGeometry(e, source) {
  const scale = Math.max(e.width / source.width, e.height / source.height)
  const cover = e.frame || e.cutout || (e.mask && e.mask !== 'none')
  function overflow(axis, zoom) {
    if (!cover && zoom === 1) return 0
    const size = axis === 'X' ? 'width' : 'height'
    return Math.max(0, (source[size] * scale * zoom) / e[size] - 1)
  }
  function pan(base, dx, dy) {
    const next = { ...base }
    for (const axis of ['X', 'Y']) {
      const extra = overflow(axis, base.cropZoom)
      if (extra < 1e-6) continue
      const delta = axis === 'X' ? dx * (e.flipH ? -1 : 1) : dy * (e.flipV ? -1 : 1)
      next['crop' + axis] = clamp(base['crop' + axis] - (delta * 100) / extra, 0, 100)
    }
    return next
  }
  // Zoom around the opposite corner when dragging a grip, or the centre with the slider.
  function zoom(base, factor, ax = 0.5, ay = 0.5) {
    const cropZoom = clamp(Math.round(factor * 100) / 100, 1, 6)
    if (cropZoom === base.cropZoom) return base
    const next = { cropZoom }
    for (const axis of ['X', 'Y']) {
      const before = overflow(axis, base.cropZoom)
      const after = overflow(axis, cropZoom)
      const anchor = axis === 'X' ? (e.flipH ? 1 - ax : ax) : e.flipV ? 1 - ay : ay
      const point = (anchor + (before * base['crop' + axis]) / 100) / (before + 1)
      next['crop' + axis] = after < 1e-6 ? 50 : clamp(((point * (after + 1) - anchor) * 100) / after, 0, 100)
    }
    return next
  }
  return { pan, zoom }
}

export async function cropImage({ board, current, change }) {
  const e = current()
  if (e?.type !== 'image' || !e.visible || e.locked || e.qr || e.frame === 'empty')
    return toast('Wähle ein sichtbares, entsperrtes Bild oder einen gefüllten Rahmen.')
  const source = await decode(e.src)
  const node = board.nodes.get(e.id)
  const shape = node?.getChildren()[0]
  if (current() !== e || !shape?.image) return toast('Bitte wähle das Bild erneut aus.')
  const original = shape.image()
  const { pan, zoom } = cropGeometry(e, source)
  const initial = { cropZoom: e.cropZoom || 1, cropX: e.cropX ?? 50, cropY: e.cropY ?? 50 }
  let draft = initial
  const corners = ['nw', 'ne', 'se', 'sw'].map((key) => '<span data-corner="' + key + '"></span>').join('')
  modal(
    'Bild zuschneiden',
    '<div id="crop-box" role="group" aria-label="Bildausschnitt" aria-describedby="crop-help" tabindex="0" autofocus>' +
      corners +
      '</div>' +
      '<section class="crop-toolbar"><strong>Bild zuschneiden</strong>' + languageButtons() + '<small id="crop-help">' +
      instructions +
      '</small>' +
      '<label>Zoom <input id="crop-zoom" type="range" min="1" max="6" step=".01"><output for="crop-zoom"></output></label>' +
      '<button type="button" class="outline" id="crop-reset">Zurücksetzen</button>' +
      submitRow('Übernehmen') +
      '</section>',
    () => {
      if (current() !== e || board.nodes.get(e.id) !== node)
        throw Error('Das Bild hat sich geändert. Bitte öffne den Zuschnitt erneut.')
      if (!different(initial)) return false
      change(() => Object.assign(e, draft))
    },
    'crop-mode',
  )
  const dialog = $('#modal'),
    box = $('#crop-box'),
    slider = $('#crop-zoom'),
    reset = $('#crop-reset')
  const toolbar = $('.crop-toolbar')
  const save = toolbar.querySelector('[type=submit]')
  const view = $('#view')
  const { zoom: oldZoom } = board
  const { scrollLeft, scrollTop } = view
  const showHandles = board.handles.visible()
  board.handles.hide()
  if (oldZoom !== null) board.magnify(null)
  board.overlay.draw()
  function place() {
    const rect = $('#stage').getBoundingClientRect()
    const { x, y } = node.getAbsoluteTransform().point({ x: 0, y: 0 })
    Object.assign(box.style, {
      left: rect.left + x + 'px',
      top: rect.top + y + 'px',
      width: e.width * board.scale + 'px',
      height: e.height * board.scale + 'px',
      transform: 'rotate(' + e.rotation + 'deg)',
    })
    const bounds = box.getBoundingClientRect()
    toolbar.classList.toggle(
      'below',
      bounds.top < toolbar.offsetHeight + 24 && innerHeight - bounds.bottom > bounds.top,
    )
  }
  const observer = new ResizeObserver(place)
  observer.observe($('#sheet'))
  observer.observe(view)
  observer.observe(toolbar)
  view.addEventListener('scroll', place)
  place()
  let frame
  function different(other) {
    return Object.keys(defaults).some((key) => Math.abs(draft[key] - other[key]) > 1e-6)
  }
  function update(next) {
    draft = next
    slider.value = draft.cropZoom
    slider.nextElementSibling.textContent = draft.cropZoom.toFixed(2).replace('.', ',') + '×'
    reset.disabled = !different(defaults)
    save.disabled = !different(initial)
    $('#crop-help').textContent = instructions
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      if (board.nodes.get(e.id) !== node) return
      shape.image(
        different(initial)
          ? photo({ ...e, ...draft }, source, Math.min(1.5, Math.max(0.7, board.scale * devicePixelRatio)))
          : original,
      )
      board.design.draw()
    })
  }
  slider.oninput = () => update(zoom(draft, Number(slider.value)))
  reset.onclick = () => update(defaults)
  function move(base, dx, dy) {
    update(pan(base, dx, dy))
    if (!different(base) && draft.cropZoom === 1)
      $('#crop-help').textContent =
        'Ziehe eine Ecke nach innen oder erhöhe den Zoom, um mehr Platz zum Verschieben zu erhalten.'
  }
  let drag
  box.onpointerdown = (ev) => {
    if (ev.button !== 0 || drag) return
    drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, corner: ev.target.dataset.corner, base: draft }
    box.setPointerCapture(ev.pointerId)
    box.focus({ preventScroll: true })
  }
  box.onpointermove = (ev) => {
    if (drag?.id !== ev.pointerId) return
    const { corner, base } = drag
    const { x, y } = localOffset(ev)
    if (!corner) return move(base, x, y)
    const left = corner.endsWith('w'),
      top = corner.startsWith('n')
    const factor = 1 - ((left ? x : -x) + (top ? y : -y)) / 2
    update(zoom(base, base.cropZoom / Math.max(0.05, factor), Number(left), Number(top)))
  }
  function localOffset(ev) {
    const [a, b, c, d] = node.getAbsoluteTransform().copy().invert().getMatrix()
    const dx = ev.clientX - drag.x,
      dy = ev.clientY - drag.y
    return { x: (dx * a + dy * c) / e.width, y: (dx * b + dy * d) / e.height }
  }
  box.onlostpointercapture = () => {
    drag = null
  }
  box.onkeydown = (ev) => {
    const distance = ev.shiftKey ? 0.1 : 0.01
    const arrows = {
      ArrowLeft: [-distance, 0],
      ArrowRight: [distance, 0],
      ArrowUp: [0, -distance],
      ArrowDown: [0, distance],
    }
    if (!Object.hasOwn(arrows, ev.key)) return
    ev.preventDefault()
    move(draft, ...arrows[ev.key])
  }
  dialog.addEventListener('close', function cleanup() {
    if (dialog.open && box.isConnected) return
    dialog.removeEventListener('close', cleanup)
    observer.disconnect()
    view.removeEventListener('scroll', place)
    cancelAnimationFrame(frame)
    if (board.nodes.get(e.id) === node) shape.image(original)
    board.handles.visible(showHandles)
    if (oldZoom !== null) {
      board.magnify(oldZoom)
      view.scrollTo(scrollLeft, scrollTop)
    }
    board.stage.draw()
  })
  update(initial)
}
