import { $, esc, button, field, modal, submitRow, toast, options } from './ui.js'
import { parseProject, serialize } from './model.js'
import { preserveSlot } from './workspace.js'
import { storeItem } from './business.js'
import { readPlugin, runPlugin } from './ops.js'
import { prepareImages } from './render.js'
import { download } from './dialogs.js'

const example = {
  format: 'CDESIGN-plugin',
  version: 1,
  name: 'Text mit Akzent',
  steps: [
    { type: 'text', op: 'set', key: 'fill', value: '#6841e8' },
    { type: 'text', op: 'set', key: 'bold', value: true },
  ],
}
export async function plugins(ctx) {
  const keys = (await storeItem('getAllKeys')).filter((k) => k.startsWith('plugin:'))
  modal(
    'Erweiterungen',
    '<p>Plugins sind geprüfte JSON-Befehle ohne Skriptzugriff. Wähle Ebenen aus oder arbeite auf allen nicht gesperrten Ebenen.</p>' +
      field(
        'Werkzeug',
        '<select name="plugin">' +
          options({
            '': 'Beispiel · Text mit Akzent',
            ...Object.fromEntries(keys.map((k) => [k, k.slice(7)])),
          }) +
          '</select>',
      ) +
      '<div class="row wrap">' +
      button('example', null, 'Beispiel herunterladen', 'outline') +
      button('removePlugin', null, 'Deinstallieren', 'outline') +
      '</div>' +
      submitRow('Anwenden') +
      '<hr>' +
      field('Lokales Plugin installieren', '<input type="file" id="pluginFile" accept=".json">') +
      button('install', null, 'Installieren', 'soft'),
    async ({ plugin }) => {
      const next = runPlugin(
        ctx.history.doc,
        plugin ? await storeItem('get', plugin) : example,
        ctx.chosen().map((e) => e.id),
        ctx.history.index,
      )
      ctx.change(() => {
        Object.assign(ctx.history.doc, next)
        ctx.select(null)
      })
    },
  )
  $('[data-act=example]').onclick = () =>
    download(new Blob([JSON.stringify(example, null, 2)]), 'Beispiel.plugin.json')
  $('[data-act=install]').onclick = async () => {
    try {
      const f = $('#pluginFile').files[0]
      if (!f || f.size > 50000) throw Error('Eine JSON-Datei bis 50 KB auswählen.')
      const plugin = readPlugin(JSON.parse(await f.text()))
      await storeItem('put', 'plugin:' + plugin.name, plugin)
      await plugins(ctx)
      $('[name=plugin]').value = 'plugin:' + plugin.name
    } catch (e) {
      const a = $('#modal [role=alert]')
      a.hidden = false
      a.textContent = e.message
    }
  }
  $('[data-act=removePlugin]').onclick = async () => {
    const key = $('[name=plugin]').value
    if (key) {
      await storeItem('delete', key)
      await plugins(ctx)
    }
  }
}
// Two-peer sessions use ordered data channels. No public rendezvous or TURN server.
let session,
  quiet = false,
  timeout,
  author = 'Ich'
