import { english } from './i18n.js'
import { $, $$, esc, icon, button, color, slider, small } from './ui.js'
import { categories, library, instantiate, newSculpture, originals } from './designs.js'
import { GRAPHICS, STICKER_GROUPS } from './canvix/editor-utils.ts'
import { forms, sculpture } from './sculpture.js'
import { raster } from './render.js'
import { types } from './model.js'

export const tools = {
  templates: ['Vorlagen', 'LayoutTemplate'],
  elements: ['Elemente', 'Shapes'],
  text: ['Text', 'Type'],
  image: ['Bilder', 'ImageIcon'],
  models: ['3D-Objekte', 'Box'],
  draw: ['Zeichnen', 'PenTool'],
  business: ['Business', 'BriefcaseBusiness'],
  motion: ['Medien', 'Film'],
  assist: ['KI-Studio', 'Sparkles'],
}
export const brushes = { size: 12, color: '#623bea' }
const shapes = {
  rect: 'Square',
  ellipse: 'Circle',
  star: 'Star',
  triangle: 'Triangle',
  polygon: 'Hexagon',
  line: 'Minus',
  arrow: 'ArrowUpRight',
}
let category = 'all',
  query = '',
  tool = 'templates',
  active = ''
let style = '',
  shape = '',
  aspect = 0
