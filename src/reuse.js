import { $, esc, field, modal, options, submitRow, toast } from './ui.js'
import { saveVariants, projects } from './workspace.js'
import { raster, decode } from './render.js'
import { copyPage, serialize, projectLimit, parseProject } from './model.js'
import { adapt, targets, styleProperties, styleType, transferStyle } from './layout.js'
import { createImageElement } from './canvix/types.ts'
import { canvasOf } from './imports.js'
import { zipSync, strToU8 } from 'fflate'
import { download } from './dialogs.js'

export function variants(ctx) {
  const { doc, index } = ctx.history
  const boxes = targets
    .map(
      ([name, w, h], i) =>
        '<label class="variant"><span id="format-' +
        i +
        '"></span><b><input type="checkbox" checked name="variant' +
        i +
        '">' +
        name +
        '</b><small>' +
        w +
        ' × ' +
        h +
        ' px</small></label>',
    )
    .join('')
  modal(
    'Formatvarianten',
    '<p>Wähle die Formate für deine Kopien. Jede Kopie enthält alle Seiten. Das Original bleibt geöffnet.</p><div class="variant-grid">' +
      boxes +
      '</div>' +
      field(
        'Anordnung',
        '<select name="adapt"><option value="smart">An neues Format anpassen</option><option value="fit">Proportional zentrieren</option></select>',
      ) +
      field(
        'Speicherort',
        '<select name="destination"><option value="projects">Meine Projekte → Formatvarianten</option><option value="zip">ZIP mit Projektdateien herunterladen</option></select>',
      ) +
      '<p>Vorschau von Seite ' +
      (index + 1) +
      '. Bitte prüfe die Textumbrüche in deinen Kopien.</p>' +
      submitRow('Kopien erstellen'),
    async (data) => {
      const copies = []
      for (const [i, [name, w, h]] of targets.entries()) {
        if (!data['variant' + i]) continue
        const copy = adapt(doc, w, h, data.adapt === 'smart')
        copy.name = doc.name.slice(0, 132) + ' · ' + name
        copies.push(copy)
      }
      if (!copies.length) throw Error('Bitte mindestens ein Format auswählen.')
      if (data.destination === 'zip') {
        const files = {}
        for (const v of copies) {
          const json = serialize(v)
          parseProject(json)
          const data = strToU8(json)
          if (data.length > projectLimit) throw Error('Die Formatkopie überschreitet 100 MB.')
          files[v.name.split(' · ').at(-1) + '.cdesign.json'] = data
        }
        download(
          new Blob([zipSync(files, { level: 1 })], { type: 'application/zip' }),
          doc.name + ' – Formatvarianten.zip',
        )
      } else {
        await saveVariants(copies)
        await projects(ctx, '/Formatvarianten')
        toast(copies.length === 1 ? 'Eine Kopie angelegt.' : copies.length + ' Kopien angelegt.')
        return false
      }
    },
    'wide',
  )
  const choice = $('#modal [name=adapt]')
  function draw() {
    for (const [i, [, w, h]] of targets.entries()) {
      const preview = adapt({ ...doc, pages: [doc.pages[index]] }, w, h, choice.value === 'smart')
      $('#format-' + i).replaceChildren(raster(preview, preview.pages[0], Math.min(392 / w, 480 / h)))
    }
  }
  choice.onchange = draw
  draw()
}
export function appendTemplate(ctx, t) {
  const { doc, index } = ctx.history
  if (doc.pages.length + t.pages.length > 100) throw Error('Höchstens 100 Seiten pro Projekt.')
  const added = adapt(t, doc.width, doc.height).pages.map(copyPage)
  added.forEach((p, i) => {
    p.label = (p.label || t.name + (added.length > 1 ? ' ' + (i + 1) : '')).slice(0, 120)
  })
  const json = serialize({ ...doc, pages: [...doc.pages, ...added] })
  if (new Blob([json]).size > projectLimit) throw Error('Projekt größer als 100 MB.')
  parseProject(json)
  ctx.change(() => {
    doc.pages.splice(index + 1, 0, ...added)
    ctx.history.index = index + 1
    ctx.select(null)
  })
  toast(added.length === 1 ? 'Vorlage als Seite eingefügt.' : added.length + ' Seiten eingefügt.')
}
let brush
export function formatHint(items) {
  if (!brush) return 'Kopiere zuerst das Format einer Ebene.'
  const compatible = items.filter((e) => !e.locked && styleType(e) === styleType(brush))
  if (!compatible.length) return 'Wähle eine entsperrte Ebene des gleichen Typs. Formen passen zueinander.'
  if (
    compatible.every((e) => {
      const test = { ...e }
      transferStyle(brush, test)
      return styleProperties(e).every((key) => JSON.stringify(test[key]) === JSON.stringify(e[key]))
    })
  )
    return 'Diese Auswahl hat bereits das kopierte Format.'
  return ''
}
export function copyFormat(ctx) {
  const e = ctx.current()
  if (!e) throw Error('Wähle zuerst eine Ebene aus.')
  brush = { type: e.type }
  transferStyle(e, brush)
  toast('Format kopiert. Wähle das Ziel und klicke auf „Format anwenden“.')
}
export function pasteFormat(ctx) {
  const hint = formatHint(ctx.chosen())
  if (hint) return toast(hint)
  const targets = ctx.chosen().filter((e) => !e.locked && styleType(e) === styleType(brush))
  ctx.change(() => targets.forEach((e) => transferStyle(brush, e)))
  toast('Format angewendet.')
}