const actor = crypto.randomUUID()
const limit = 12000000
function disconnect() {
  clearTimeout(timeout)
  const s = session
  session = null
  s?.peer?.close()
  s?.channel?.close()
  $('#live')?.remove()
}
function badge() {
  if (!session) return
  let b = $('#live')
  if (!b) {
    b = document.createElement('button')
    b.id = 'live'
    b.className = 'soft'
    b.dataset.act = 'pro:team'
    $('#workspace').append(b)
  }
  b.textContent = session.label + ' · Beenden'
}
function transmit(s, payload) {
  const text = JSON.stringify(payload)
  if (text.length > limit) {
    toast('Gemeinsame Bearbeitung ist auf 12 MB begrenzt.')
    return
  }
  if (!s.peer) {
    s.channel.postMessage(text)
    return
  }
  if (s.channel?.readyState !== 'open') return
  if (s.channel.bufferedAmount > limit) {
    toast('Übertragung läuft noch. Bitte erneut synchronisieren.')
    return
  }
  for (let i = 0; i < text.length;) {
    let end = i + 12000
    if (/[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end--
    s.channel.send('+' + text.slice(i, end))
    i = end
  }
  s.channel.send('.')
}
function send(s) {
  const doc = s.ctx.history.doc
  if (doc !== s.doc) {
    disconnect()
    return
  }
  transmit(s, { actor, clock: s.clock, project: serialize(doc) })
}
export function broadcast(doc) {
  if (!session || quiet) return
  const s = session
  if (s.doc !== doc) {
    disconnect()
    toast('Projekt gewechselt. Sitzung beendet.')
    return
  }
  s.clock++
  s.writer = actor
  clearTimeout(timeout)
  timeout = setTimeout(() => {
    if (s === session) send(s)
  }, 250)
}
async function receive(s, text) {
  if (s !== session || text.length > limit) return
  const msg = JSON.parse(text)
  if (msg.hello) {
    if (s.host) send(s)
    return
  }
  if (
    typeof msg.project !== 'string' ||
    !Number.isSafeInteger(msg.clock) ||
    typeof msg.actor !== 'string' ||
    msg.actor === actor
  )
    return
  const newer = () =>
    s === session && (!s.synced || msg.clock > s.clock || (msg.clock === s.clock && msg.actor > s.writer))
  if (!newer()) return
  const doc = parseProject(msg.project)
  await prepareImages(doc)
  if (!newer()) return
  clearTimeout(timeout)
  const { ctx } = s
  s.synced = true
  s.writer = msg.actor
  s.clock = msg.clock
  quiet = true
  try {
    if (s.synced && s.localKey) preserveSlot(s.doc, doc)
    s.localKey = true
    ctx.change(
      () => {
        ctx.history.doc = doc
        s.doc = doc
        ctx.history.index = Math.min(ctx.history.index, doc.pages.length - 1)
        ctx.select(null)
      },
      { fit: true },
    )
    if ($('#messages')) showMessages(ctx)
    else if ($('#modal').open) $('#modal').close()
  } finally {
    quiet = false
  }
}
function listen(s) {
  let buf = '',
    chain = Promise.resolve()
  s.channel.onmessage = (ev) => {
    let text = ev.data
    if (typeof text !== 'string') return
    if (s.peer) {
      if (text !== '.') {
        if (text[0] === '+') buf += text.slice(1)
        if (buf.length > limit) disconnect()
        return
      }
      text = buf
      buf = ''
    }
    chain = chain
      .then(() => receive(s, text))
      .catch(() => toast('Übertragung konnte nicht übernommen werden.'))
  }
  s.channel.onopen = () => {
    s.label = 'Direkt verbunden'
    badge()
    if (s.host) send(s)
  }
  s.channel.onclose = () => {
    if (s === session) {
      disconnect()
      toast('Sitzung beendet.')
    }
  }
}
function start(ctx, host) {
  disconnect()
  const s = (session = {
    ctx,
    doc: ctx.history.doc,
    host,
    localKey: host,
    clock: 1,
    writer: actor,
    synced: host,
    label: 'Warte auf Verbindung',
  })
  badge()
  return s
}
function local(ctx, code) {
  const s = start(ctx, !code)
  s.room = code || crypto.randomUUID()
  s.channel = new BroadcastChannel('cdesign3-' + s.room)
  s.label = 'Lokale Sitzung'
  listen(s)
  badge()
  if (code) transmit(s, { hello: true })
}
async function direct(ctx, remote) {
  const s = start(ctx, !remote)
  const peer = (s.peer = new RTCPeerConnection({ iceServers: [] }))
  if (remote) {
    peer.ondatachannel = (ev) => {
      s.channel = ev.channel
      listen(s)
    }
    await peer.setRemoteDescription(JSON.parse(remote))
  } else {
    s.channel = peer.createDataChannel('CDESIGN')
    listen(s)
  }
  const gathered = new Promise((resolve) => {
    peer.onicegatheringstatechange = () => {
      if (peer.iceGatheringState === 'complete') resolve()
    }
    setTimeout(resolve, 4500)
  })
  await peer.setLocalDescription(await (remote ? peer.createAnswer() : peer.createOffer()))
  await gathered
  s.signal = JSON.stringify(peer.localDescription)
}
function showMessages(ctx) {
  const box = $('#messages'),
    page = ctx.history.page,
    comments = (ctx.history.doc.comments || []).filter((c) => c.page === page.id)
  box.innerHTML =
    comments
      .map(
        (c, i) =>
          '<div class="chat"><small>' +
          esc(c.author) +
          ' · ' +
          new Date(c.time).toLocaleString('de-DE') +
          '</small>' +
          (c.reply
            ? '<small>↪ ' + esc(comments.find((v) => v.id === c.reply)?.message.slice(0, 55)) + '</small>'
            : '') +
          '<span>' +
          esc(c.message) +
          '</span>' +
          button('reply:' + i, null, 'Antworten', 'outline') +
          '</div>',
      )
      .join('') || '<p>Noch keine Kommentare auf dieser Seite.</p>'
  for (const btn of box.querySelectorAll('button'))
    btn.onclick = () => {
      const c = comments[+btn.dataset.act.split(':')[1]]
      $('#comment').dataset.reply = c.id
      $('#comment').placeholder = 'Antwort an ' + c.author
      $('#comment').focus()
    }
}
export function team(ctx) {
  modal(
    'Team & Kommentare',
    '<p>Kommentare gehören zur aktuellen Seite und werden mit der Projektdatei gespeichert.</p><div class="stack" id="messages"></div>' +
      field('Dein Name', '<input name="name" maxlength="64" required value="' + esc(author) + '">') +
      field('Kommentar', '<textarea name="comment" id="comment" required maxlength="2000"></textarea>') +
      submitRow('Kommentieren') +
      '<h3>Gemeinsam bearbeiten</h3><p>Beide Seiten teilen das ganze Projekt einschließlich Medien. Nur mit vertrauten Personen verbinden. Bei gleichzeitigen Änderungen gewinnt ein kompletter Stand. Vor dem Beitritt die eigene Arbeit sichern.</p>' +
      (session
        ? '<strong>' + esc(session.label) + '</strong>' + button('leave', null, 'Sitzung beenden', 'danger')
        : '') +
      (session?.room
        ? field('Raumcode für einen zweiten Tab', '<input readonly value="' + esc(session.room) + '">')
        : '') +
      (session?.signal
        ? field(
            session.host ? 'Einladung weitergeben' : 'Antwort an Gastgeber zurückgeben',
            '<textarea readonly>' + esc(session.signal) + '</textarea>',
          )
        : '') +
      (!session
        ? '<div class="row wrap">' +
          button('startLocal', null, 'Raum für Tabs erstellen', 'soft') +
          button('startRTC', null, 'Direktverbindung starten', 'soft') +
          '</div><p>Direktverbindung über WebRTC ohne Vermittlungsserver, z. B. im selben LAN. Einladung und Antwort privat austauschen. Die Codes können Netzwerkadressen enthalten.</p>'
        : '') +
      (!session || (session.peer && session.host)
        ? field('Empfangenen Code einfügen', '<textarea id="code"></textarea>') +
          button('join', null, session ? 'Antwort verbinden' : 'Sitzung beitreten', 'outline')
        : '') +
      (session ? button('sync', null, 'Aktuellen Stand senden', 'outline') : ''),
    (data) => {
      if (!data.comment.trim()) throw Error('Kommentar fehlt.')
      const doc = ctx.history.doc
      if (doc.comments?.length >= 1000) throw Error('Maximal 1.000 Kommentare.')
      author = data.name
      const entry = {
        id: crypto.randomUUID(),
        time: Date.now(),
        author,
        message: data.comment,
        page: ctx.history.page.id,
        reply: $('#comment').dataset.reply,
      }
      ctx.change(() => (doc.comments = [...(doc.comments || []), entry]))
      $('#comment').value = ''
      delete $('#comment').dataset.reply
      $('#comment').placeholder = ''
      showMessages(ctx)
      return false
    },
    'wide',
  )
  showMessages(ctx)
  function on(name, fn) {
    const b = $('[data-act=' + name + ']')
    if (b)
      b.onclick = async () => {
        b.disabled = true
        try {
          await fn()
          team(ctx)
        } catch (e) {
          b.disabled = false
          const el = $('#modal [role=alert]')
          el.hidden = false
          el.textContent = e.message
        }
      }
  }
  on('leave', disconnect)
  on('startLocal', () => local(ctx))
  on('startRTC', () => direct(ctx))
  on('sync', () => {
    session.clock++
    send(session)
  })
  on('join', async () => {
    const code = $('#code').value.trim()
    if (session?.peer && session.host) return session.peer.setRemoteDescription(JSON.parse(code))
    if (!confirm('Das geöffnete Design durch den geteilten Stand ersetzen und Änderungen übertragen?')) return
    if (/^[a-f0-9-]{36}$/.test(code)) local(ctx, code)
    else if (JSON.parse(code).type === 'offer') await direct(ctx, code)
    else throw Error('Einladung prüfen.')
  })
}
