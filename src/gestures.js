import Konva from 'konva'

export function beginSelection(board, event) {
  const { events, overlay } = board
  const origin = board.stage.getPointerPosition()
  const startX = event.clientX,
    startY = event.clientY
  const keep = event.shiftKey || event.metaKey || event.ctrlKey
  const prior = keep ? events.ids() : []
  let box
  const listeners = new AbortController()
  function move(ev) {
    const dx = ev.clientX - startX,
      dy = ev.clientY - startY
    if (!box && Math.hypot(dx, dy) < 4) return
    if (!box) {
      box = new Konva.Rect({
        listening: false,
        stroke: '#623bea',
        strokeWidth: 1.5,
        fill: '#7945ed24',
        dash: [5, 3],
      })
      overlay.add(box)
    }
    box.setAttrs({
      x: origin.x + Math.min(0, dx),
      y: origin.y + Math.min(0, dy),
      width: Math.abs(dx),
      height: Math.abs(dy),
    })
  }
  function finish(ev) {
    listeners.abort()
    const area = box?.getClientRect()
    box?.destroy()
    if (ev.type !== 'mouseup') return
    if (!area) {
      if (!keep) events.select(null)
      return
    }
    const picks = new Set(prior),
      groups = new Set()
    const list = board.history.page.elements
    for (const e of list) {
      const node = board.nodes.get(e.id)
      if (!node?.draggable()) continue
      if (Konva.Util.haveIntersection(area, node.getClientRect({ skipShadow: true }))) {
        picks.add(e.id)
        if (e.groupId) groups.add(e.groupId)
      }
    }
    for (const e of list) if (groups.has(e.groupId)) picks.add(e.id)
    events.range([...picks])
  }
  const opts = { signal: listeners.signal }
  window.addEventListener('mousemove', move, opts)
  window.addEventListener('mouseup', finish, opts)
  window.addEventListener('blur', finish, opts)
  window.addEventListener(
    'keydown',
    (ev) => {
      if (ev.key === 'Escape') finish(ev)
    },
    opts,
  )
}

export function enableGestures(board) {
  const stage = document.querySelector('#stage'),
    sheet = document.querySelector('#sheet'),
    view = document.querySelector('#view')
  const capture = { capture: true, passive: false }
  let pinch,
    hold,
    start,
    handled = false
  const clear = () => {
    clearTimeout(hold)
    hold = null
  }
  function context() {
    if (board.brush || document.querySelector('dialog[open]')) return
    handled = true
    board.events.context()
  }
  stage.addEventListener('contextmenu', (ev) => {
    ev.preventDefault()
    if (!handled && !pinch) context()
    clear()
  })
  stage.addEventListener('mousedown', () => {
    handled = false
  })
  const pair = ([a, b]) => ({
    x: (a.clientX + b.clientX) / 2,
    y: (a.clientY + b.clientY) / 2,
    d: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
  })
  function consume(ev) {
    if (ev.cancelable) ev.preventDefault()
    ev.stopImmediatePropagation()
  }
  window.addEventListener(
    'touchstart',
    (ev) => {
      if (!stage.contains(ev.target) || document.querySelector('dialog[open]')) return
      clear()
      if (ev.touches.length === 1) {
        handled = false
        start = ev.touches[0]
        if (!board.brush) hold = setTimeout(context, 550)
        return
      }
      consume(ev)
      if (pinch) return
      const { x, y, d } = pair(ev.touches),
        rect = sheet.getBoundingClientRect()
      pinch = { scale: board.scale, d, x: (x - rect.left) / board.scale, y: (y - rect.top) / board.scale }
      board.stroke?.destroy()
      board.stroke = null
      if (board.handles.isTransforming()) board.handles.stopTransform()
      for (const node of board.nodes.values()) if (node.isDragging()) node.stopDrag()
      board.draw(board.events.ids().at(-1))
    },
    capture,
  )
  window.addEventListener(
    'touchmove',
    (ev) => {
      if (!pinch) {
        if (
          hold &&
          Math.hypot(ev.touches[0].clientX - start.clientX, ev.touches[0].clientY - start.clientY) > 7
        )
          clear()
        return
      }
      consume(ev)
      if (ev.touches.length < 2) return
      const { x, y, d } = pair(ev.touches)
      board.magnify((pinch.scale * d) / pinch.d)
      const rect = sheet.getBoundingClientRect()
      view.scrollLeft += rect.left + pinch.x * board.scale - x
      view.scrollTop += rect.top + pinch.y * board.scale - y
    },
    capture,
  )
  function end(ev) {
    clear()
    // Let Konva clear its internal drag state on the final touchend.
    if (!pinch) return
    if (ev.touches.length) consume(ev)
    else pinch = null
  }
  window.addEventListener('touchend', end, capture)
  window.addEventListener('touchcancel', end, capture)
  window.addEventListener('blur', () => {
    clear()
    pinch = null
  })
}