export function frame(ctx) {
  modal(
    'Bildrahmen einfügen',
    field(
      'Form',
      '<select name="mask">' +
        options(
          { none: 'Rechteck', circle: 'Kreis', arch: 'Bogen', heart: 'Herz', hexagon: 'Sechseck' },
          'none',
        ) +
        '</select>',
    ) +
      '<p>Ziehe ein Foto auf den leeren Rahmen oder wähle „Bild auswählen“. Das Foto füllt den Rahmen proportional.</p>' +
      submitRow('Rahmen einfügen'),
    async ({ mask }) => {
      const c = canvasOf(480, 480),
        g = c.getContext('2d')
      g.fillStyle = '#eeeafa'
      g.fillRect(0, 0, 480, 480)
      g.fillStyle = '#a893e5'
      g.beginPath()
      g.arc(286, 174, 25, 0, 2 * Math.PI)
      g.fill()
      g.beginPath()
      g.moveTo(98, 320)
      for (const p of [
        [193, 201],
        [260, 280],
        [301, 237],
        [382, 320],
      ])
        g.lineTo(...p)
      g.fill()
      const img = await decode(c.toDataURL())
      const { width: w, height: h } = ctx.history.doc,
        s = Math.min(w, h) * 0.52
      const width = mask === 'none' ? s * 1.25 : s
      ctx.insert({
        ...createImageElement(img.src, 480, 480, {
          x: (w - width) / 2,
          y: (h - s) / 2,
          width,
          height: s,
          radius: 0,
        }),
        mask,
        frame: 'empty',
        name: 'Bildrahmen',
      })
    },
  )
}
export function frameAt(elements, point) {
  return [...elements].reverse().find((e) => {
    if (!e.frame || e.locked || !e.visible) return false
    const a = (-e.rotation * Math.PI) / 180,
      dx = point.x - e.x,
      dy = point.y - e.y
    const x = dx * Math.cos(a) - dy * Math.sin(a),
      y = dx * Math.sin(a) + dy * Math.cos(a)
    return x >= 0 && x <= e.width && y >= 0 && y <= e.height
  })
}
export function fillFrame(ctx) {
  const e = ctx.chosen().find((item) => item.frame)
  if (!e?.frame || e.locked) return
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml'
  input.onchange = () => ctx.readFile(input.files[0], null, e).catch((err) => toast(err.message))
  input.click()
}
