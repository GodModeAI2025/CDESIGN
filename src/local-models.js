import { $, modal, field, options, submitRow } from './ui.js'
import { reconstruct } from './retouch-pixels6.js'
import { canvasOf } from './imports.js'
import { decode } from './render.js'
import { createTextElement } from './canvix/types.ts'
import { copyElement, serialize, parseProject, projectLimit } from './model.js'

const dataRepo =
  'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/87416418657359cb625c412a48b6e1d6d41c29bd/'
const models = {
  segment: [
    'u2netp.onnx',
    'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx',
    '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8',
  ],
  deu: [
    'deu.traineddata',
    dataRepo + 'deu.traineddata',
    '19d219bbb6672c869d20a9636c6816a81eb9a71796cb93ebe0cb1530e2cdb22d',
  ],
  eng: [
    'eng.traineddata',
    dataRepo + 'eng.traineddata',
    '7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2',
  ],
}
async function unpack(name) {
  const b64 = document.getElementById('engine-' + name).textContent
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

// Runs in an isolated single-use worker. Only built-in code is executed.
// The verified model is passed as data, never as a module or script.
function engine() {
  self.onmessage = async ({ data: { rgba, w, h, kind, file, wasm, module } }) => {
    try {
      if (kind !== 'segment') {
        const t = await self.TesseractCore({ wasmBinary: wasm })
        t.FS.writeFile('/' + kind + '.traineddata', new Uint8Array(file))
        const api = new t.TessBaseAPI()
        if (api.Init('/', kind, 1)) throw Error('OCR')
        const ptr = t._malloc(rgba.length)
        t.HEAPU8.set(rgba, ptr)
        api.SetImage(ptr, w, h, 4, w * 4)
        api.SetPageSegMode(6)
        api.SetSourceResolution(200)
        api.Recognize(0)
        const result = api.GetUTF8Text().trim()
        api.End()
        t._free(ptr)
        self.postMessage({ text: result })
        return
      }
      const { env, Tensor, InferenceSession } = self.ort
      env.wasm.numThreads = 1
      env.wasm.proxy = false
      env.wasm.wasmPaths = {
        wasm: URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })),
        mjs: URL.createObjectURL(new Blob([module], { type: 'text/javascript' })),
      }
      const session = await InferenceSession.create(new Uint8Array(file), { executionProviders: ['wasm'] })
      const n = w * h
      const input = new Float32Array(3 * n)
      const mean = [0.485, 0.456, 0.406],
        std = [0.229, 0.224, 0.225]
      for (let i = 0; i < n; i++)
        for (let c = 0; c < 3; c++) input[c * n + i] = (rgba[4 * i + c] / 255 - mean[c]) / std[c]
      const outputs = await session.run({
        [session.inputNames[0]]: new Tensor('float32', input, [1, 3, h, w]),
      })
      const prediction = outputs[session.outputNames[0]].data
      let min = 1,
        max = 0
      for (const x of prediction) {
        min = Math.min(min, x)
        max = Math.max(max, x)
      }
      if (!Number.isFinite(max - min) || max - min < 0.03) return self.postMessage({ empty: true })
      const mask = Uint8ClampedArray.from(prediction, (v) => (255 * (v - min)) / (max - min))
      self.postMessage({ mask }, [mask.buffer])
    } catch (err) {
      self.postMessage({ failure: true, detail: String(err.message || err).slice(0, 180) })
    }
  }
}

