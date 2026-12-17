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
      button('removePlugin', null, 'Deinstallieren', 'outline', true, true) +
      '</div>' +
      submitRow('Anwenden') +
      '<hr>' +
      field('Lokales Plugin installieren', '<input type="file" id="pluginFile" accept=".json">') +
      button('install', null, 'Installieren', 'soft', true, true),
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
  const choice = $('#modal [name=plugin]')
  const file = $('#pluginFile')
  const remove = $('[data-act=removePlugin]')
  const install = $('[data-act=install]')
  const alert = $('#modal [role=alert]')
  const refresh = () => {
    remove.disabled = !choice.value
    install.disabled = !file.files.length
  }
  choice.onchange = file.onchange = refresh
  async function update(job) {
    choice.disabled = file.disabled = remove.disabled = install.disabled = true
    alert.hidden = true
    try {
      await job()
    } catch (e) {
      alert.hidden = false
      alert.textContent = e.message
    } finally {
      choice.disabled = file.disabled = false
      refresh()
    }
  }
  install.onclick = () =>
    update(async () => {
      const f = file.files[0]
      if (!f || f.size > 50000) throw Error('Eine JSON-Datei bis 50 KB auswählen.')
      const plugin = readPlugin(JSON.parse(await f.text()))
      const key = 'plugin:' + plugin.name
      await storeItem('put', key, plugin)
      if (![...choice.options].some((o) => o.value === key)) choice.add(new Option(plugin.name, key))
      choice.value = key
      file.value = ''
    })
  remove.onclick = () =>
    update(async () => {
      const key = choice.value
      if (!key) return
      await storeItem('delete', key)
      choice.selectedOptions[0].remove()
      choice.value = ''
    })
  refresh()
}
// Two-peer sessions use ordered data channels. No public rendezvous or TURN server.
let session,
  quiet = false,
  timeout,
  author = 'Ich'