export function setTemplateSize(w, h) {
  if (aspect === w / h) return
  aspect = w / h
  if (shape === 'match' && $('#gallery')) filter()
}
function styleMatch(t) {
  if (!style) return true
  const els = t.pages[0].elements
  if (style === 'series') return t.pages.length > 1
  if (style === 'type') return els.some((e) => e.type === 'text' && e.fontSize >= t.width * 0.1)
  if (style === 'minimal') return els.length <= 7
  if (style === 'serif')
    return els.some((e) =>
      /serif|garamond|bodoni|playfair|lora|prata|merriweather|fraunces|marcellus/i.test(e.fontFamily),
    )
  const bg = t.pages[0].background
  const c = bg.color || bg.from
  if (!/^#[a-f0-9]{6}$/i.test(c)) return false
  const l = [0.213, 0.715, 0.072].reduce((n, k, i) => n + k * parseInt(c.slice(i * 2 + 1, i * 2 + 3), 16), 0)
  return style === 'dark' ? l < 116 : l >= 180
}
function sizeMatch(t) {
  const ratio = t.width / t.height
  return (
    !shape ||
    (shape === 'match'
      ? Math.abs(ratio - aspect) < 0.04
      : shape === 'portrait'
        ? ratio < 1
        : shape === 'landscape'
          ? ratio > 1
          : ratio === 1)
  )
}
let observer
const previews = new Map()
function renderThumb(node) {
  const t = library[Number(node.dataset.index)]
  let src = previews.get(t.slug)
  if (!src) {
    const doc = instantiate(t)
    src = raster(doc, doc.pages[0], Math.min(320 / doc.width, 420 / doc.height))
    previews.set(t.slug, src)
    if (previews.size > 50) previews.delete(previews.keys().next().value)
  }
  node.appendChild(src)
}

export function refreshGallery(slug) {
  if (slug !== undefined) active = slug
  for (const node of $$('#gallery .tile')) node.classList.toggle('active', node.dataset.slug === active)
}
export function filter(cat = category, search = query) {
  category = cat
  query = search
  const filter = $('.filters')
  if (!filter) return
  const primary = ['all', 'print', 'social']
  filter.innerHTML =
    primary
      .map((k) =>
        button('filter:' + k, null, k === 'social' ? 'Social' : categories[k], category === k ? 'on' : ''),
      )
      .join('') +
    button('categories', 'SlidersHorizontal', 'Alle Kategorien', primary.includes(category) ? '' : 'on')
  const gallery = $('#gallery')
  const hits = library
    .map((t, i) => [t, i])
    .filter(
      ([t]) =>
        (cat === 'all' || cat === t.category) &&
        styleMatch(t) &&
        sizeMatch(t) &&
        (t.name + ' ' + t.slug + ' ' + categories[t.category] + ' ' + english(categories[t.category]))
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase()),
    )
  $('#count').textContent = hits.length
  gallery.innerHTML =
    hits
      .map(
        ([t, i]) =>
          `<button class="tile" data-slug="${t.slug}" data-act="template:${i}" title="${esc(t.name)} · ${t.width} × ${t.height}"><span class="art" style="--ratio:${t.width}/${t.height}" data-index="${i}"></span><span class="truncate">${esc(i < originals.length ? t.name.split(' – ')[0] : t.name)}</span></button>`,
      )
      .join('') ||
    '<p class="empty">Keine passende Vorlage. Versuche einen anderen Suchbegriff oder Filter.</p>'
  gallery.scrollTop = 0
  observer?.disconnect()
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.target.isConnected) continue
        if (entry.isIntersecting) renderThumb(entry.target)
        else entry.target.replaceChildren()
      }
    },
    { root: gallery, rootMargin: '140px' },
  )
  $$('#gallery .art').forEach((n) => observer.observe(n))
  refreshGallery()
}
export function nav() {
  $('nav').innerHTML =
    Object.entries(tools)
      .map(([k, [label, ic]]) =>
        button(
          'tool:' + k,
          ic,
          label,
          tool === k && !$('#tools').hidden && (!small() || $('#tools').classList.contains('open'))
            ? 'on'
            : '',
          true,
        ),
      )
      .join('') +
    button('properties', 'Layers', 'Ebenen', 'drawer', true) +
    button('help', 'CircleHelp', 'Hilfe', '', true)
}
export function toolPanel(key = tool) {
  tool = key
  nav()
  const aside = $('#tools')
  observer?.disconnect()
  aside.innerHTML = `<div class="spread"><h2>${tools[key][0]}${key === 'templates' ? '<span class="count" id="count"></span>' : ''}</h2>${button('collapse', small() ? 'X' : 'PanelLeftClose', 'Werkzeuge schließen')}</div><div id="library"></div>`
  const body = $('#library')
  if (key === 'templates') {
    body.innerHTML = `<div class="pad" style="padding-bottom:13px"><label class="search">${icon('Search')}<input type="search" placeholder="Vorlagen suchen" aria-label="Vorlagen suchen" value="${esc(query)}"></label><div class="filters"></div><div class="filter-six">
<select id="template-style" aria-label="Gestaltungsstil"><option value="">Alle Stile</option><option value="minimal">Minimalistisch</option><option value="serif">Serifen</option><option value="type">Große Schrift</option><option value="dark">Dunkel</option><option value="light">Hell</option><option value="series">Mehrseitig</option></select>
<select id="template-shape" aria-label="Seitenformat"><option value="">Alle Formate</option><option value="match">Wie Projekt</option><option value="portrait">Hochformat</option><option value="landscape">Querformat</option><option value="square">Quadratisch</option></select></div><label class="check append-option"><input id="append-template" type="checkbox">Als neue Seite einfügen</label></div><div class="grid scroll" id="gallery"></div>`
    const styles = $('#template-style'),
      shapes = $('#template-shape')
    styles.value = style
    shapes.value = shape
    styles.onchange = shapes.onchange = () => {
      style = styles.value
      shape = shapes.value
      filter()
    }
    $('.search input').oninput = (e) => filter(category, e.target.value)
    filter()
    return
  }
  const tile = (key, label, html) =>
    `<button class="tool-item" data-act="${key}" aria-label="${esc(label)}" title="${esc(label)}">${html}</button>`
  const actions = (items) =>
    items
      .map(([action, ic, title]) => button('studio:' + action, ic, title, 'outline studio-action', true))
      .join('')
  const more = (action, title, ic = 'Plus') =>
    button('pro:' + action, ic, title, 'outline studio-action', true)
  const list = {
    business: () =>
      more('projects', 'Meine Projekte', 'FolderOpen') +
      more('team', 'Team & Kommentare', 'Group') +
      more('qr', 'QR-Code erstellen', 'Scan') +
      '<h3>Daten einfügen</h3>' +
      actions([
        ['table', 'Table2', 'Tabelle'],
        ['chart', 'ChartColumn', 'Diagramm'],
      ]) +
      '<h3>Vorlagen & Marke</h3>' +
      actions([
        ['brand', 'Palette', 'Marken verwalten'],
        ['series', 'FileSpreadsheet', 'Serie aus CSV'],
        ['versions', 'History', 'Versionen & Vorlagen'],
      ]) +
      more('creative', 'Kreativwerkzeuge', 'Palette') +
      more('kits', 'Markenpakete', 'Palette') +
      more('plugins', 'Erweiterungen', 'PanelsTopLeft') +
      '<h3>Layout</h3>' +
      actions([
        ['layout', 'Ruler', 'Raster & Hilfslinien'],
        ['check', 'ClipboardCheck', 'Designcheck'],
      ]),
    motion: () =>
      button('studio:media', 'Upload', 'Video oder Audio', 'primary', true) +
      more('timeline', 'Zeitleiste & Musik', 'Music') +
      more('voice', 'Sprachaufnahme', 'PlayCircle') +
      more('present', 'Referentenansicht', 'NotebookPen') +
      more('assets', 'Medienbibliothek', 'ImageIcon') +
      '<p>Füge eine Datei von deinem Gerät hinzu. Wähle eine Ebene, um Start, Ende und Lautstärke einzustellen.</p><h3>Bewegung</h3>' +
      actions([
        ['auto', 'WandSparkles', 'Seite animieren'],
        ['timing', 'Clock', 'Dauer & Übergang'],
        ['notes', 'NotebookPen', 'Sprechnotizen'],
        ['play', 'PlayCircle', 'Alles abspielen'],
        ['clear', 'X', 'Animationen entfernen'],
      ]) +
      '<p>Unter „Exportieren“ kannst du deine Seiten als Film mit Ton herunterladen.</p>',
    assist: () =>
      button('studio:ai', 'Sparkles', 'Design entwerfen', 'primary', true) +
      '<p>Ein Titel reicht. Der Entwurf funktioniert auch ohne KI. Für KI brauchst du ein Modell in deinem Browser oder deinen eigenen Gemini-API-Schlüssel. <a href="#ki-hinweise">KI-Hinweise lesen</a></p>' +
      more('aiSettings', 'KI einrichten', 'SlidersHorizontal') +
      more('editAI', 'Design bearbeiten', 'WandSparkles') +
      more('translate', 'Design übersetzen', 'Type') +
      more('generate', 'Bild, Grafik oder Video', 'Sparkles') +
      more('onDevice', 'Lokale Bildmodelle', 'ImageIcon') +
      more('vision', 'Apple Vision · Mac', 'ImageIcon') +
      '<h3>Entwürfe</h3>' +
      actions([
        ['draft', 'FileJson', 'OpenTempl & MCP'],
        ['check', 'ClipboardCheck', 'Designcheck'],
        ['versions', 'History', 'Versionen & Vorlagen'],
      ]),
    elements: () =>
      more('creative', 'Kreativwerkzeuge', 'Palette') +
      more('frame', 'Bildrahmen einfügen', 'ImageIcon') +
      more('path', 'Bézierpfad zeichnen', 'PenTool') +
      more('qr', 'QR-Code erstellen', 'Scan') +
      `<h3>Formen</h3><div class="grid three">${Object.entries(shapes)
        .map(([k, ic]) => tile('add:' + k, types[k] || 'Pfeil', icon(ic)))
        .join('')}</div>
      <h3>Grafiken</h3><div class="grid three">${GRAPHICS.map((g, i) => tile('graphic:' + i, g.name, `<svg viewBox="0 0 100 100"><path d="${g.path}" fill="currentColor"/></svg>`)).join('')}</div>
      <h3>Sticker</h3><div class="grid three">${STICKER_GROUPS.flatMap((g) => g.emojis)
        .map((e) => tile('emoji:' + e, e, `<span style="font-size:26px">${e}</span>`))
        .join('')}</div>`,
    text: () =>
      button('add:text', 'Plus', 'Text hinzufügen', 'primary', true) +
      more('fonts', 'Eigene Schriften', 'Type') +
      more('find', 'Suchen & Ersetzen', 'Search') +
      '<h3>Schriftstile</h3>' +
      ['Titel', 'Untertitel', 'Fließtext', 'Editorial', 'Notiz', 'Poster', 'Code']
        .map(
          (t, i) =>
            `<button data-act="text:${i}" class="tool-item" style="font-family:${textStyles[i][0]};font-weight:${textStyles[i][2] ? 700 : 400};font-size:${[33, 23, 16, 30, 34, 32, 19][i]}px">${t}</button>`,
        )
        .join(''),
    image: () =>
      button('image', 'Upload', 'Bild einfügen', 'primary', true) +
      more('frame', 'Bildrahmen einfügen', 'Square') +
      more('assets', 'Medienbibliothek', 'FolderOpen') +
      more('retouch', 'Retusche & Zweiton', 'PenTool') +
      more('photo', 'Fotowerkzeuge', 'ImageIcon') +
      '<h3>Freistellen & Text erkennen</h3>' +
      more('onDevice', 'Lokale Bildmodelle', 'Sparkles') +
      more('vision', 'Apple Vision · Mac', 'ImageIcon') +
      '<p>Ziehe ein Bild auf die Seite oder füge es aus der Zwischenablage ein.</p><p class="muted">PNG, JPEG, WebP, GIF oder SVG · bis 20 MB. Der Import läuft lokal. In einer aktiven Teamsitzung teilst du auch das Originalbild.</p>',
    models: () =>
      '<div class="grid">' +
      Object.entries(forms)
        .map(([kind, label]) => tile('model:' + kind, label, `<span data-model="${kind}"></span>${label}`))
        .join('') +
      '</div><p>Wähle ein Objekt aus, um es zu drehen und seine Farben oder Oberfläche zu ändern.</p>',
    draw: () =>
      `<h3>Stiftfarbe</h3>${color('brush', brushes.color)}${slider('brushSize', brushes.size, 'Strichstärke', 1, 120, 1, ' px')}${button('pen', 'PenTool', 'Zeichnen starten', 'primary', true)}<p>Zeichne mit der Maus oder dem Finger. Jeder Strich wird als eigene Ebene angelegt.</p>`,
  }
  body.innerHTML = '<div class="scroll stack">' + list[key]() + '</div>'
  for (const node of $$('[data-model]')) {
    const canvas = sculpture(newSculpture(node.dataset.model, 200), 1)
    const preview = document.createElement('canvas')
    preview.width = preview.height = 200
    preview.getContext('2d').drawImage(canvas, 0, 0)
    node.append(preview)
  }
}
export const textStyles = [
  ['Inter', 0.14, true],
  ['Manrope', 0.085, true],
  ['Inter', 0.045, false],
  ['Playfair Display', 0.115, false],
  ['Caveat', 0.13, true],
  ['Anton', 0.15, false],
  ['DM Mono', 0.06, false],
]