async function analyze(file, kind, img, signal) {
  if (!file?.size || file.size > 6000000) throw Error('Bitte die angegebene Modelldatei auswählen.')
  const data = await file.arrayBuffer()
  const sha = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  if (sha !== models[kind][2])
    throw Error(
      'Die Datei stimmt nicht mit dem angegebenen Modell überein. Nutze den Downloadlink und wähle die Datei erneut.',
    )
  const cut = kind === 'segment',
    name = cut ? 'segment' : 'ocr'
  const [js, wasm, module] = await Promise.all([
    unpack(name),
    unpack(name + 'Wasm'),
    cut ? unpack('segmentModule') : null,
  ])
  signal.throwIfAborted()
  const scale = Math.min(2, 2400 / Math.max(img.width, img.height))
  const canvas = cut ? canvasOf(320, 320) : canvasOf(img.width * scale, img.height * scale)
  const g = canvas.getContext('2d', { alpha: false }),
    w = canvas.width,
    h = canvas.height
  g.fillStyle = 'white'
  g.fillRect(0, 0, w, h)
  g.drawImage(img, 0, 0, w, h)
  const rgba = g.getImageData(0, 0, w, h).data
  const url = URL.createObjectURL(
    new Blob([js, '\n;(', engine.toString(), ')()'], { type: 'text/javascript' }),
  )
  let worker, timeout
  try {
    worker = new Worker(url)
    return await new Promise((resolve, reject) => {
      const fail = () =>
        reject(Error('Lokale Analyse fehlgeschlagen. Prüfe Modell, Browser und freien Speicher.'))
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      timeout = setTimeout(fail, 120000)
      worker.onmessage = ({ data }) => (data.failure ? fail() : resolve(data))
      worker.onerror = fail
      worker.postMessage({ kind, file: data, rgba, wasm, module, w, h }, [data, wasm, rgba.buffer])
    })
  } finally {
    clearTimeout(timeout)
    worker?.terminate()
    URL.revokeObjectURL(url)
  }
}

function separate(img, mask) {
  const small = canvasOf(320, 320),
    sm = small.getContext('2d')
  const alpha = sm.createImageData(320, 320)
  for (let i = 0; i < mask.length; i++) alpha.data[4 * i + 3] = mask[i]
  sm.putImageData(alpha, 0, 0)
  const scale = Math.min(1, 2000 / Math.max(img.width, img.height))
  const result = canvasOf(img.width * scale, img.height * scale)
  const g = result.getContext('2d')
  g.drawImage(img, 0, 0, result.width, result.height)
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(small, 0, 0, result.width, result.height)
  return result
}

function fillBehind(img, cut) {
  const w = cut.width,
    h = cut.height
  const alpha = cut.getContext('2d').getImageData(0, 0, w, h).data
  const hole = new Uint8Array(w * h)
  for (let i = 0; i < hole.length; i++) hole[i] = alpha[4 * i + 3] > 35 ? 1 : 0
  const result = canvasOf(w, h)
  const g = result.getContext('2d')
  g.drawImage(img, 0, 0, w, h)
  const raw = g.getImageData(0, 0, w, h)
  reconstruct(raw.data, hole, w, h)
  g.putImageData(raw, 0, 0)
  return result.toDataURL()
}

