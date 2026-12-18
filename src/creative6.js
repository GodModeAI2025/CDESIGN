import { $, esc, field, options, modal, toast } from './ui.js'
import { localize } from './i18n.js'
import { uid, createImageElement, createShapeElement } from './canvix/types.ts'
import { parseProject, serialize, projectLimit, cloneElement, round } from './model.js'
import { canvasOf, urlOf } from './imports.js'
import { decode, raster } from './render.js'
import { luminance } from './business.js'
import { ICONS } from './canvix/assets/icon-pack.ts'

const palettes = [
  ['Küste', '#122c46', '#157783', '#4cc2ac', '#ffbc68', '#fff6db'],
  ['Beere', '#341532', '#89346c', '#ec5871', '#ffac90', '#fff0d9'],
  ['Atelier', '#1d173a', '#5038af', '#9c88fc', '#a8eebc', '#f4f1ff'],
  ['Wald', '#122e28', '#447451', '#b9c97a', '#f4ba86', '#fffde9'],
  ['Erde', '#371e1e', '#914932', '#d0804c', '#e3b57f', '#fff9e6'],
  ['Tusche', '#171824', '#4c4a60', '#868499', '#c4c4d2', '#f6f7fa'],
]
const pairs = [
  ['Playfair Display', 'Inter'],
  ['Bebas Neue', 'Manrope'],
  ['Fraunces', 'DM Sans'],
  ['Archivo', 'Lora'],
  ['Caveat', 'Work Sans'],
  ['Poppins', 'Nunito'],
].filter((pair) => pair.every((f) => __FONTS__.includes(f)))
const devices = {
  phone: ['Smartphone', 196, 394, 9, 9, 178, 376, 28],
  tablet: ['Tablet', 290, 380, 13, 13, 264, 354, 21],
  laptop: ['Laptop', 524, 336, 36, 12, 452, 292, 15],
  browser: ['Browserfenster', 480, 320, 3, 32, 474, 285, 9],
}
const patterns = {
  dots: 'Punkte',
  lines: 'Diagonalen',
  waves: 'Wellen',
  mosaic: 'Mosaik',
  plus: 'Kreuze',
  grid: 'Karos',
}
const toHex = (rgb) => '#' + rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')

// Downsample into a compact histogram. Prefer both frequent colours and colours
// separated from the ones already chosen. Ignore fully transparent backgrounds.
function extract(img) {
  const scale = Math.min(1, 110 / Math.max(img.width, img.height))
  const c = canvasOf(img.width * scale, img.height * scale)
  const g = c.getContext('2d')
  g.drawImage(img, 0, 0, c.width, c.height)
  const pixels = g.getImageData(0, 0, c.width, c.height).data
  const bins = new Map()
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 100) continue
    const id = (pixels[i] >> 5) * 64 + (pixels[i + 1] >> 5) * 8 + (pixels[i + 2] >> 5)
    if (!bins.has(id)) bins.set(id, { n: 0, rgb: [0, 0, 0] })
    const bin = bins.get(id)
    bin.n++
    for (let j = 0; j < 3; j++) bin.rgb[j] += pixels[i + j]
  }
  if (!bins.size) throw Error('Das Bild enthält keine sichtbaren Farben.')
  const pool = [...bins.values()].map(({ n, rgb }) => ({ n, rgb: rgb.map((v) => v / n) }))
  const chosen = []
  while (pool.length && chosen.length < 5) {
    for (const p of pool) {
      const min = chosen.length
        ? Math.min(...chosen.map((t) => t.reduce((d, v, j) => d + (p.rgb[j] - v) ** 2, 0)))
        : 1
      p.score = min * Math.sqrt(p.n)
    }
    pool.sort((a, b) => b.score - a.score)
    chosen.push(pool.shift().rgb)
  }
  const colors = chosen.map(toHex).sort((a, b) => luminance(a) - luminance(b))
  if (luminance(colors[0]) > 0.08) colors.unshift(toHex(chosen[0].map((v) => v * 0.23)))
  if (luminance(colors.at(-1)) < 0.75) colors.push(toHex(chosen[0].map((v) => v * 0.11 + 227)))
  while (colors.length > 5) colors.splice(2, 1)
  return colors
}

