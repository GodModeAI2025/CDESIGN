import { $, esc, button, field, modal, submitRow, toast, options } from './ui.js'
import { parseProject, serialize } from './model.js'
import { merge } from './merge.js'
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
    return true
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
  return true
}
function send(s, ack) {
  if (session !== s || s.doc !== s.ctx.history.doc) return
  if (!s.host && (!s.synced || s.pending)) return
  const project = serialize(s.doc)
  if (s.host) {
    const revision = s.rev + 1
    if (!transmit(s, { actor, revision, ack, project })) {
      if (ack) transmit(s, { actor, rejected: ack })
      return
    }
    s.rev = revision
    s.revisions.set(revision, project)
    s.bytes += project.length
    while (s.revisions.size > 40 || s.bytes > 48000000) {
      const first = s.revisions.keys().next().value
      s.bytes -= s.revisions.get(first).length
      s.revisions.delete(first)
    }
  } else {
    const id = crypto.randomUUID()
    if (!transmit(s, { actor, base: s.rev, id, project })) return
    s.pending = { id, project }
    s.label = 'Wird abgeglichen …'
    badge()
  }
  clearTimeout(timeout)
  s.changed = false
}
export function broadcast(doc) {
  if (!session || quiet) return
  const s = session
  if (s.doc !== doc) {
    disconnect()
    toast('Projekt gewechselt. Sitzung beendet.')
    return
  }
  s.changed = true
  clearTimeout(timeout)
  timeout = setTimeout(() => send(s), 250)
}
function describe(v) {
  if (v === undefined) return 'Gelöscht'
  if (v === false || v === true) return v ? 'Ja' : 'Nein'
  if (v?.src) return v.qr?.value || v.name || 'Bild'
  if (v?.text != null) return v.text.slice(0, 120)
  return (typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 120)
}
function resolveConflicts(conflicts) {
  return new Promise((resolve) => {
    modal(
      'Gleichzeitige Änderungen',
      '<p>Beide Seiten haben denselben Wert geändert. Wähle je Feld aus, was für alle gelten soll. Die übrigen Änderungen bleiben erhalten.</p>' +
        conflicts
          .map(({ label, mine, theirs }, i) =>
            field(
              label,
              '<select name="pick' +
                i +
                '">' +
                options(
                  { mine: 'Hier · ' + describe(mine), theirs: 'Gegenseite · ' + describe(theirs) },
                  'mine',
                ) +
                '</select>',
            ),
          )
          .join('') +
        '<p>Schließen beendet den Abgleich und lässt beide Kopien getrennt.</p><button class="primary" type="submit">Auswahl übernehmen</button>',
      (data) => resolve(conflicts.map((_, i) => data['pick' + i])),
      'wide',
    )
    $('#modal').addEventListener('close', () => resolve(null), { once: true })
  })
}
async function receive(s, text) {
  if (s !== session || text.length > limit) return
  const msg = JSON.parse(text)
  if (msg.hello) {
    if (s.host) send(s)
    return
  }
  if (msg.actor === actor || typeof msg.actor !== 'string') return
  if (msg.rejected && msg.rejected === s.pending?.id) {
    disconnect()
    toast('Abgleich beendet. Deine Änderungen bleiben hier. Sichere eine Kopie.')
    return
  }
  if (typeof msg.project !== 'string') return
  if (s.host) {
    if (!Number.isSafeInteger(msg.base) || typeof msg.id !== 'string') return
    if (!s.revisions.has(msg.base)) {
      transmit(s, { actor, rejected: msg.id })
      return
    }
  } else if (
    !Number.isSafeInteger(msg.revision) ||
    msg.revision <= s.rev ||
    (s.pending && s.pending.id !== msg.ack)
  )
    return
  const remote = parseProject(msg.project)
  const base = s.host ? s.revisions.get(msg.base) : s.pending?.project
  await prepareImages(remote)
  // Do not discard a partially completed form or change the layer it edits.
  const dialog = $('#modal')
  while (s === session && dialog.open && !$('#messages')) {
    await new Promise((done) => dialog.addEventListener('close', done, { once: true }))
  }
  if (s !== session) return
  if (!s.host && s.synced && !base && (s.pending || s.changed)) {
    // Deliver local edits against their original revision before accepting the next snapshot.
    send(s)
    return
  }
  if (!s.synced && s.changed) {
    disconnect()
    toast('Während des Beitritts bearbeitet. Bitte sichere die lokale Kopie und tritt erneut bei.')
    return
  }
  const { ctx } = s
  let doc = remote
  if (base) {
    const args = [parseProject(base), parseProject(serialize(s.doc)), remote]
    const merged = merge(...args)
    if (merged.conflicts.length) {
      const answers = await resolveConflicts(merged.conflicts)
      if (s !== session) return
      if (!answers) {
        if (s.host) transmit(s, { actor, rejected: msg.id })
        disconnect()
        toast('Beide Stände bleiben getrennt. Bitte eigene Kopie sichern.')
        return
      }
      doc = merge(...args, answers).doc
    } else doc = merged.doc
    doc = parseProject(serialize(doc))
  }
  if (serialize(doc).length > limit - 500) throw Error('Zu groß für die Sitzung.')
  const changedAgain = !s.host && !!s.pending && s.changed
  clearTimeout(timeout)
  s.changed = false
  s.pending = null
  if (!s.host) {
    s.rev = msg.revision
    s.label = s.peer ? 'Direkt verbunden' : 'Lokale Sitzung'
    badge()
  }
  const previous = s.synced ? ctx.current()?.id : null
  const pageId = ctx.history.page.id
  quiet = true
  try {
    if (s.localKey) preserveSlot(s.doc, doc)
    s.localKey = true
    const fit = !s.synced || s.doc.width !== doc.width || s.doc.height !== doc.height
    s.synced = true
    ctx.change(
      () => {
        ctx.history.doc = s.doc = doc
        const page = doc.pages.findIndex((p) => p.id === pageId)
        ctx.history.index = page >= 0 ? page : Math.min(ctx.history.index, doc.pages.length - 1)
        ctx.select(ctx.history.page.elements.some((e) => e.id === previous) ? previous : null)
      },
      { fit },
    )
    if ($('#messages')) showMessages(ctx)
  } finally {
    quiet = false
  }
  if (s.host) send(s, msg.id)
  else if (changedAgain) send(s)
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
      .catch(() => {
        if (s !== session) return
        if (s.host) {
          try {
            const id = JSON.parse(text).id
            if (id) transmit(s, { actor, rejected: id })
          } catch {}
        } else disconnect()
        toast('Übertragung nicht möglich. Eigene Kopie sichern und Verbindung prüfen.')
      })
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
    rev: 0,
    revisions: new Map(),
    bytes: 0,
    synced: host,
    label: 'Warte auf Verbindung',
  })
  badge()
  return s
}
function local(ctx, code) {
  const s = start(ctx, !code)
  s.room = code || crypto.randomUUID()
  s.channel = new BroadcastChannel('cdesign4-' + s.room)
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
      '<h3>Gemeinsam bearbeiten</h3><p>Beide Seiten teilen das ganze Projekt einschließlich Medien. Nur mit vertrauten Personen verbinden. Gemeinsam mit CDESIGN 4.0 bearbeiten. Unabhängige Änderungen werden zusammengeführt. Bei einem Konflikt wählt der Gastgeber aus. Vor dem Beitritt die eigene Arbeit sichern.</p>' +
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