const actor = crypto.randomUUID()
const limit = 12000000
function notice(message) {
  const status = $('#modal[open] #team-status')
  if (!status) return toast(message)
  status.hidden = false
  status.textContent = message
}
function canSend(s) {
  if (!s || s !== session || !s.synced || s.pending || s.doc !== s.ctx.history.doc) return false
  return s.room ? s.joined : s.channel?.readyState === 'open' && s.peer?.connectionState !== 'disconnected'
}
function disconnect(notify = true) {
  clearTimeout(timeout)
  const s = session
  session = null
  // BroadcastChannel has no close event on the other tab.
  if (s?.room && s.channel && notify) transmit(s, { actor, bye: true })
  s?.peer?.close()
  s?.channel?.close()
  $('#live')?.remove()
  if (s) {
    updateTeam(s.ctx)
    if ($('#modal[open] #team-status')) notice('Sitzung beendet.')
  }
}
window.addEventListener('pagehide', () => {
  if (session?.room) disconnect()
})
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
  b.textContent = session.label + ' · Verwalten'
  updateTeam(session.ctx)
}
function transmit(s, payload) {
  const text = JSON.stringify(payload)
  if (text.length > limit) {
    notice('Gemeinsame Bearbeitung ist auf 12 MB begrenzt.')
    return
  }
  if (!s.peer) {
    s.channel.postMessage(text)
    return true
  }
  if (s.channel?.readyState !== 'open') return
  if (s.channel.bufferedAmount > limit) {
    notice('Übertragung läuft noch. Bitte erneut synchronisieren.')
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
  return true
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
    if (s.host && s.room) {
      s.joined = true
      s.label = 'Lokale Sitzung'
      badge()
      send(s)
    }
    return
  }
  if (msg.actor === actor || typeof msg.actor !== 'string') return
  if (s.room && msg.bye) {
    disconnect(false)
    notice('Der andere Tab hat die Sitzung beendet.')
    return
  }
  if (msg.rejected && msg.rejected === s.pending?.id) {
    disconnect()
    notice('Abgleich beendet. Deine Änderungen bleiben hier. Sichere eine Kopie.')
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
    notice('Während des Beitritts bearbeitet. Bitte sichere die lokale Kopie und tritt erneut bei.')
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
  const confirmed = !s.host && !!s.pending
  const changedAgain = confirmed && s.changed
  clearTimeout(timeout)
  s.changed = false
  s.pending = null
  if (!s.host) {
    s.rev = msg.revision
    s.label = s.peer ? 'Direkt verbunden' : 'Lokale Sitzung'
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
  if (!s.host) {
    s.joined = true
    badge()
    if (confirmed && !changedAgain && $('#modal[open] #team-status')) notice('Aktueller Stand bestätigt.')
  }
  if (s.host) send(s, msg.id)
  else if (changedAgain) send(s)
}
function listen(s) {
  let buf = '',
    chain = Promise.resolve()
  s.channel.onmessage = (ev) => {
    if (s !== session) return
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
        notice('Übertragung nicht möglich. Eigene Kopie sichern und Verbindung prüfen.')
      })
  }
  s.channel.onopen = () => {
    if (s !== session) return
    s.label = s.host ? 'Direkt verbunden' : 'Lade Projekt …'
    badge()
    if (s.host) send(s)
  }
  s.channel.onclose = () => {
    if (s === session) {
      disconnect()
      notice('Sitzung beendet.')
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
  if (!window.BroadcastChannel) throw Error('Dieser Browser unterstützt keine lokalen Räume.')
  const s = start(ctx, !code)
  s.room = code || crypto.randomUUID()
  s.channel = new BroadcastChannel('cdesign4-' + s.room)
  s.label = s.host ? 'Warte auf zweiten Tab' : 'Warte auf Gastgeber'
  listen(s)
  badge()
  if (code) transmit(s, { hello: true })
}
async function direct(ctx, remote) {
  if (!window.RTCPeerConnection) throw Error('Dieser Browser unterstützt keine Direktverbindung.')
  const s = start(ctx, !remote)
  try {
    const peer = (s.peer = new RTCPeerConnection({ iceServers: [] }))
    peer.onconnectionstatechange = () => {
      if (s !== session) return
      if (['failed', 'closed'].includes(peer.connectionState)) {
        disconnect()
        notice('Direktverbindung beendet. Bitte bei Bedarf neu verbinden.')
      } else if (peer.connectionState === 'disconnected') {
        s.label = 'Verbindung unterbrochen'
        badge()
      } else if (peer.connectionState === 'connected' && s.channel?.readyState === 'open' && s.synced) {
        s.label = s.pending ? 'Wird abgeglichen …' : 'Direkt verbunden'
        badge()
      }
    }
    if (remote) {
      peer.ondatachannel = (ev) => {
        if (s !== session) return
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
    if (s !== session) return
    s.signal = JSON.stringify(peer.localDescription)
    updateTeam(ctx)
  } catch (error) {
    if (session !== s) return
    disconnect()
    throw error
  }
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
      '<div id="team-controls" class="stack"></div><p id="team-status" role="status" hidden></p>',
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
  updateTeam(ctx)
}
// Refresh only the connection controls. Leave the comment, author and reply target intact.
function updateTeam(ctx) {
  const controls = $('#modal[open] #team-controls')
  if (!controls) return
  const s = session
  const needsAnswer = s?.peer && s.host && s.signal && !s.peer.remoteDescription
  controls.innerHTML =
    (s ? '<strong>' + esc(s.label) + '</strong>' + button('leave', null, 'Sitzung beenden', 'danger') : '') +
    (s?.room ? field('Raumcode für einen zweiten Tab', '<input readonly value="' + esc(s.room) + '">') : '') +
    (s?.signal && s.channel?.readyState !== 'open'
      ? field(
          s.host ? 'Einladung weitergeben' : 'Antwort an Gastgeber zurückgeben',
          '<textarea readonly>' + esc(s.signal) + '</textarea>',
        )
      : '') +
    (!s
      ? '<div class="row wrap">' +
        button('startLocal', null, 'Raum für Tabs erstellen', 'soft') +
        button('startRTC', null, 'Direktverbindung starten', 'soft') +
        '</div><p>Direktverbindung über WebRTC ohne Vermittlungsserver, z. B. im selben LAN. Einladung und Antwort privat austauschen. Die Codes können Netzwerkadressen enthalten.</p>'
      : '') +
    (!s || needsAnswer
      ? field('Empfangenen Code einfügen', '<textarea id="code"></textarea>') +
        button('join', null, s ? 'Antwort verbinden' : 'Sitzung beitreten', 'outline', true, true)
      : '') +
    (s ? button('sync', null, 'Aktuellen Stand senden', 'outline', true, !canSend(s)) : '')
  const codeBox = controls.querySelector('#code')
  const join = controls.querySelector('[data-act=join]')
  if (codeBox)
    codeBox.oninput = () => {
      join.disabled = !codeBox.value.trim()
    }
  function on(name, fn) {
    const b = controls.querySelector('[data-act=' + name + ']')
    if (b)
      b.onclick = async () => {
        if (s !== session || !b.isConnected) return
        b.disabled = true
        $('#team-status').hidden = true
        const el = $('#modal [role=alert]')
        el.hidden = true
        try {
          await fn()
        } catch (e) {
          el.hidden = false
          el.textContent = e.message
        } finally {
          if (b.isConnected)
            b.disabled = name === 'sync' ? !canSend(s) : name === 'join' && !codeBox.value.trim()
        }
      }
  }
  on('leave', disconnect)
  on('startLocal', () => local(ctx))
  on('startRTC', () => direct(ctx))
  on('sync', () => {
    if (!canSend(s)) return notice('Bitte warte, bis die Verbindung bereit ist.')
    if (send(s)) notice(s.host ? 'Aktueller Stand gesendet.' : 'Stand gesendet. Warte auf Bestätigung …')
  })
  on('join', async () => {
    const code = codeBox.value.trim()
    if (needsAnswer) {
      const answer = JSON.parse(code)
      if (answer.type !== 'answer') throw Error('Bitte den Antwortcode des Gastes einfügen.')
      await s.peer.setRemoteDescription(answer)
      if (s === session) updateTeam(ctx)
      return
    }
    if (!confirm('Das geöffnete Design durch den geteilten Stand ersetzen und Änderungen übertragen?')) return
    if (/^[a-f0-9-]{36}$/.test(code)) local(ctx, code)
    else if (JSON.parse(code).type === 'offer') await direct(ctx, code)
    else throw Error('Einladung prüfen.')
  })
}