export function onDevice(ctx) {
  const e = ctx.current()
  if (e?.type !== 'image' || e.locked || !e.visible || e.svg || e.qr || e.frame === 'empty')
    throw Error('Wähle ein sichtbares, entsperrtes Foto ohne SVG oder QR-Code.')
  const source = e.src
  const abort = new AbortController()
  let prepared
  modal(
    'Lokale Bildmodelle',
    '<p>Die Analyse läuft lokal. In Teamsitzungen werden die übernommenen Ebenen und das Original geteilt. Die Downloadlinks führen zu GitHub.</p>' +
      field(
        '1. Aufgabe wählen',
        '<select name="analysis">' +
          options(
            { segment: 'Motiv freistellen', deu: 'Text erkennen · Deutsch', eng: 'Text erkennen · Englisch' },
            'segment',
          ) +
          '</select>',
      ) +
      '<div class="stack"><b>2. Modell einmal herunterladen</b><a target="_blank" rel="noopener noreferrer" id="model-url"></a></div>' +
      field('3. Gespeicherte Datei auswählen', '<input required type="file" name="modelFile">') +
      '<small>Bei späterer Nutzung dieselbe Datei auswählen. CDESIGN speichert das Modell weder im Projekt noch im Browser.</small>' +
      '<p id="analysis-status" role="status"></p><div id="analysis-result" class="stack"></div>' +
      submitRow('Lokal ausführen'),
    async ({ analysis, modelFile }) => {
      if (ctx.current() !== e || source !== e.src || e.locked)
        throw Error('Die Auswahl hat sich geändert. Öffne das Werkzeug erneut.')
      if (prepared) {
        const rebuild = analysis === 'segment' && $('#rebuild-photo').checked
        if (ctx.history.page.elements.length + (rebuild ? 2 : 1) > 1000)
          throw Error('Maximal 1.000 Ebenen pro Seite.')
        let layer, behind
        if (analysis === 'segment') {
          layer = copyElement(e)
          delete layer.retouch
          delete layer.groupId
          delete layer.fieldName
          layer.name = 'Motiv'
          layer.cutout = 0
          layer.src = prepared.toDataURL()
          layer.naturalWidth = prepared.width
          layer.naturalHeight = prepared.height
          await decode(layer.src)
          if (rebuild) {
            behind = copyElement(layer)
            delete behind.link
            delete behind.alt
            delete behind.animation
            behind.name = 'Hintergrund'
            behind.src = fillBehind(await decode(source), prepared)
            await decode(behind.src)
          }
        } else {
          const text = $('#ocr-review').value.trim()
          if (!text) throw Error('Kein Text erkannt.')
          layer = createTextElement({
            x: e.x,
            y: e.y,
            width: e.width,
            height: e.height,
            fontSize: Math.max(10, Math.min(80, e.width / 14)),
            fontFamily: 'Inter',
            text,
            align: 'left',
            autoFit: true,
            maxLines: Math.min(100, Math.max(3, 2 * text.split('\n').length)),
          })
        }
        if (abort.signal.aborted || ctx.current() !== e || source !== e.src) return false
        const doc = ctx.history.doc,
          page = ctx.history.page
        const additions = behind ? [behind, layer] : [layer]
        const elements = page.elements.slice()
        const pos = analysis === 'segment' ? elements.indexOf(e) + 1 : elements.length
        elements.splice(pos, 0, ...additions)
        const json = serialize({
          ...doc,
          pages: doc.pages.map((p) => (p === page ? { ...p, elements } : p)),
        })
        if (new Blob([json]).size > projectLimit) throw Error('Projekt größer als 100 MB.')
        parseProject(json)
        ctx.change(() => {
          if (analysis === 'segment') e.visible = false
          page.elements = elements
        })
        ctx.select(layer.id, true)
        return
      }
      status.textContent = 'Modell prüfen und Bild analysieren …'
      file.disabled = kind.disabled = true
      try {
        const img = await decode(source)
        const res = await analyze(modelFile, analysis, img, abort.signal)
        if (abort.signal.aborted) return false
        if (analysis === 'segment') {
          if (!res.mask) throw Error('Kein eindeutiges Motiv erkannt.')
          prepared = separate(img, res.mask)
          result.innerHTML =
            '<label class="check"><input id="rebuild-photo" type="checkbox">Hintergrund als weitere Ebene aus den Randfarben ergänzen</label>'
          result.prepend(prepared)
          status.textContent = 'Vorschau des Motivs. Das Original bleibt als ausgeblendete Ebene im Projekt.'
        } else {
          if (!res.text) throw Error('Kein Text erkannt.')
          result.innerHTML = field(
            'Erkannten Text prüfen',
            '<textarea id="ocr-review" translate="no" maxlength="50000" required></textarea>',
          )
          $('#ocr-review').value = res.text
          status.textContent = 'Prüfe den Text vor der Übernahme als bearbeitbares Textfeld.'
          prepared = true
        }
        submit.textContent = 'Als Ebene übernehmen'
        result.scrollIntoView({ block: 'nearest' })
        return false
      } finally {
        if (!prepared) status.textContent = ''
        file.disabled = kind.disabled = false
      }
    },
  )
  const form = $('#modal form'),
    file = form.elements.modelFile,
    kind = form.elements.analysis,
    submit = form.querySelector('[type=submit]'),
    result = $('#analysis-result'),
    status = $('#analysis-status')
  $('#modal').addEventListener('close', () => abort.abort(), { once: true })
  function update(clear) {
    prepared = null
    if (clear) file.value = ''
    const [name, url] = models[kind.value]
    file.accept = name.endsWith('onnx') ? '.onnx' : '.traineddata'
    $('#model-url').href = url
    $('#model-url').textContent = name + ' ↗'
    status.textContent = ''
    form.querySelector('[role=alert]').hidden = true
    result.replaceChildren()
    submit.disabled = !file.files.length
    submit.textContent = 'Lokal ausführen'
  }
  kind.onchange = () => update(true)
  file.onchange = () => update(false)
  update(true)
}
