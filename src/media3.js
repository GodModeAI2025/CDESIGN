import { localize } from './i18n.js'
import { $, $$, modal, button, field, esc, submitRow } from './ui.js'
import { visibleDoc } from './model.js'
import { raster } from './render.js'
import { readMedia } from './studio.js'
const check = (name, label, flag) =>
  '<label class="check"><input type="checkbox" name="' +
  name +
  '" ' +
  (flag ? 'checked' : '') +
  '>' +
  label +
  '</label>'
const number = (name, label, value, min, max) =>
  field(
    label,
    '<input required type="number" step="any" min="' +
      min +
      '" max="' +
      max +
      '" name="' +
      name +
      '" value="' +
      value +
      '">',
  )
export async function timeline(ctx) {
  const { doc } = ctx.history
  const media = []
  const markup = doc.pages
    .map((p, i) => {
      const clips = p.elements.filter((e) => ['video', 'audio'].includes(e.type))
      return (
        '<article class="track"><div class="spread"><b' + (p.label ? ' translate="no"' : '') + '>' +
        esc(p.label || 'Seite ' + (i + 1)) +
        '</b><small>' +
        (p.hidden ? 'Ausgeblendet' : '') +
        '</small></div><div class="row"><div id="frame' +
        i +
        '"></div>' +
        number('duration' + i, 'Dauer in s', p.duration || 4, 0.2, 300) +
        '</div>' +
        clips
          .map((e) => {
            const n = media.push(e) - 1
            return (
              '<strong>' +
              esc(e.name || e.type) +
              '</strong><canvas data-wave="' +
              n +
              '" width="720" height="70"></canvas><div class="row">' +
              number('start' + n, 'Start', e.trimStart, 0, e.duration) +
              number('end' + n, 'Ende', e.trimEnd, 0.01, e.duration) +
              number('fade' + n, 'Ausblenden (s)', e.fadeOut || 0, 0, 60) +
              '</div><div class="row wrap">' +
              check('loop' + n, 'Wiederholen', e.loop) +
              (e.type === 'audio' ? check('music' + n, 'Durchgehend ab Filmstart', e.soundtrack) : '') +
              '</div>'
            )
          })
          .join('') +
        '</article>'
      )
    })
    .join('')
  modal(
    'Zeitleiste & Musik',
    '<div id="strip" class="row" style="gap:3px"></div>' + markup + submitRow('Timing übernehmen'),
    (data) => {
      for (const [n, e] of media.entries())
        if (+data['end' + n] <= +data['start' + n]) throw Error('Das Ende muss nach dem Start liegen.')
      ctx.change(() => {
        doc.pages.forEach((p, i) => (p.duration = +data['duration' + i]))
        media.forEach((e, n) => {
          Object.assign(e, {
            trimStart: +data['start' + n],
            trimEnd: +data['end' + n],
            fadeOut: +data['fade' + n],
            loop: !!data['loop' + n],
          })
          if (e.type === 'audio') e.soundtrack = !!data['music' + n]
        })
      })
    },
    'wide',
  )
  const tracks = $$('.track')
  const durations = doc.pages
    .map((p, i) => {
      const c = raster(doc, p, Math.min(100 / doc.width, 75 / doc.height))
      $('#frame' + i).append(c)
      if (p.hidden) return
      const input = tracks[i].querySelector('[name=duration' + i + ']')
      const label = tracks[i].querySelector('small')
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'soft'
      button.style.cssText = 'padding:0;overflow:hidden'
      button.textContent = i + 1
      button.setAttribute('aria-label', 'Dauer für Seite ' + (i + 1) + ' bearbeiten')
      button.onclick = () => {
        input.scrollIntoView({ block: 'center' })
        input.focus()
        input.select()
      }
      $('#strip').append(button)
      return { input, label, button }
    })
    .filter(Boolean)
  const refresh = () => {
    let start = 0
    for (const { input, label, button } of durations) {
      const duration = input.validity.valid ? input.valueAsNumber : NaN
      const end = start + duration
      label.textContent = Number.isFinite(end)
        ? start.toFixed(1) + ' – ' + end.toFixed(1) + ' s'
        : 'Dauer prüfen'
      button.style.flex = duration || 0.2
      start = end
    }
  }
  $('#modal form').oninput = refresh
  refresh()
  const decoder = new OfflineAudioContext(1, 1, 16000)
  for (const c of $$('[data-wave]')) {
    if (!c.isConnected) break
    const e = media[+c.dataset.wave],
      g = c.getContext('2d')
    try {
      const bytes = Uint8Array.from(atob(e.src.split(',')[1]), (ch) => ch.charCodeAt(0))
      const decoded = await decoder.decodeAudioData(bytes.buffer)
      const buf = decoded.getChannelData(0),
        step = Math.max(1, Math.floor(buf.length / c.width))
      g.fillStyle = '#efeafe'
      g.fillRect(0, 0, c.width, c.height)
      g.fillStyle = '#6844df'
      for (let x = 0; x < c.width; x++) {
        let v = 0.015
        for (let j = x * step; j < (x + 1) * step && j < buf.length; j += Math.ceil(step / 500))
          v = Math.max(v, Math.abs(buf[j]))
        g.fillRect(x, 35 * (1 - v), 1, 70 * v)
      }
    } catch {
      g.fillText(localize('Keine lesbare Tonspur'), 10, 35)
    }
  }
}
// Convert to PCM so recordings with no WebM duration metadata survive a project round-trip.
function wav(audio) {
  const length = audio.length,
    data = new ArrayBuffer(44 + length * 2),
    v = new DataView(data)
  const str = (i, s) => [...s].forEach((c, j) => v.setUint8(i + j, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + length * 2, true)
  str(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, audio.sampleRate, true)
  v.setUint32(28, audio.sampleRate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, length * 2, true)
  const samples = audio.getChannelData(0)
  for (let i = 0; i < length; i++) v.setInt16(44 + i * 2, 32767 * Math.max(-1, Math.min(1, samples[i])), true)
  return new File([data], 'Sprachaufnahme.wav', { type: 'audio/wav' })
}
export function voice(ctx) {
  let stream, recorder, file, timeout
  modal(
    'Sprachaufnahme',
    '<p>Bis zu fünf Minuten lokal aufnehmen. Das Mikrofon wird erst nach dem Start angefordert.</p>' +
      button('record', null, 'Aufnahme starten', 'soft') +
      '<audio controls hidden id="listen"></audio>' +
      submitRow('Ton einfügen'),
    async () => {
      if (!file) throw Error('Bitte zuerst aufnehmen und stoppen.')
      await readMedia(file, ctx.history, ctx.insert)
    },
  )
  const btn = $('[data-act=record]'),
    player = $('#listen'),
    dlg = $('#modal'),
    submit = dlg.querySelector('[type=submit]'),
    alert = dlg.querySelector('[role=alert]')
  submit.disabled = true
  const stop = () => {
    clearTimeout(timeout)
    if (recorder?.state === 'recording') {
      btn.disabled = true
      btn.textContent = 'Aufnahme wird verarbeitet …'
      recorder.stop()
    }
    stream?.getTracks().forEach((t) => t.stop())
  }
  dlg.addEventListener(
    'close',
    () => {
      stop()
      URL.revokeObjectURL(player.src)
    },
    { once: true },
  )
  btn.onclick = async () => {
    if (recorder?.state === 'recording') {
      stop()
      return
    }
    try {
      btn.disabled = true
      alert.hidden = true
      submit.disabled = true
      player.pause()
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!dlg.open || !player.isConnected) {
        stop()
        return
      }
      recorder = new MediaRecorder(stream)
      const chunks = []
      recorder.ondataavailable = (ev) => chunks.push(ev.data)
      recorder.onstop = async () => {
        if (!dlg.open || !player.isConnected) return
        btn.disabled = true
        try {
          const ctx = new OfflineAudioContext(1, 1, 24000)
          const audio = await ctx.decodeAudioData(await new Blob(chunks).arrayBuffer())
          if (!dlg.open || !player.isConnected) return
          file = wav(audio)
          URL.revokeObjectURL(player.src)
          player.src = URL.createObjectURL(file)
          player.hidden = false
          submit.disabled = false
        } catch {
          alert.hidden = false
          alert.textContent = 'Die Aufnahme ließ sich nicht verarbeiten. Bitte erneut aufnehmen.'
        } finally {
          btn.disabled = false
          btn.textContent = 'Erneut aufnehmen'
        }
      }
      recorder.start()
      file = null
      player.hidden = true
      btn.disabled = false
      btn.textContent = '● Aufnahme stoppen'
      timeout = setTimeout(stop, 300000)
    } catch (e) {
      stop()
      submit.disabled = !file
      btn.disabled = false
      btn.textContent = 'Erneut versuchen'
      alert.hidden = false
      alert.textContent = 'Mikrofon nicht verfügbar. Prüfe die Mikrofonfreigabe in deinem Browser.'
    }
  }
}
export function present(ctx) {
  const doc = visibleDoc(ctx.history.doc)
  let n = Math.min(doc.pages.length - 1, Math.max(0, ctx.previewIndex ?? doc.pages.indexOf(ctx.history.page)))
  const screen = window.open('', '_blank', 'popup,width=1080,height=780')
  if (!screen) throw Error('Bitte Pop-ups für die Präsentation zulassen.')
  screen.document.title = doc.name
  screen.document.body.style.cssText =
    'margin:0;display:grid;place-items:center;background:#111;width:100vw;height:100dvh'
  modal(
    'Referentenansicht',
    '<div class="spread"><b id="slide"></b><strong id="timer">00:00</strong></div><p style="white-space:pre-wrap" id="notes"></p><h3>Nächste Folie</h3><div class="demo" id="nextSlide"></div><div class="spread">' +
      button('backSlide', 'ChevronLeft', 'Zurück', 'outline', true) +
      button('forwardSlide', 'ChevronRight', 'Weiter', 'soft', true) +
      '</div>',
    null,
    'wide',
  )
  const calc = (n, size) => raster(doc, doc.pages[n], Math.min(1.5, size / Math.max(doc.width, doc.height)))
  const back = $('[data-act=backSlide]'),
    next = $('[data-act=forwardSlide]')
  function show() {
    const c = calc(n, 2300)
    c.style.cssText = 'max-width:100vw;max-height:100vh'
    screen.document.body.replaceChildren(c)
    $('#notes').translate = !doc.pages[n].notes
    $('#notes').textContent = doc.pages[n].notes || 'Keine Notizen'
    $('#slide').textContent = n + 1 + ' / ' + doc.pages.length + ' · ' + (doc.pages[n].label || doc.name)
    back.disabled = n === 0
    next.disabled = n === doc.pages.length - 1
    $('#nextSlide').replaceChildren(next.disabled ? 'Ende' : calc(n + 1, 430))
  }
  back.onclick = () => {
    n--
    show()
  }
  next.onclick = () => {
    n++
    show()
  }
  const key = (ev) => {
    if (ev.key === 'ArrowRight') next.click()
    if (ev.key === 'ArrowLeft') back.click()
  }
  window.addEventListener('keydown', key)
  screen.addEventListener('keydown', key)
  const start = Date.now(),
    timer = setInterval(() => {
      if (screen.closed) {
        $('#modal').close()
        return
      }
      const secs = Math.floor((Date.now() - start) / 1000)
      $('#timer').textContent = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0')
    }, 500)
  $('#modal').addEventListener(
    'close',
    () => {
      clearInterval(timer)
      window.removeEventListener('keydown', key)
      screen.close()
    },
    { once: true },
  )
  show()
}
