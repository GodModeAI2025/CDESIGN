import { $, esc, field, modal, options, submitRow } from './ui.js'
import { layerName } from './model.js'

// Read 4.x replies (including replies to replies) without re-writing old files.
// Missing ancestors and cyclic chains remain readable as individual messages.
function threads(history) {
  const comments = (history.doc.comments || []).filter((c) => c.page === history.page.id)
  const map = new Map(comments.map((c) => [c.id, c]))
  const groups = new Map()
  for (const comment of comments) {
    let root = comment
    const seen = new Set()
    while (root.reply && map.has(root.reply)) {
      if (seen.has(root.id)) {
        root = comment
        break
      }
      seen.add(root.id)
      root = map.get(root.reply)
    }
    if (!groups.has(root.id)) groups.set(root.id, { root, replies: [] })
    if (root !== comment) groups.get(root.id).replies.push(comment)
  }
  return [...groups.values()]
}
function message(c) {
  return (
    '<small>' +
    esc(c.author) +
    ' · ' +
    new Date(c.time).toLocaleString('de-DE') +
    '</small><span>' +
    esc(c.message) +
    '</span>'
  )
}
function label(element) {
  return 'Ebene · ' + layerName(element).slice(0, 40)
}

export function commentDialog(ctx, overlay, focus, author, setAuthor) {
  const { history } = ctx
  let point,
    reply,
    elementId = ctx.current()?.id,
    page = history.page.id
  function find(id) {
    return history.page.elements.find((e) => e.id === id)
  }
  function toggle(root) {
    const doc = history.doc
    ctx.change(() => {
      doc.comments = doc.comments.map((c) => (c.id === root.id ? { ...c, resolved: !root.resolved } : c))
    })
    if (reply === root.id) reply = null
    refresh()
  }
  function submit(data) {
    if (!data.name.trim()) throw Error('Bitte gib einen Namen ein.')
    if (!data.comment.trim()) throw Error('Kommentar fehlt.')
    const doc = history.doc
    if (doc.comments?.length >= 1000) throw Error('Maximal 1.000 Kommentare.')
    const anchor = $('#comment-anchor').value
    const entry = {
      id: crypto.randomUUID(),
      time: Date.now(),
      author: data.name.trim(),
      message: data.comment,
      page: history.page.id,
    }
    if (reply) entry.reply = reply
    else if (anchor === 'point') entry.anchor = point
    else if (anchor === 'element') {
      entry.anchor = overlay.position(elementId)
      if (!entry.anchor) throw Error('Diese Ebene ist nicht mehr sichtbar. Wähle einen Punkt oder die Seite.')
    }
    setAuthor(entry.author)
    ctx.change(() => {
      const current = doc.comments || []
      const updated = reply
        ? current.map((c) => (c.id === reply && c.resolved ? { ...c, resolved: false } : c))
        : current
      doc.comments = [...updated, entry]
    })
    $('#comment').value = ''
    $('#comment-filter').value = 'open'
    focus = reply || entry.id
    point = reply = null
    refresh()
    return false
  }
  modal(
    'Team & Kommentare',
    '<div class="row wrap"><strong>Aktuelle Seite</strong><select id="comment-filter" aria-label="Kommentare filtern"></select></div>' +
      '<div class="stack" id="messages"></div>' +
      field('Dein Name', '<input name="name" maxlength="64" required value="' + esc(author) + '">') +
      '<div class="row wrap"><select id="comment-anchor" aria-label="Kommentar anheften"></select>' +
      '<button type="button" class="outline" id="pick-point">Punkt wählen</button></div>' +
      field('Kommentar', '<textarea name="comment" id="comment" required maxlength="2000"></textarea>') +
      submitRow('Kommentieren') +
      '<h3>Gemeinsam bearbeiten</h3><p>Beide Seiten teilen das ganze Projekt einschließlich Medien und Kommentaren. Name, Mauszeiger und Auswahl sind während der Sitzung sichtbar. Nur mit vertrauten Personen verbinden. Beide benötigen CDESIGN 5.0. Vor dem Beitritt die eigene Arbeit sichern. Bei Konflikten entscheidet der Gastgeber.</p>' +
      '<div id="team-controls" class="stack"></div><p id="team-status" role="status" hidden></p>',
    submit,
    'wide',
  )
  const box = $('#messages'),
    filter = $('#comment-filter'),
    target = $('#comment-anchor'),
    pick = $('#pick-point'),
    comment = $('#comment')
  const name = $('#modal input[name="name"]')
  name.onchange = () => {
    if (name.value.trim()) setAuthor(name.value.trim())
  }
  function controls(root, preferred) {
    const element = find(elementId)
    const choices = {}
    if (root) choices.reply = 'Antwort an ' + root.author + ' · ' + root.message.slice(0, 30)
    if (element && overlay.position(elementId)) choices.element = label(element)
    choices.page = 'Ganze Seite'
    if (point)
      choices.point = 'Punkt · ' + Math.round(point.x * 100) + ' % / ' + Math.round(point.y * 100) + ' %'
    target.innerHTML = options(choices, root ? 'reply' : preferred || target.value)
    pick.textContent = root ? 'Antwort abbrechen' : point ? 'Punkt ändern' : 'Punkt wählen'
    comment.placeholder = root ? 'Antwort an ' + root.author : ''
    $('#modal button[type=submit]').textContent = root?.resolved
      ? 'Wieder öffnen und antworten'
      : root
        ? 'Antwort senden'
        : 'Kommentieren'
  }
  target.onchange = () => {
    reply = null
    controls(null, target.value)
  }
  pick.onclick = () => {
    if (reply) {
      reply = null
      controls()
      return
    }
    const currentPage = page
    overlay.pick((p) => {
      if (page !== currentPage) return
      point = p
      controls(null, 'point')
    })
  }
  function refresh() {
    if (!box.isConnected) return
    if (history.page.id !== page) {
      point = reply = focus = null
      page = history.page.id
      elementId = ctx.current()?.id
    }
    const items = threads(history)
    const done = items.filter(({ root }) => root.resolved).length
    filter.innerHTML = options(
      {
        open: 'Offen (' + (items.length - done) + ')',
        done: 'Erledigt (' + done + ')',
        all: 'Alle (' + items.length + ')',
      },
      filter.value || 'open',
    )
    const replying = items.find(({ root }) => root.id === reply)?.root
    if (!replying) reply = null
    controls(replying)
    const scroll = box.scrollTop
    box.replaceChildren()
    let index = 0,
      highlighted
    for (const { root, replies } of items) {
      const anchor = root.anchor
      if (anchor) index++
      if (filter.value !== 'all' && !!root.resolved !== (filter.value === 'done')) continue
      const el = document.createElement('article')
      el.className = 'chat'
      if (root.id === focus) {
        el.classList.add('focused')
        highlighted = el
      }
      const object = anchor?.element && find(anchor.element)
      const location = anchor
        ? '#' + index + ' · ' + (object ? label(object) : anchor.element ? 'Ebene entfernt' : 'Punkt')
        : 'Ganze Seite'
      el.innerHTML =
        '<small>' +
        esc(location) +
        (root.resolved ? ' · Erledigt' : '') +
        '</small>' +
        message(root) +
        replies.map((c) => '<div class="chat-reply">' + message(c) + '</div>').join('') +
        '<div class="row wrap">' +
        (!root.resolved ? '<button type="button" class="outline reply">Antworten</button>' : '') +
        '<button type="button" class="outline resolve">' +
        (root.resolved ? 'Wieder öffnen' : 'Erledigen') +
        '</button></div>'
      el.querySelector('.resolve').onclick = () => toggle(root)
      if (!root.resolved)
        el.querySelector('.reply').onclick = () => {
          reply = root.id
          controls(root)
          comment.focus()
        }
      box.append(el)
    }
    if (!box.children.length)
      box.innerHTML =
        '<p>' +
        (items.length ? 'Keine Kommentare in dieser Ansicht.' : 'Noch keine Kommentare auf dieser Seite.') +
        '</p>'
    box.scrollTop = scroll
    highlighted?.scrollIntoView({ block: 'nearest' })
    focus = null
  }
  filter.onchange = refresh
  refresh()
  return refresh
}
