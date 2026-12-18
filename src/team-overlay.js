import { languageButtons } from './i18n.js'
import { $ } from './ui.js'

const fraction = (n) => Number.isFinite(n) && n >= 0 && n <= 1
const within = (p) => p && fraction(p.x) && fraction(p.y)
const clamp = (n) => Math.min(1, Math.max(0, n))
const pct = (n) => n * 100 + '%'
function place(el, p) {
  el.style.left = pct(p.x)
  el.style.top = pct(p.y)
}
function pointer(event) {
  const box = $('#sheet').getBoundingClientRect()
  const p = { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height }
  return within(p) ? p : null
}

// Keep the comment form mounted while picking. The transparent modal also blocks
// accidental edits, keyboard shortcuts and drags on the underlying canvas.
function pickPoint(done) {
  const modal = $('#modal')
  const prompt = document.createElement('div')
  prompt.className = 'pick-prompt'
  prompt.innerHTML = 'Auf das Design tippen <button type="button" class="outline">Abbrechen</button>' + languageButtons()
  const listeners = new AbortController()
  const opts = { signal: listeners.signal }
  function finish(p) {
    listeners.abort()
    modal.classList.remove('pick-point')
    prompt.remove()
    if ($('#comment') && modal.open) {
      if (p) done(p)
      $('#comment').focus()
    }
  }
  modal.classList.add('pick-point')
  modal.append(prompt)
  prompt.querySelector('button').focus()
  prompt.querySelector('button').onclick = () => finish()
  modal.addEventListener(
    'cancel',
    (ev) => {
      ev.preventDefault()
      finish()
    },
    opts,
  )
  modal.addEventListener('close', () => finish(), opts)
  modal.addEventListener(
    'click',
    (ev) => {
      if (ev.target !== modal) return
      const p = pointer(ev)
      if (p) finish(p)
      else prompt.firstChild.textContent = 'Bitte innerhalb der Seite tippen '
    },
    opts,
  )
}

export function teamOverlay(ctx, openThread, send) {
  const { board, history } = ctx
  const root = document.createElement('div')
  root.id = 'team-layer'
  const pins = document.createElement('div'),
    peers = document.createElement('div')
  peers.setAttribute('aria-hidden', 'true')
  root.append(peers, pins)
  $('#sheet').append(root)
  const people = new Map()
  let cursor, timer, heartbeat, page
  function bounds(id) {
    const node = board.nodes?.get(id)
    if (!node?.visible()) return
    const rect = node.getClientRect({ relativeTo: board.design, skipStroke: true })
    const { width, height } = history.doc
    return { x: rect.x / width, y: rect.y / height, w: rect.width / width, h: rect.height / height }
  }
  function position(element) {
    const r = bounds(element)
    if (r) return { element, x: clamp(r.x + r.w * 0.82), y: clamp(r.y + r.h * 0.18) }
  }
  function drawPins() {
    const fragment = document.createDocumentFragment()
    let index = 0
    const slots = new Map()
    for (const comment of history.doc.comments || []) {
      if (comment.page !== history.page.id || !comment.anchor || comment.reply) continue
      index++
      if (comment.resolved) continue
      const { anchor } = comment
      const p = (anchor.element && position(anchor.element)) || anchor
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'comment-pin'
      btn.textContent = String(index)
      btn.title = '#' + index + ' · ' + comment.author + ' · ' + comment.message.slice(0, 100)
      btn.setAttribute('aria-label', btn.title)
      btn.onclick = () => openThread(comment.id)
      place(btn, p)
      const key = p.x + ',' + p.y
      const n = slots.get(key) || 0
      slots.set(key, n + 1)
      if (n) {
        btn.style.marginLeft = (p.x > 0.5 ? -1 : 1) * (n % 4) * 26 + 'px'
        btn.style.marginTop = (p.y > 0.5 ? -1 : 1) * Math.floor(n / 4) * 26 + 'px'
      }
      fragment.append(btn)
    }
    pins.replaceChildren(fragment)
  }
  function drawPeers() {
    const fragment = document.createDocumentFragment()
    for (const [id, p] of people) {
      if (Date.now() - p.last > 13000) {
        people.delete(id)
        continue
      }
      if (p.page !== history.page.id) continue
      const group = document.createElement('div')
      group.style.setProperty('--peer', 'hsl(' + p.hue + ' 80% 34%)')
      for (const id of p.ids) {
        const r = bounds(id)
        if (!r) continue
        const rect = document.createElement('div')
        rect.className = 'peer-selection'
        if (!p.cursor && !group.childElementCount) rect.dataset.name = p.name
        place(rect, r)
        rect.style.width = pct(r.w)
        rect.style.height = pct(r.h)
        group.append(rect)
      }
      if (p.cursor) {
        const marker = document.createElement('div')
        marker.className = 'peer-cursor'
        if (p.cursor.x > 0.65) marker.classList.add('left')
        const name = document.createElement('span')
        name.textContent = p.name
        marker.append(name)
        place(marker, p.cursor)
        group.append(marker)
      }
      fragment.append(group)
    }
    peers.replaceChildren(fragment)
  }
  function receive(id, p) {
    if (
      !p ||
      typeof id !== 'string' ||
      id.length > 128 ||
      typeof p.name !== 'string' ||
      typeof p.page !== 'string' ||
      p.page.length > 128 ||
      !Array.isArray(p.ids) ||
      (!people.has(id) && people.size >= 8)
    )
      return
    const hue = 150 + ([...id].reduce((n, c) => n + c.charCodeAt(0), 0) % 65)
    people.set(id, {
      last: Date.now(),
      hue,
      page: p.page,
      name: p.name.slice(0, 64),
      ids: p.ids.slice(0, 1000).filter((k) => typeof k === 'string' && k.length <= 128),
      cursor: within(p.cursor) ? p.cursor : null,
    })
    drawPeers()
  }
  function flush() {
    timer = null
    send({ page: history.page.id, ids: board.events.ids(), cursor })
  }
  function schedule() {
    if (heartbeat && !timer) timer = setTimeout(flush, 45)
  }
  function connect() {
    if (!heartbeat)
      heartbeat = setInterval(() => {
        drawPeers()
        schedule()
      }, 4000)
    schedule()
  }
  function clear() {
    clearInterval(heartbeat)
    clearTimeout(timer)
    heartbeat = timer = null
    cursor = null
    people.clear()
    peers.replaceChildren()
  }
  $('#sheet').addEventListener('pointermove', (ev) => {
    if (!heartbeat) return
    cursor = pointer(ev)
    schedule()
  })
  function leave() {
    cursor = null
    schedule()
  }
  $('#sheet').addEventListener('pointerleave', leave)
  window.addEventListener('blur', leave)
  function draw() {
    if (history.page.id !== page) {
      page = history.page.id
      cursor = null
    }
    drawPins()
    drawPeers()
  }
  board.onTeamChange = () => {
    draw()
    schedule()
  }
  board.stage.on('dragmove.team transform.team', draw)
  function pick(done) {
    ctx.endPen()
    ctx.closeTools()
    ctx.closeRight()
    pickPoint(done)
  }
  return { connect, clear, receive, position, schedule, pick }
}
