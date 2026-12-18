import {
  setProjectColors,
  $,
  esc,
  icon,
  button,
  field,
  color,
  slider,
  numeric,
  options,
  swatches,
  segment,
} from './ui.js'
import { types, layerName, formats, blends } from './model.js'
import { forms, palettes, sculpture } from './sculpture.js'
import { IMAGE_FILTER_PRESETS } from './canvix/image-filters.ts'
import { nodeFor } from './render.js'
import { textLayout } from './text-layout.js'

const block = (html) => '<div class="block">' + html + '</div>'
const toggle = (e, key, ic, label) => button('toggle:' + key, ic, label, e[key] ? 'on' : '')
const picker = (key, values, selected) => `<select data-prop="${key}">${options(values, selected)}</select>`
function weights(e) {
  const current = e.fontWeight || (e.bold ? 700 : 400)
  const values = { 400: '400', 700: '700', [current]: String(current) }
  for (const face of document.fonts) {
    if (face.family.replace(/["']/g, '') !== e.fontFamily) continue
    const [min, max] = face.weight.split(' ').map(Number)
    if (!max) continue
    for (let n = 100; n <= 900; n += 100) if (n >= min && n <= max) values[n] = String(n)
  }
  return picker('fontWeight', values, current)
}
export function refreshTextOptions(e) {
  const status = $('#fit-info')
  if (!status || !e || e.type !== 'text') return
  const fit = $('#inspector [data-act="toggle:autoFit"]')
  const list = $('#inspector [data-prop=listStyle]')
  const direction = $('#inspector [data-prop=direction]')
  const justify = $('#inspector [data-act="align:justify"]')
  fit.disabled = list.disabled = direction.disabled = justify.disabled = !!e.curve
  fit.setAttribute('aria-pressed', String(!!e.autoFit))
  status.removeAttribute('data-size')
  status.removeAttribute('data-lines')
  if (e.curve) {
    status.textContent =
      'Stelle „Schrift biegen“ für Listen, Einpassen, Blocksatz und Schreibrichtung auf 0° zurück.'
    return
  }
  const notes = []
  if (e.listStyle && e.listStyle !== 'none') notes.push('Jeder Absatz beginnt einen neuen Listenpunkt.')
  if (e.autoFit) {
    const layout = textLayout(e)
    status.dataset.size = layout.fontSize
    status.dataset.lines = layout.rows.length
    notes.push(
      'Aktuell ' +
        layout.fontSize.toLocaleString('de-DE') +
        ' px von ' +
        e.fontSize.toLocaleString('de-DE') +
        ' px · ' +
        layout.rows.length +
        (layout.rows.length === 1 ? ' Zeile.' : ' Zeilen.'),
    )
    if (layout.extraBreaks)
      notes.push('Mehr Absätze als erlaubte Zeilen. Entferne Umbrüche oder erhöhe das Zeilenlimit.')
    if (layout.overflow)
      notes.push('Text passt auch bei 1 px nicht. Vergrößere das Feld oder kürze den Text.')
    else if (layout.fontSize < 10)
      notes.push('Sehr kleine Schrift. Vergrößere das Feld für bessere Lesbarkeit.')
  }
  if (!notes.length) notes.push('Beim Einpassen bleibt die eingestellte Schriftgröße die Obergrenze.')
  status.textContent = notes.join(' ')
}

function fillPanel(bg, e) {
  const gradient = bg ? bg.type === 'gradient' && bg : e.fillGradient
  const key = bg ? 'background' : 'fill',
    value = bg ? bg.color : e.fill
  let content = `<h3>${bg ? 'Hintergrund' : 'Füllung'}</h3>${segment('paint', { solid: 'Farbe', gradient: 'Verlauf' }, gradient ? 'gradient' : 'solid')}`
  if (gradient) {
    content +=
      '<div class="row">' +
      color('from', gradient.from, 'Startfarbe') +
      color('to', gradient.to, 'Endfarbe') +
      '</div>'
    if (!bg) content += segment('gradient', { linear: 'Linear', radial: 'Radial' }, gradient.type)
    if (gradient.type !== 'radial') content += slider('angle', gradient.angle, 'Winkel', 0, 360, 1, '°')
  } else {
    content += color(key, value) + swatches(key, value)
  }
  return block(content)
}

function elementControls(e, list) {
  const idx = list.indexOf(e)
  const title = e.type === 'sculpture' ? '3D · ' + forms[e.kind] : types[e.type]
  let html =
    block(`<div class="spread"><h2>${title}</h2>${button('layername', 'Pencil', 'Ebene umbenennen')}${button('deselect', 'X', 'Zurück zur Seite')}</div>
  <div class="spread">${button('up', 'ArrowUp', 'Nach vorne', '', false, e.locked || idx === list.length - 1)}${button('down', 'ArrowDown', 'Nach hinten', '', false, e.locked || !idx)}
  ${button('duplicate', 'Copy', 'Duplizieren')}${button('lock:' + e.id, e.locked ? 'Lock' : 'LockOpen', e.locked ? 'Entsperren' : 'Sperren')}${button('remove', 'Trash2', 'Element löschen', 'danger', false, e.locked)}</div>`)
  if (e.locked) return html + block(button('lock:' + e.id, 'LockOpen', 'Ebene entsperren', 'soft', true))
  if (e.qr) html += block(button('pro:editQr', 'Scan', 'QR-Code bearbeiten', 'primary', true))
  if (e.svg) html += block(button('pro:editSvg', 'Palette', 'SVG-Farben ändern', 'primary', true))
  if (e.frame)
    html += block(
      button(
        'pro:fillFrame',
        'ImageIcon',
        e.frame === 'empty' ? 'Bild auswählen' : 'Bild austauschen',
        'primary',
        true,
      ),
    )
  if (e.type === 'audio' || e.type === 'video') {
    html += block(
      button('studio:trim', 'Film', 'Schnitt & Ton', 'outline', true) +
        button('studio:play', 'Play', 'Abspielen', 'soft', true),
    )
    if (e.type === 'audio') return html
  }
  if (['table', 'chart'].includes(e.type))
    html += block(
      button('studio:data', 'Pencil', 'Daten bearbeiten', 'soft', true) +
        numeric('fontSize', e.fontSize, 'Schriftgröße', 1, 4000) +
        color('textColor', e.textColor, 'Textfarbe'),
    )
  if (e.type === 'text' || e.type === 'image')
    html += block(
      button(
        'studio:field',
        'ListPlus',
        e.fieldName ? 'Feld · ' + e.fieldName : 'Vorlagenfeld einrichten',
        'outline',
        true,
      ),
    )
  html += block(
    '<div class="row">' +
      button('studio:animate', 'Play', 'Animation', 'outline', true) +
      (!['chart', 'table'].includes(e.type) ? button('studio:shadow', null, 'Schatten', 'outline') : '') +
      '</div>',
  )
  if (e.type === 'sculpture') {
    html +=
      block(`<div class="row">${field('Form', picker('kind', forms, e.kind))}${field('Oberfläche', picker('finish', { Rillen: 'Rillen', Glanz: 'Glanz', Satin: 'Satin' }, e.finish))}</div>
    <h3>Farbwelt</h3><div class="grid">${Object.entries(palettes)
      .map(
        ([k, colors]) =>
          `<button data-act="palette:${k}" class="${e.palette === k ? 'on' : ''}" style="font-size:12px;flex-direction:column;gap:4px"><span style="background:linear-gradient(110deg,${colors.join(',')});height:18px;border-radius:6px;width:100%"></span>${k}</button>`,
      )
      .join('')}</div>
    <h3>3D-Drehung</h3>${['tilt', 'turn', 'roll'].map((k, i) => slider(k, e[k], ['Neigung', 'Drehung', 'Rolle'][i], -180, 180, 1, '°')).join('')}`)
  }
  if (e.type === 'text') {
    html +=
      block(`<textarea dir="${e.direction || 'ltr'}" data-prop="text" aria-label="Text bearbeiten" maxlength="50000">${esc(e.text)}</textarea>
    ${field('Schriftart', picker('fontFamily', Object.fromEntries([...__FONTS__, ...(activeFonts || []).map((f) => f.family)].map((f) => [f, f])), e.fontFamily))}
    <div class="row">${field('Schriftstärke', weights(e))}${field('Schreibrichtung', picker('direction', { ltr: 'Links nach rechts', rtl: 'Rechts nach links' }, e.direction || 'ltr'))}</div>
    <div class="row">${numeric('fontSize', e.fontSize, 'Größe', 1, 4000)}${numeric('lineHeight', e.lineHeight, 'Zeilenhöhe', 0.1, 10, 0.05)}${numeric('letterSpacing', e.letterSpacing, 'Abstand', -200, 500)}</div>
    <div class="spread">${toggle(e, 'bold', 'Bold', 'Fett')}${toggle(e, 'italic', 'Italic', 'Kursiv')}${toggle(e, 'underline', 'Underline', 'Unterstrichen')}${toggle(e, 'strike', 'Strikethrough', 'Durchgestrichen')}${button('toggle:uppercase', null, 'AA', e.uppercase ? 'on' : '')}</div>
    <small id="style-hint" hidden class="action-hint"></small><div class="segment">${['left', 'center', 'right', 'justify'].map((a, i) => button('align:' + a, ['AlignLeft', 'AlignCenter', 'AlignRight', null][i], ['Linksbündig', 'Zentriert', 'Rechtsbündig', 'Blocksatz'][i], a === e.align ? 'on' : '')).join('')}</div>`)
  }
  if (e.type === 'text') {
    html += block(
      field(
        'Liste',
        picker(
          'listStyle',
          { none: 'Ohne Liste', bullet: '• Aufzählung', number: '1. Nummerierung' },
          e.listStyle || 'none',
        ),
      ) +
        button(
          'toggle:autoFit',
          null,
          e.autoFit ? 'Einpassen ausschalten' : 'Automatisch einpassen',
          e.autoFit ? 'soft' : 'outline',
        ) +
        (e.autoFit ? numeric('maxLines', e.maxLines ?? 1, 'Maximale Zeilen', 1, 100, 1) : '') +
        '<small id="fit-info" class="action-hint" aria-live="polite"></small>',
    )
    html += block(
      field(
        'Texteffekt',
        picker(
          'effect',
          { none: 'Ohne', outline: 'Kontur', hollow: 'Hohl', neon: 'Neon' },
          e.effect || 'none',
        ),
      ) +
        (e.effect ? color('effectColor', e.effectColor || '#6841e8', 'Effektfarbe') : '') +
        slider('curve', e.curve || 0, 'Schrift biegen', -180, 180, 1, '°') +
        '<small class="action-hint" id="curve-hint" hidden>Zum Biegen zuerst unter „Textstellen formatieren“ die Einzelformate entfernen.</small>',
    )
  }
  if (e.type === 'image') {
    html += block(
      '<h3>Zuschnitt & Maske</h3>' +
        (e.frame !== 'empty' && e.visible && !e.qr
          ? button('crop', 'Crop', 'Bild zuschneiden', 'soft', true)
          : '') +
        field(
          'Maske',
          picker(
            'mask',
            {
              none: 'Keine',
              circle: 'Ellipse',
              arch: 'Bogen',
              triangle: 'Dreieck',
              diamond: 'Raute',
              hexagon: 'Sechseck',
              heart: 'Herz',
              star: 'Stern',
              blob: 'Organisch',
            },
            e.mask || 'none',
          ),
        ) +
        slider('cropZoom', e.cropZoom || 1, 'Ausschnitt', 1, 6, 0.05, '×') +
        slider('cropX', e.cropX ?? 50, 'Horizontal', 0, 100, 1, '%') +
        slider('cropY', e.cropY ?? 50, 'Vertikal', 0, 100, 1, '%') +
        '<small class="action-hint">Vergrößere den Ausschnitt, um das Bild im Rahmen zu verschieben.</small>' +
        slider('cutout', e.cutout || 0, 'Hintergrund entfernen', 0, 100) +
        '<p class="muted">0 behält das Original. Für gleichmäßige Hintergründe die Farbtoleranz erhöhen.</p>',
    )
    html += block(
      field(
        'Filter',
        picker(
          'filter',
          Object.fromEntries(
            IMAGE_FILTER_PRESETS.map((f, i) => [
              f.id,
              ['Original', 'Schwarzweiß', 'Warm', 'Kühl', 'Vintage', 'Weichzeichnen', 'Schärfen', 'Vignette'][
                i
              ],
            ]),
          ),
          e.filter || 'none',
        ),
      ) +
        slider('brightness', e.brightness, 'Helligkeit', -100, 100) +
        slider('contrast', e.contrast, 'Kontrast', -100, 100) +
        slider('saturation', e.saturation, 'Sättigung', -100, 100) +
        slider('radius', e.radius, 'Rundung', 0, Math.ceil(Math.min(e.width, e.height) / 2)) +
        '<div class="row">' +
        toggle(e, 'flipH', 'FlipHorizontal2', 'Horizontal spiegeln') +
        toggle(e, 'flipV', 'FlipVertical2', 'Vertikal spiegeln') +
        '</div>',
    )
  }
  if (e.type === 'chart' || e.type === 'table') html += block('<h3>Hintergrund</h3>' + color('fill', e.fill))
  else if (e.type === 'text' && e.effect === 'hollow')
    html += block(
      '<small class="action-hint">Bei Hohlschrift bestimmt die Effektfarbe die Kontur. Wähle „Ohne“, um die Füllung zu ändern.</small>',
    )
  else if (e.fill && !['sculpture', 'video'].includes(e.type)) html += fillPanel(null, e)
  if (e.type === 'rect')
    html += block(
      slider('cornerRadius', e.cornerRadius, 'Rundung', 0, Math.ceil(Math.min(e.width, e.height) / 2)),
    )
  if (e.type === 'star')
    html += block(
      slider('numPoints', e.numPoints ?? 5, 'Zacken', 3, 16) +
        slider('innerRatio', e.innerRatio ?? 0.55, 'Innenradius', 0.15, 0.85, 0.01),
    )
  if (e.type === 'polygon') html += block(slider('sides', e.sides ?? 6, 'Seiten', 3, 12))
  if (e.stroke && !['sculpture', 'video'].includes(e.type)) {
    const isLine = ['line', 'stroke'].includes(e.type)
    html +=
      block(`<h3>${isLine ? 'Linie' : 'Kontur'}</h3>${color('stroke', e.stroke, 'Konturfarbe')}${slider('strokeWidth', e.strokeWidth, 'Stärke', isLine ? 1 : 0, 100)}
    ${e.type === 'line' ? '<div class="row">' + ['dashed', 'arrowStart', 'arrowEnd'].map((k, i) => button('toggle:' + k, null, ['Gestrichelt', '←', '→'][i], e[k] ? 'on' : '')).join('') + '</div>' : ''}`)
  }
  const axes = [
    'HorizontalJustifyStart',
    'HorizontalJustifyCenter',
    'HorizontalJustifyEnd',
    'VerticalJustifyStart',
    'VerticalJustifyCenter',
    'VerticalJustifyEnd',
  ]
  html +=
    block(`<h3>Position & Größe</h3><div class="grid">${numeric('x', e.x, 'X')}${numeric('y', e.y, 'Y')}${numeric('width', e.width, 'Breite', e.type === 'line' ? 0 : 1)}${numeric('height', e.height, 'Höhe', e.type === 'line' ? 0 : 1)}</div>
  <div class="row wrap">${axes.map((s, i) => button('pos:' + i, 'Align' + s, ['Links', 'Horizontal zentrieren', 'Rechts', 'Oben', 'Vertikal zentrieren', 'Unten'][i])).join('')}</div>
  ${numeric('rotation', e.rotation, 'Drehwinkel (°)', -3600, 3600)}${slider('opacity', Math.round(e.opacity * 100), 'Deckkraft', 0, 100, 1, ' %')}`)
  return html
}

function layerMark(e) {
  if (e.type === 'audio' || e.type === 'video') return icon(e.type === 'audio' ? 'Music' : 'Film')
  if (e.type === 'chart' || e.type === 'table') return icon(e.type === 'chart' ? 'ChartColumn' : 'Table2')
  if (e.type === 'text') return icon('Type')
  if (e.type === 'sticker') return esc(e.char)
  if (e.type === 'sculpture')
    return '<img alt="" src="' + sculpture(e, 52 / Math.max(e.width, e.height)).toDataURL() + '">'
  if (e.type === 'image') return icon('ImageIcon')
  if (e.type === 'line' || e.type === 'stroke') return icon(e.type === 'line' ? 'Minus' : 'PenTool')
  const node = nodeFor({ ...e, x: 0, y: 0, rotation: 0, opacity: 1 }, 0.1)
  const canvas = node.toCanvas({
    x: 0,
    y: 0,
    width: e.width,
    height: e.height,
    pixelRatio: 46 / Math.max(1, e.width, e.height),
  })
  node.destroy()
  return '<img alt="" style="padding:4px" src="' + canvas.toDataURL() + '">'
}
function batch(items) {
  const grouped = items[0].groupId && items.every((t) => t.groupId === items[0].groupId)
  const frozen = items.some((t) => t.locked)
  let html =
    '<div class="spread"><h2>' +
    items.length +
    ' Ebenen</h2>' +
    button('deselect', 'X', 'Zurück zur Seite') +
    '</div>' +
    button(
      grouped ? 'ungroup' : 'group',
      grouped ? 'Ungroup' : 'Group',
      grouped ? 'Gruppe auflösen' : 'Gruppieren',
      'soft',
      true,
      frozen,
    ) +
    '<div class="row">' +
    button('duplicate', 'Copy', 'Duplizieren', 'outline', true) +
    button('remove', 'Trash2', 'Löschen', 'danger', true, frozen) +
    '</div>'
  if (!frozen && grouped && items.filter((e) => e.frame).length === 1)
    html += button(
      'pro:fillFrame',
      'ImageIcon',
      items.some((e) => e.frame === 'empty') ? 'Bild auswählen' : 'Bild austauschen',
      'primary',
      true,
    )
  if (!frozen && !items.some((e) => !e.visible || e.type === 'audio')) {
    html +=
      button('arrange', 'PanelsTopLeft', 'Als Raster anordnen', 'outline', true) +
      '<h3>Ausrichten</h3><div class="row wrap">' +
      [
        'HorizontalJustifyStart',
        'HorizontalJustifyCenter',
        'HorizontalJustifyEnd',
        'VerticalJustifyStart',
        'VerticalJustifyCenter',
        'VerticalJustifyEnd',
      ]
        .map((suffix, i) =>
          button(
            'alignMany:' + i,
            'Align' + suffix,
            ['Links', 'Horizontal zentrieren', 'Rechts', 'Oben', 'Vertikal zentrieren', 'Unten'][i],
          ),
        )
        .join('') +
      '</div>'
    if (items.length > 2)
      html +=
        '<h3>Abstände verteilen</h3><div class="row">' +
        button('alignMany:6', null, 'Horizontal', 'outline') +
        button('alignMany:7', null, 'Vertikal', 'outline') +
        '</div>'
  }
  if (
    !frozen &&
    items.every((e) => ['rect', 'ellipse', 'triangle', 'polygon', 'star', 'path'].includes(e.type))
  )
    html += button('pro:boolean', null, 'Formen kombinieren', 'soft')
  return block(html)
}
let activeFonts
export function inspector(history, selected, items = []) {
  const { doc, page } = history
  setProjectColors(doc.brand?.colors)
  activeFonts = doc.fonts
  const { width: w, height: h } = doc
  const format = formats.find(([, x, y]) => x === w && y === h)?.[0] ?? 'Eigene Größe'
  const home = () =>
    block(`<div class="spread"><h2>Seite</h2>${button('hideInspector', 'X', 'Schließen', 'drawer')}</div>
    <button class="outline" data-act="resize">${icon('Scan')}<span>${esc(format)}<small>${w} × ${h} px</small></span>${icon('ChevronDown')}</button>
    ${button('pro:variants', 'PanelsTopLeft', 'Formatvarianten', 'soft', true)}`) + fillPanel(page.background)
  const list = page.elements
  $('#inspector').innerHTML =
    (items.length > 1 ? batch(items) : selected ? elementControls(selected, list) : home()) +
    (selected && selected.type !== 'audio'
      ? block(
          (items.length === 1 && !selected.locked
            ? button(
                'pro:link',
                'ArrowUpRight',
                selected.link ? 'PDF-Link ändern' : 'PDF-Link hinzufügen',
                selected.link ? 'soft' : 'outline',
                true,
              )
            : '') +
            (items.length === 1 ? button('pro:copyFormat', 'Copy', 'Format kopieren', 'outline', true) : '') +
            button(
              'pro:pasteFormat',
              'Palette',
              'Format anwenden',
              'outline',
              true,
              items.every((e) => e.locked),
            ),
        )
      : '') +
    (selected && !selected.locked && items.length === 1
      ? block(
          (selected.type !== 'audio'
            ? field(
                'Mischmodus',
                picker(
                  'blend',
                  Object.fromEntries(
                    blends.map((b, i) => [
                      b,
                      [
                        'Normal',
                        'Multiplizieren',
                        'Negativ multiplizieren',
                        'Ineinanderkopieren',
                        'Abdunkeln',
                        'Aufhellen',
                        'Farbig abwedeln',
                        'Farbig nachbelichten',
                        'Hartes Licht',
                        'Weiches Licht',
                        'Differenz',
                        'Ausschluss',
                        'Farbton',
                        'Sättigung',
                        'Farbe',
                        'Luminanz',
                      ][i],
                    ]),
                  ),
                  selected.blend,
                ),
              )
            : '') +
            ({
              text: button('pro:rich', null, 'Textstellen formatieren', 'soft'),
              image:
                selected.frame === 'empty'
                  ? ''
                  : (selected.visible && !selected.qr && !selected.svg
                      ? button('pro:retouch', null, 'Retusche & Zweiton', 'soft') +
                        button('pro:onDevice', null, 'Lokale Bildmodelle', 'outline')
                      : '') +
                    button('pro:photo', null, 'Foto bearbeiten', 'soft') +
                    button('pro:vision', null, 'Apple Vision · Mac', 'outline'),
              path: button('pro:path', null, 'Ankerpunkte bearbeiten', 'soft'),
              table: button('pro:cells', null, 'Zellen bearbeiten', 'soft'),
              audio: button('pro:timeline', null, 'Musik & Zeitleiste', 'soft'),
            }[selected.type] || ''),
        )
      : '') +
    (items.length && items.every((e) => e.type !== 'audio' && e.visible)
      ? block(
          button(
            'distribute',
            'Copy',
            'Auf andere Seiten übertragen',
            'outline',
            true,
            doc.pages.length === 1,
          ) +
            (doc.pages.length === 1
              ? '<small class="action-hint">Füge zuerst eine zweite Seite hinzu.</small>'
              : ''),
        )
      : '') +
    `<section id="layers"><div class="spread"><h3>Ebenen <span class="count">${list.length}</span></h3>${button('selectAll', 'Layers', 'Alle auswählen')}</div>
   ${
     [...list]
       .reverse()
       .map(
         (
           e,
         ) => `<div class="layer ${items.includes(e) ? 'active' : ''} ${!e.visible ? 'off' : ''}" draggable="${!e.locked}" data-id="${e.id}">
     <button class="entry" ${e.name || e.text?.trim() || e.char ? 'translate="no"' : ''} data-act="select:${e.id}" title="${esc(layerName(e))}"><span class="mark">${layerMark(e)}</span><span class="truncate">${esc(layerName(e))}</span></button>
     ${button('multi:' + e.id, items.includes(e) ? 'Minus' : 'Plus', items.includes(e) ? 'Aus Auswahl entfernen' : 'Zur Auswahl hinzufügen', 'multi')}${button('lock:' + e.id, e.locked ? 'Lock' : 'LockOpen', e.locked ? 'Entsperren' : 'Sperren', e.locked ? '' : 'lock')}${button('visibility:' + e.id, e.visible ? 'Eye' : 'EyeOff', e.visible ? 'Ausblenden' : 'Einblenden')}
     </div>`,
       )
       .join('') || '<p class="empty">Füge Text, Bilder oder eine Form hinzu.</p>'
   }</section>`
}