function paletteSlots(page) {
  const slots = []
  function collect(obj) {
    if (!obj) return
    for (const key of [
      'color',
      'fill',
      'from',
      'to',
      'stroke',
      'borderColor',
      'textColor',
      'headerFill',
      'headerTextColor',
      'effectColor',
    ]) {
      if (/^#[0-9a-f]{6}$/i.test(obj[key])) slots.push([obj, key])
    }
  }
  collect(page.background)
  for (const item of page.elements) {
    if (item.locked) continue
    collect(item)
    collect(item.fillGradient)
    for (const key of ['runs', 'series', 'cells']) item[key]?.forEach(collect)
  }
  return slots
}

function styled(page, width, colors, pair) {
  const copy = { ...page, background: { ...page.background }, elements: page.elements.map(cloneElement) }
  if (colors) {
    const slots = paletteSlots(copy)
    const byLightness = (a, b) => luminance(a) - luminance(b)
    const sources = [...new Set(slots.map(([item, key]) => item[key].toLowerCase()))].sort(byLightness)
    const palette = [...colors].sort(byLightness)
    const mapping = new Map(
      sources.map((c, i) => {
        const fraction = sources.length === 1 ? luminance(c) : i / (sources.length - 1)
        return [c, palette[Math.round(fraction * (palette.length - 1))]]
      }),
    )
    for (const [item, key] of slots) item[key] = mapping.get(item[key].toLowerCase())
  }
  if (pair)
    for (const item of copy.elements) {
      if (item.locked || !item.fontFamily) continue
      item.fontFamily = pair[item.type === 'text' && (item.bold || item.fontSize > width * 0.05) ? 0 : 1]
      for (const run of item.runs || []) if (run.fontFamily) run.fontFamily = item.fontFamily
    }
  return copy
}

// One page-sized path behind the artwork. Use normalized coordinates so the
// existing editor, project format, undo, SVG and PDF can all handle the layer.
function patternPath(kind, width, height, density) {
  const cell = Math.max(Math.min(width, height) / density, Math.max(width, height) / 28)
  const dx = 100 / Math.ceil(width / cell),
    dy = 100 / Math.ceil(height / cell)
  let d = ''
  for (let row = 0; row * dy < 99.99; row++)
    for (let col = 0; col * dx < 99.99; col++) {
      const x = (t) => round(dx * (col + t)),
        y = (t) => round(dy * (row + t))
      const point = (a, b) => x(a) + ' ' + y(b)
      if (kind === 'dots') {
        const arc = `a${round(dx * 0.14)} ${round(dy * 0.14)} 0 1 0`
        d += `M${point(0.36, 0.5)}${arc} ${round(dx * 0.28)} 0${arc} -${round(dx * 0.28)} 0Z`
      }
      if (kind === 'lines') d += `M${point(0, 0.83)}L${point(0.83, 0)}H${x(1)}L${point(0, 1)}Z`
      if (kind === 'waves')
        d += `M${point(0, 0.43)}C${point(0.3, -0.08)} ${point(0.7, 0.94)} ${point(1, 0.43)}V${y(0.57)}C${point(0.7, 1.08)} ${point(0.3, 0.06)} ${point(0, 0.57)}Z`
      if (kind === 'mosaic') d += `M${point(0, 0)}H${x(1)}V${y(1)}Z`
      if (kind === 'plus')
        d += `M${point(0.43, 0.16)}H${x(0.57)}V${y(0.43)}H${x(0.84)}V${y(0.57)}H${x(0.57)}V${y(0.84)}H${x(0.43)}V${y(0.57)}H${x(0.16)}V${y(0.43)}H${x(0.43)}Z`
      if (kind === 'grid' && (row + col) % 2 === 0) d += `M${point(0, 0)}H${x(1)}V${y(1)}H${x(0)}Z`
    }
  return d
}

async function deviceGroup(doc, kind, color, img) {
  const [name, w, h, x, y, sw, sh, r] = devices[kind]
  const scale = Math.min(doc.width / w, doc.height / h) * 0.76
  const groupId = uid('group')
  const box = (a, b, c, d) => ({
    groupId,
    x: round((doc.width - w * scale) / 2 + a * scale),
    y: round((doc.height - h * scale) / 2 + b * scale),
    width: round(c * scale),
    height: round(d * scale),
  })
  const rect = (a, b, c, d, radius, fill = color) =>
    createShapeElement('rect', {
      ...box(a, b, c, d),
      fill,
      cornerRadius: radius * scale,
      name: localize(name),
    })
  const laptop = kind === 'laptop'
  const layers = [laptop ? rect(24, 0, w - 48, h - 18, r) : rect(0, 0, w, h, r)]
  if (laptop) layers.push(rect(0, h - 20, w, 16, 6, '#9396a6'), rect(212, h - 20, 100, 6, 3, '#696d7c'))
  if (kind === 'browser')
    layers.push(
      ...['#f7817e', '#ffd171', '#6acfaa'].map((c, i) => rect(12 + i * 16, 11, 10, 10, 5, c)),
      rect(78, 9, w - 100, 14, 7, '#e1e4eb'),
    )
  const empty = !img
  if (!img) {
    const c = canvasOf(sw * 2, sh * 2),
      g = c.getContext('2d')
    const gradient = g.createLinearGradient(0, 0, c.width, c.height)
    gradient.addColorStop(0, '#e3dbff')
    gradient.addColorStop(1, '#a8c9ff')
    g.fillStyle = gradient
    g.fillRect(0, 0, c.width, c.height)
    g.translate(sw, sh)
    g.lineWidth = 7
    g.lineCap = 'round'
    g.strokeStyle = '#5543ba'
    g.beginPath()
    g.moveTo(-26, 0)
    g.lineTo(26, 0)
    g.moveTo(0, -26)
    g.lineTo(0, 26)
    g.stroke()
    img = await decode(c.toDataURL())
  }
  layers.push(
    createImageElement(img.src, img.width, img.height, {
      ...box(x, y, sw, sh),
      radius: (kind === 'phone' ? 20 : kind === 'tablet' ? 9 : 3) * scale,
      name: localize('Bildschirm'),
      frame: empty ? 'empty' : 'filled',
      mask: 'none',
    }),
  )
  return layers
}

function tabs(items, key, active) {
  return Object.entries(items)
    .map(
      ([v, t]) =>
        '<button type="button" data-' +
        key +
        '="' +
        v +
        '" aria-pressed="' +
        (v === active) +
        '">' +
        t +
        '</button>',
    )
    .join('')
}
function sample(colors) {
  return (
    '<span class="c6-swatches">' +
    colors.map((c) => '<i title="' + esc(c) + '" style="background:' + c + '"></i>').join('') +
    '</span>'
  )
}
function picker(name, label) {
  return field(label, '<input type="file" name="' + name + '" accept="image/png,image/jpeg,image/webp">')
}
const sections = { styles: 'Stile', icons: 'Symbole', pattern: 'Muster', devices: 'Geräterahmen' }
const normalize = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('-', ' ')
    .replaceAll('ß', 'ss')
const glyphs = ICONS.map((g) => ({ ...g, search: normalize([g.de, g.en, g.id].join(' ')) }))

function markup(doc, photo) {
  const hasText = doc.pages.some((p) => p.elements.some((e) => !e.locked && e.fontFamily))
  const hasBrand = doc.brand?.colors?.length > 1
  const choices = hasBrand ? [['Markenfarben', ...doc.brand.colors], ...palettes] : palettes
  return `
    <div class="c6-tabs" role="group" aria-label="Kreativwerkzeuge">${tabs(sections, 'section', 'styles')}</div>
    <div id="c6-styles" class="c6-pane">
      <div class="c6-side">
        <div class="c6-preview" id="c6-live"></div>
        <div class="c6-row">
          ${field('Anwenden auf', '<select name="scope">' + options(doc.pages.length > 1 ? { page: 'Aktuelle Seite', all: 'Alle Seiten' } : { page: 'Aktuelle Seite' }, 'page') + '</select>')}
          ${field('Änderungen', '<select name="mode">' + options(hasText ? { colors: 'Nur Farben', fonts: 'Nur Schriften', both: 'Farben und Schriften' } : { colors: 'Nur Farben' }, 'colors') + '</select>')}
        </div>
        <p>Die Vorschau zeigt die aktuelle Seite. Gesperrte Ebenen bleiben erhalten.</p>
      </div>
      <div class="c6-side">
        <h3>Farbpalette</h3>
        <div class="c6-presets">${choices.map(([name, ...colors], i) => '<button type="button" data-preset="' + i + '" aria-pressed="' + !i + '">' + sample(colors) + '<span>' + name + '</span></button>').join('')}</div>
        ${picker('photo', 'Farben aus einem Foto übernehmen')}
        ${photo ? '<button type="button" class="soft" id="c6-photo">Ausgewähltes Bild verwenden</button>' : ''}
        <div id="c6-palette" class="c6-row"></div>
        <p>Helle und dunkle Farbtöne werden bei Bedarf ergänzt.</p>
        <label class="check"><input type="checkbox" name="remember">Palette auch als Projektfarben verwenden</label>
        ${hasText ? '<h3>Schriftpaar für Titel und Text</h3><div class="c6-presets">' + pairs.map(([title, text], i) => '<button type="button" data-pair="' + i + '" aria-pressed="' + !i + '" translate="no"><b style="font-family:' + title + '">' + title + '</b><small style="font-family:' + text + '">' + text + '</small></button>').join('') + '</div>' : '<p>Füge eine Textebene ein, um Schriftpaare anzuwenden.</p>'}
      </div>
    </div>
    <div id="c6-icons" hidden>
      <div class="c6-row">
        ${field('Symbol suchen', '<input type="search" autocomplete="off" name="query" placeholder="z. B. Herz, Auto oder Haus">')}
        ${field('Konturfarbe', '<input type="color" name="ink" value="#5534ca">')}
      </div>
      <p class="spread"><span>Zum Einfügen auf ein Symbol klicken.</span><output id="c6-count"></output></p>
      <div id="c6-symbols"></div>
    </div>
    <div id="c6-pattern" hidden class="c6-pane">
      <div class="c6-preview" id="c6-paper"></div>
      <div class="c6-side">
        <div class="c6-presets">
          ${tabs(Object.fromEntries(Object.entries(patterns).map(([key, title]) => [key, '<svg aria-hidden="true" viewBox="0 0 100 100"><path d="' + patternPath(key, 1, 1, 4) + '" fill="currentColor"/></svg>' + title])), 'pattern', 'dots')}
        </div>
        <div class="c6-row">
          ${field('Musterfarbe', '<input type="color" name="patternColor" value="#6040d5">')}
          ${field('Dichte', '<select name="density">' + options({ 6: 'Locker', 10: 'Mittel', 16: 'Dicht' }, 10) + '</select>')}
        </div>
        ${field('Deckkraft', '<input type="range" min="5" max="100" step="5" value="35" name="alpha">')}
        ${field('Anwenden auf', '<select name="patternScope">' + options(doc.pages.length > 1 ? { page: 'Aktuelle Seite', all: 'Alle Seiten' } : { page: 'Aktuelle Seite' }, 'page') + '</select>')}
        <p>Das Muster liegt auf einer eigenen Ebene hinter den anderen Elementen. Vollflächige Bilder können es verdecken.</p>
      </div>
    </div>
    <div id="c6-devices" hidden class="c6-pane">
      <div class="c6-preview" id="c6-screen"></div>
      <div class="c6-side">
        <div class="c6-presets">${tabs(Object.fromEntries(Object.entries(devices).map(([id, [label]]) => [id, label])), 'device', 'phone')}</div>
        ${field('Rahmenfarbe', '<input type="color" name="caseColor" value="#242338">')}
        ${picker('screen', 'Bildschirmfoto auswählen (optional)')}
        ${photo ? '<button type="button" id="c6-use" class="soft">Ausgewähltes Bild verwenden</button>' : ''}
        <button type="button" id="c6-clear" class="outline" hidden>Bild entfernen</button>
        <p>Du kannst später ein Foto auf die Bildschirmfläche ziehen oder es in den Eigenschaften austauschen.</p>
      </div>
    </div>
    <footer id="c6-actions"><button type="button" class="outline" data-act="close">Abbrechen</button><button type="submit" class="primary">Stil anwenden</button></footer>
  `
}

export function creative(ctx) {
  const { doc, page } = ctx.history
  const photo = ctx.chosen().find((e) => e.type === 'image' && e.frame !== 'empty')
  const choices =
    doc.brand?.colors?.length > 1
      ? [doc.brand.colors, ...palettes.map((a) => a.slice(1))]
      : palettes.map((a) => a.slice(1))
  let section = 'styles',
    device = 'phone',
    pattern = 'dots',
    pair = 0,
    colors = [...choices[0]],
    image
  modal('Kreativwerkzeuge', markup(doc, photo), apply, 'wide c6')
  const form = $('#modal form'),
    fields = form.elements,
    alert = form.querySelector('[role=alert]')
  const submit = form.querySelector('[type=submit]')
  const get = (id) => form.querySelector('#c6-' + id)
  const notify = (msg) => {
    alert.hidden = !msg
    alert.textContent = msg || ''
  }
  const valid = () =>
    form.isConnected && $('#modal').open && ctx.history.page === page && ctx.history.doc === doc
  const targetPages = (scope) => (scope === 'all' ? doc.pages : [page])
  const hasRoom = (n) => {
    if (n > 1000) throw Error('Maximal 1.000 Ebenen pro Seite.')
  }
  function applyStyles(p) {
    return styled(
      p,
      doc.width,
      fields.mode.value === 'fonts' ? null : colors,
      fields.mode.value === 'colors' ? null : pairs[pair],
    )
  }
  function layer() {
    return createShapeElement('path', {
      x: 0,
      y: 0,
      width: doc.width,
      height: doc.height,
      fill: fields.patternColor.value,
      pathData: patternPath(pattern, doc.width, doc.height, +fields.density.value),
      name: localize(patterns[pattern]),
      opacity: +fields.alpha.value / 100,
    })
  }
  function preview(id, p, transparent = false) {
    const ratio = Math.min(596 / doc.width, 644 / doc.height)
    get(id).replaceChildren(raster(doc, p, ratio, transparent))
  }
  let revision = 0,
    pending = 0,
    loading = false
  async function refresh() {
    const token = ++revision
    notify()
    submit.disabled = loading
    try {
      if (section === 'styles') {
        preview('live', applyStyles(page))
        mark('pair', fields.mode.value === 'colors' ? null : pair)
        const noText =
          fields.mode.value === 'fonts' &&
          !targetPages(fields.scope.value).some((p) => p.elements.some((e) => !e.locked && e.fontFamily))
        if (noText) {
          submit.disabled = true
          notify('Für diese Auswahl gibt es keine bearbeitbaren Texte.')
        }
      } else if (section === 'pattern') {
        preview('paper', { ...page, elements: [layer(), ...page.elements] })
      } else if (section === 'devices') {
        get('clear').hidden = !image
        const parts = await deviceGroup(doc, device, fields.caseColor.value, image)
        if (token === revision && valid()) preview('screen', { ...page, elements: parts }, true)
      }
    } catch (err) {
      if (token === revision) notify(err.message)
    }
  }
  function mark(key, value) {
    for (const button of form.querySelectorAll('[data-' + key + ']'))
      button.setAttribute('aria-pressed', String(button.dataset[key] === String(value)))
  }
  function showPalette() {
    get('palette').innerHTML = colors
      .map(
        (c, i) =>
          '<input type="color" aria-label="Farbe ' +
          (i + 1) +
          '" data-tone="' +
          i +
          '" title="' +
          c.toUpperCase() +
          '" value="' +
          c +
          '">',
      )
      .join('')
  }
  function pickPalette(arr, id) {
    colors = [...arr]
    mark('preset', id)
    if (fields.mode.value === 'fonts') fields.mode.value = 'both'
    showPalette()
  }
  function setInk() {
    get('symbols').style.color = fields.ink.value
    get('symbols').classList.toggle('c6-dark', luminance(fields.ink.value) > 0.55)
  }
  function symbols() {
    const tokens = normalize(fields.query.value).trim().split(/\s+/)
    const matches = glyphs.filter((g) => tokens.every((t) => g.search.includes(t)))
    get('count').textContent = matches.length + ' / ' + glyphs.length
    setInk()
    get('symbols').innerHTML =
      matches
        .map(
          (
            g,
          ) => `<button type="button" translate="no" data-glyph="${g.id}"><svg aria-hidden="true" viewBox="0 0 100 100">
      <path d="${g.d}" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <span lang="de">${esc(g.de)}</span><span lang="en">${esc(g.en)}</span></button>`,
        )
        .join('') || '<p>Kein Symbol gefunden. Versuche ein anderes Wort.</p>'
    get('symbols').scrollTop = 0
  }
  function insertGlyph(id) {
    const g = glyphs.find((item) => item.id === id)
    const size = Math.min(doc.width, doc.height) * 0.24
    hasRoom(page.elements.length + 1)
    ctx.insert(
      createShapeElement('path', {
        x: (doc.width - size) / 2,
        y: (doc.height - size) / 2,
        width: size,
        height: size,
        fill: 'transparent',
        stroke: fields.ink.value,
        strokeWidth: size * 0.07,
        pathData: g.d,
        name: g[document.documentElement.lang] || g.de,
      }),
    )
    $('#modal').close()
  }
  function switchSection(id) {
    section = id
    mark('section', id)
    for (const k of Object.keys(sections)) get(k).hidden = k !== id
    get('actions').hidden = id === 'icons'
    submit.textContent =
      { styles: 'Stil anwenden', pattern: 'Muster einfügen', devices: 'Geräterahmen einfügen' }[id] || ''
    if (id === 'icons') symbols()
    $('#modal').scrollTop = 0
  }
  form.addEventListener('click', (ev) => {
    const button = ev.target.closest('button')
    if (!button || button.type === 'submit' || button.dataset.act) return
    const d = button.dataset
    try {
      if (d.section) switchSection(d.section)
      if (d.device) {
        device = d.device
        mark('device', device)
      }
      if (d.pattern) {
        pattern = d.pattern
        mark('pattern', pattern)
      }
      if (d.preset) pickPalette(choices[d.preset], d.preset)
      if (d.pair) {
        pair = +d.pair
        if (fields.mode.value === 'colors') fields.mode.value = 'both'
      }
      if (d.glyph) return insertGlyph(d.glyph)
      if (button === get('photo') || button === get('use'))
        return loadPhoto(button === get('photo'), photo.src)
      if (button === get('clear')) {
        pending++
        loading = false
        image = null
        fields.screen.value = ''
      }
      refresh()
    } catch (err) {
      notify(err.message)
    }
  })
  async function loadPhoto(isPalette, source) {
    const token = ++pending
    loading = submit.disabled = true
    try {
      const data = await source
      let img
      if (isPalette) {
        // A palette-only photo should never enter the editor's project image cache.
        img = new Image()
        img.src = data
        await img.decode()
        if (img.width * img.height > 25000000) throw Error()
      } else img = await decode(data)
      if (token !== pending || !valid()) return
      loading = false
      if (isPalette) pickPalette(extract(img))
      else image = img
      refresh()
    } catch {
      if (token !== pending || !valid()) return
      loading = submit.disabled = false
      fields[isPalette ? 'photo' : 'screen'].value = ''
      notify('Bitte wähle ein lesbares Foto mit sichtbaren Farben.')
    }
  }
  form.addEventListener('input', (ev) => {
    const input = ev.target
    if (input === fields.query) return symbols()
    if (input === fields.ink) return setInk()
    if (input.type === 'file') {
      const file = input.files[0]
      if (!file) return
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 20000000) {
        input.value = ''
        return notify('Bitte PNG, JPEG oder WebP mit höchstens 20 MB auswählen.')
      }
      return loadPhoto(input === fields.photo, urlOf(file))
    }
    if (input.dataset.tone) {
      colors[+input.dataset.tone] = input.value
      input.title = input.value.toUpperCase()
      mark('preset')
      if (fields.mode.value === 'fonts') fields.mode.value = 'both'
    }
    refresh()
  })
  async function apply() {
    if (!valid()) throw Error('Bitte öffne die Kreativwerkzeuge erneut.')
    if (section === 'icons' || loading) return false
    const updates = new Map()
    let selected, brand
    if (section === 'styles') {
      for (const p of targetPages(fields.scope.value)) updates.set(p, applyStyles(p))
      if (fields.remember.checked)
        brand = {
          ...(doc.brand || { name: localize('Projektfarben'), font: 'Inter', heading: 'Inter' }),
          colors: [...colors],
        }
    }
    if (section === 'pattern') {
      for (const p of targetPages(fields.patternScope.value)) {
        const e = layer()
        hasRoom(p.elements.length + 1)
        updates.set(p, { ...p, elements: [e, ...p.elements] })
        if (p === page) selected = e.id
      }
    }
    if (section === 'devices') {
      const parts = await deviceGroup(doc, device, fields.caseColor.value, image)
      if (!valid()) return false
      hasRoom(page.elements.length + parts.length)
      updates.set(page, { ...page, elements: [...page.elements, ...parts] })
      selected = parts.at(-1).id
    }
    const next = { ...doc, pages: doc.pages.map((p) => updates.get(p) || p) }
    if (brand) next.brand = brand
    const json = serialize(next)
    if (new Blob([json]).size > projectLimit) throw Error('Projekt größer als 100 MB.')
    parseProject(json)
    if (section === 'styles' && json === serialize(doc))
      throw Error('Dieser Stil ist bereits aktiv. Wähle andere Farben oder Schriften.')
    ctx.change(() => {
      for (const [p, updated] of updates) Object.assign(p, updated)
      if (brand) doc.brand = brand
    })
    if (selected) ctx.select(selected)
    if (section === 'devices' && !image)
      toast('Ziehe ein Foto auf den Bildschirm oder wähle „Bild auswählen“.')
  }
  showPalette()
  refresh()
}
