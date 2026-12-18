import { localize, sourceLabel } from './i18n.js'
import { $, $$, esc, button, field, modal, submitRow, toast, init, small } from './ui.js'
import { updateText } from './text-edit.js'
import { Board } from './board.js'
import {
  History,
  blank,
  copyPage,
  copyElement,
  cloneElement,
  resizeDoc,
  resizeElement,
  parseProject,
  projectLimit,
  round,
} from './model.js'
import { originals, instantiate, newSculpture } from './designs.js'
import { filter, refreshGallery, setTemplateSize, toolPanel, nav, textStyles, brushes } from './library.js'
import { initTeam } from './sharing.js'
import { cropImage } from './crop.js'
import { showCommands } from './commands.js'
import { arrangeDialog, distributeDialog } from './arrange.js'
import { inspector, refreshTextOptions } from './inspector.js'
import {
  saveProject,
  exportDialog,
  formatDialog,
  chooseTemplate,
  categoriesDialog,
  pagesDialog,
  preview,
  help,
} from './dialogs.js'
import { decode, prepareImages, keepImages } from './render.js'
import {
  createShapeElement,
  createLineElement,
  createTextElement,
  createPage,
  createStickerElement,
  createImageElement,
} from './canvix/types.ts'
import { studio, readMedia, openDraft } from './studio.js'
import { uid } from './canvix/types.ts'
import { GRAPHICS } from './canvix/editor-utils.ts'

import { importDocument, svgDialog, urlOf, canvasOf } from './imports.js'
import { schedule, recovery, checkpoint } from './workspace.js'
import { appendTemplate, frameAt, formatHint } from './reuse.js'
import { pro, broadcast } from './pro.js'
init()
const history = new History(instantiate(originals[0]))
let selected = null,
  dirty = false,
  clipboard = null
let selection = []
const ids = () => (selected ? (selection.includes(selected) ? selection : [selected]) : [])
const chosen = () => history.page.elements.filter((e) => ids().includes(e.id))
const current = () => history.page.elements.find((e) => e.id === selected)
const board = new Board(history, {
  select,
  ids,
  range: (range) => {
    selection = range
    selected = range.at(-1) ?? null
    board.select(selected)
    inspector(history, current(), chosen())
    refreshActions()
    right.scrollTop = 0
  },
  context: () => act('context'),
  edit: (id) => select(id, true),
  commit: () => commit(),
  stroke: (e) => insert(e, false),
})
const right = $('#inspector'),
  left = $('#tools')
initTeam({ history, board, change, select, current, chosen, run, endPen, closeTools, closeRight })
function closeTools() {
  left.classList.remove('open')
  nav()
}
function closeRight() {
  right.classList.remove('open')
}
function openRight() {
  closeTools()
  right.classList.add('open')
  right.scrollTop = 0
}
function select(id, open = false, multi = false) {
  const group = history.page.elements.find((e) => e.id === id)?.groupId
  const targets = group ? history.page.elements.filter((e) => e.groupId === group).map((e) => e.id) : [id]
  const before = ids()
  selection = !id
    ? []
    : !multi
      ? targets
      : before.includes(id)
        ? before.filter((k) => !targets.includes(k))
        : [...new Set([...before, ...targets])]
  id = selection.includes(id) ? id : (selection.at(-1) ?? null)
  selected = id
  board.select(id)
  inspector(history, current(), chosen())
  refreshActions()
  right.scrollTop = 0
  if (open) {
    openRight()
    const area = right.querySelector('textarea')
    if (area) {
      area.focus()
      area.select()
    }
  }
}
function curveReason(t) {
  if (t?.direction === 'rtl' || t?.align === 'justify')
    return 'Schalte vor dem Biegen Blocksatz und Rechts-nach-links aus.'
  if (t?.runs?.length) return 'Entferne vor dem Biegen die Einzelstile unter „Textstellen formatieren“.'
  if (t?.autoFit || (t?.listStyle && t.listStyle !== 'none'))
    return 'Schalte vor dem Biegen das automatische Einpassen und die Liste aus.'
  return ''
}
function refreshActions() {
  const { page, doc } = history,
    items = chosen()
  const image =
    items.length === 1 && items[0].type === 'image' && !items[0].locked && items[0].frame !== 'empty'
  const displayable = doc.pages.some((p) => !p.hidden)
  const editable = page.elements.filter((e) => !e.locked && e.type !== 'audio')
  function state(selector, reason, explain = false) {
    const button = $(selector)
    if (!button) return
    button.disabled = !!reason
    button.title = reason || sourceLabel(button, 'aria-label') || ''
    if (!explain) return
    const id = 'hint-' + button.dataset.act.replace(':', '-')
    let hint = document.getElementById(id)
    if (!reason) {
      hint?.remove()
      button.removeAttribute('aria-describedby')
      return
    }
    if (!hint) {
      hint = document.createElement('small')
      hint.className = 'action-hint'
      hint.id = id
      button.after(hint)
    }
    hint.textContent = reason
    button.setAttribute('aria-describedby', id)
  }
  const imageHint = image
    ? ''
    : items.length === 1 && items[0].frame === 'empty'
      ? 'Fülle zuerst den Bildrahmen.'
      : 'Wähle ein einzelnes, entsperrtes Bild auf der Seite.'
  state('#library [data-act="pro:photo"]', imageHint)
  const photoHint =
    imageHint ||
    (!items[0].visible || items[0].svg || items[0].qr
      ? 'Wähle ein sichtbares Foto ohne SVG oder QR-Code.'
      : '')
  state('#library [data-act="pro:retouch"]', photoHint)
  state('#library [data-act="pro:onDevice"]', photoHint, !!photoHint && !imageHint)
  state('#library [data-act="pro:vision"]', imageHint, true)
  state(
    '#library [data-act="studio:auto"]',
    editable.some((e) => e.visible) ? '' : 'Füge zuerst ein sichtbares, entsperrtes Element ein.',
    true,
  )
  state(
    '#library [data-act="studio:clear"]',
    page.transition || editable.some((e) => e.animation && e.animation.kind !== 'none')
      ? ''
      : 'Keine entfernbaren Animationen oder Übergänge auf dieser Seite.',
  )
  const visibleReason = displayable ? '' : 'Blende in der Seitenübersicht mindestens eine Seite ein.'
  state('header [data-act="preview"]', visibleReason)
  state('header .actions [data-act="export"]', visibleReason)
  state('#file-menu [data-act="export"]', visibleReason, true)
  state('#library [data-act="studio:play"]', visibleReason)
  state('#inspector [data-act="studio:play"]', visibleReason)
  state('#library [data-act="pro:present"]', visibleReason, true)
  state('#inspector [data-act="pro:pasteFormat"]', formatHint(items), true)
  state(
    '#inspector [data-act=selectAll]',
    editable.some((e) => e.visible) ? '' : 'Keine sichtbaren, entsperrten Ebenen.',
  )
  state(
    '#inspector [data-act="pro:rich"]',
    current()?.curve ? 'Stelle „Schrift biegen“ für Einzelstile auf 0° zurück.' : '',
    true,
  )
  if (items.length === 1 && items[0].type === 'image' && !items[0].locked) {
    const e = items[0]
    const cover = e.frame || e.cutout || (e.mask && e.mask !== 'none')
    const ratio = e.naturalWidth * e.height - e.naturalHeight * e.width
    for (const axis of ['X', 'Y']) {
      const input = $('#inspector [data-prop=crop' + axis + ']')
      if (!input) continue
      input.disabled = !(e.cropZoom > 1 || (cover && (axis === 'X' ? ratio > 0 : ratio < 0)))
      input.title = input.disabled ? 'Vergrößere zuerst den Ausschnitt.' : ''
      input.closest('label').classList.toggle('inactive', input.disabled)
    }
  }
  const curve = $('#inspector [data-prop=curve]')
  if (curve) {
    const disabled = !!curveReason(current())
    curve.disabled = disabled
    curve.title = curveReason(current())
    curve.closest('label').classList.toggle('inactive', disabled)
    const note = $('#curve-hint')
    if (note) {
      note.hidden = !disabled
      note.textContent = curve.title
    }
    const text = current()
    refreshTextOptions(text)
    const ranges = [...(text.runs || [])].sort((a, b) => a.start - b.start)
    let end = 0
    for (const r of ranges) {
      if (text.text.slice(end, r.start).trim()) break
      end = Math.max(end, r.end)
    }
    const fullyStyled = !!text.runs?.length && !text.text.slice(end).trim()
    const reason = fullyStyled
      ? 'Alle Wörter haben Einzelstile. Ändere Farbe und Schriftschnitt unter „Textstellen formatieren“.'
      : ''
    state('#inspector [data-act="toggle:bold"]', reason)
    state('#inspector [data-prop=fontWeight]', reason)
    state('#inspector [data-act="toggle:italic"]', reason)
    const styleHint = $('#style-hint')
    if (styleHint) {
      styleHint.hidden = !fullyStyled
      styleHint.textContent = reason
    }
    const paint = $('#inspector [data-act="paint:solid"]')?.closest('.block')
    if (paint) paint.hidden = fullyStyled
  }
}
function controls() {
  refreshActions()
  const { doc, index, past, future } = history
  $('#project span').textContent = doc.name
  document.title = doc.name + ' · CDESIGN'
  $('[data-act=undo]').disabled = !past.length
  $('[data-act=redo]').disabled = !future.length
  $('#page-name').translate = !history.page.label
  $('#page-name').textContent =
    (history.page.hidden ? '◌ ' : '') + (history.page.label || 'Seite ' + (index + 1))
  $('#page-actions').innerHTML =
    button('copypage', 'Copy', 'Seite duplizieren') +
    button('delpage', 'Trash2', 'Seite löschen', '', false, doc.pages.length === 1) +
    button('blankpage', 'Plus', 'Seite hinzufügen')
  $('#pager').innerHTML =
    button('prev', 'ChevronLeft', 'Vorherige Seite', '', false, !index) +
    button('pages', 'GalleryVerticalEnd', index + 1 + ' / ' + doc.pages.length, '', true) +
    button('next', 'ChevronRight', 'Nächste Seite', '', false, index === doc.pages.length - 1)
  setTemplateSize(doc.width, doc.height)
  refreshGallery(doc.slug ?? '')
}
function render({ fit = false, live = false } = {}) {
  if (fit) board.magnify(null)
  board.draw(selected)
  if (!live) inspector(history, current(), chosen())
  controls()
}
let frame
function commit(options) {
  dirty = true
  schedule(history.doc)
  broadcast(history.doc)
  cancelAnimationFrame(frame)
  if (options?.live) {
    frame = requestAnimationFrame(() => {
      board.draw(selected)
      $('[data-act=undo]').disabled = !history.past.length
      $('[data-act=redo]').disabled = !history.future.length
    })
  } else render(options)
}
function change(fn, options) {
  history.record()
  fn()
  commit(options)
}
function endPen() {
  board.setBrush(null)
  const pen = $('[data-act=pen]')
  if (pen) pen.textContent = 'Zeichnen starten'
}
function replace(doc, saved = false) {
  endPen()
  change(
    () => {
      history.doc = doc
      history.index = 0
      selected = null
      selection = []
    },
    { fit: true },
  )
  dirty = !saved
  closeTools()
  closeRight()
  keepImages(doc)
}
async function travel(redo = false) {
  if (!history.travel(redo)) return
  selection = []
  selected = null
  endPen()
  await prepareImages(history.doc)
  keepImages(history.doc)
  commit({ fit: true })
}
function insert(e, focus = true) {
  if (history.page.elements.length >= 1000) {
    toast('Maximal 1.000 Ebenen pro Seite.')
    return
  }
  if (focus) endPen()
  change(() => {
    history.page.elements.push(e)
    selection = []
    selected = focus ? e.id : null
  })
  right.scrollTop = 0
  closeTools()
}
function add(type, arg, point, svg) {
  const doc = history.doc,
    s = Math.min(doc.width, doc.height)
  let e
  if (type === 'text') {
    const [fontFamily, rel, bold] = textStyles[arg ?? 0]
    const fontSize = Math.max(2, Math.round(s * rel))
    e = createTextElement({
      fontFamily,
      fontSize,
      bold,
      width: doc.width * 0.8,
      height: fontSize * 1.2,
      text: localize('Dein Text'),
      lineHeight: 1.2,
      fill: '#221d35',
    })
  } else if (type === 'line' || type === 'arrow') {
    e = createLineElement({
      width: s * 0.45,
      strokeWidth: Math.max(1, s * 0.01),
      arrowEnd: type === 'arrow',
    })
  } else if (type === 'emoji') {
    e = createStickerElement(arg, { width: s * 0.3, height: s * 0.3, fontSize: s * 0.24 })
  } else if (type === 'model') {
    e = newSculpture(arg, s * 0.67)
  } else if (type === 'image') {
    const ratio = Math.min((doc.width * 0.8) / arg.width, (doc.height * 0.8) / arg.height, 1)
    e = createImageElement(arg.src, arg.width, arg.height, {
      width: arg.width * ratio,
      height: arg.height * ratio,
      radius: 0,
    })
    if (svg) e.svg = svg
  } else {
    e = createShapeElement(type === 'graphic' ? 'path' : type, {
      width: s * 0.32,
      height: s * 0.32,
      fill: '#6841e8',
      pathData: type === 'graphic' ? GRAPHICS[arg].path : undefined,
    })
  }
  e.x = round((point?.x ?? doc.width / 2) - e.width / 2)
  e.y = round((point?.y ?? doc.height / 2) - e.height / 2)
  insert(e)
  if (type === 'text') select(e.id, true)
}
function duplicate(items) {
  if (!items.length) return
  const list = history.page.elements
  if (list.length + items.length > 1000) return toast('Maximal 1.000 Ebenen pro Seite.')
  const groups = new Map()
  change(() => {
    const copies = items.map((e) => {
      const copy = copyElement(e)
      if (e.groupId) {
        if (!groups.has(e.groupId)) groups.set(e.groupId, uid('group'))
        copy.groupId = groups.get(e.groupId)
      }
      Object.assign(copy, { x: e.x + 20, y: e.y + 20, locked: false, visible: true })
      return copy
    })
    list.push(...copies)
    selection = copies.map((e) => e.id)
    selected = selection.at(-1)
  })
}
function updateProp(key, value, live = false) {
  const e = current(),
    bg = history.page.background
  if (key === 'brush' || key === 'brushSize') {
    brushes[key === 'brush' ? 'color' : 'size'] = value
    return
  }
  if (e?.locked) return
  if (key === 'curve' && value && curveReason(e)) return
  history.record(live ? key : null)
  if (key === 'text' && e?.runs) updateText(e, value)
  if (key === 'background') {
    bg.color = value
  } else if (['angle', 'from', 'to'].includes(key)) {
    ;(e ? e.fillGradient : bg)[key] = value
  } else if (e) {
    switch (key) {
      case 'fontWeight':
        e.fontWeight = +value
        e.bold = e.fontWeight >= 600
        break
      case 'bold':
        delete e.fontWeight
        e.bold = value
        break
      case 'direction':
        if (value !== (e.direction || 'ltr') && ['left', 'right'].includes(e.align))
          e.align = e.align === 'left' ? 'right' : 'left'
        e.direction = value
        break
      case 'effect':
        if (value === 'none') delete e.effect
        else e.effect = value
        break
      case 'opacity':
        e.opacity = value / 100
        break
      case 'width':
        resizeElement(e, value, e.height)
        break
      case 'height':
        if (e.type === 'text' && e.autoFit) e.height = value
        else resizeElement(e, e.width, value)
        break
      case 'strokeWidth':
        if (value && e.stroke === 'transparent') e.stroke = '#211d32'
        e.strokeWidth = value
        break
      case 'stroke':
        e.stroke = value
        e.strokeWidth ||= 3
        break
      case 'fontSize':
        if (e.type === 'text' && !e.autoFit) e.height *= value / e.fontSize
        e.fontSize = value
        break
      default:
        e[key] = value
    }
  }
  commit({ live })
  if (live && ['curve', 'text', 'cropZoom', 'cutout'].includes(key)) refreshActions()
}

function moveLayer(e, target) {
  const list = history.page.elements
  if (!e || e.locked || target < 0 || target >= list.length || target === list.indexOf(e)) return
  change(() => {
    list.splice(list.indexOf(e), 1)
    list.splice(target, 0, e)
  })
}
function pageAction(cmd, arg) {
  const { doc, index, page } = history
  const count = doc.pages.length
  if (cmd === 'pages') return pagesDialog(history, change)
  if (cmd === 'delpage' && count === 1) return
  if (['copypage', 'blankpage'].includes(cmd) && count >= 100) return toast('Maximal 100 Seiten pro Projekt.')
  if (cmd === 'delpage') checkpoint(doc, 'Vor Seitenlöschung')
  $('#modal').close()
  selection = []
  selected = null
  if (['next', 'prev', 'page'].includes(cmd)) {
    history.index =
      cmd === 'page' ? Number(arg) : Math.max(0, Math.min(count - 1, index + (cmd === 'next' ? 1 : -1)))
    render()
  } else {
    change(() => {
      if (cmd === 'delpage') {
        if (doc.comments) doc.comments = doc.comments.filter((c) => c.page !== page.id)
        doc.pages.splice(index, 1)
        history.index = Math.min(count - 2, index)
      } else {
        doc.pages.splice(index + 1, 0, cmd === 'copypage' ? copyPage(page) : createPage())
        history.index = index + 1
      }
    })
  }
}
function fileMenu(open) {
  $('#file-menu').hidden = !open
  $('[data-act=file]').setAttribute('aria-expanded', String(open))
}
function run(action, multi = false) {
  const [cmd, arg, value] = action.split(':')
  const e = current(),
    { doc, page } = history,
    list = page.elements
  const target = list.find((x) => x.id === arg)
  if (cmd !== 'file') fileMenu(false)
  switch (cmd) {
    case 'commands':
    case 'context':
      return showCommands({ history, board, items: chosen(), act, openRight, context: cmd === 'context' })
    case 'crop':
      closeRight()
      closeTools()
      return cropImage({ history, board, current, change })
    case 'arrange':
      return arrangeDialog({ history, board, items: chosen(), change })
    case 'distribute':
      return distributeDialog({ history, items: chosen(), change })
    case 'pro':
      return pro(arg, {
        history,
        checkpoint,
        previewIndex: arg === 'present' && value !== undefined ? Number(value) : undefined,
        change,
        insert,
        replace,
        select,
        current,
        chosen,
        render,
        readFile,
        run,
        add,
        board,
      })
    case 'studio':
      return studio(arg, {
        history,
        change,
        insert,
        replace,
        select,
        current,
        openRight,
        render,
      })
    case 'layername':
      modal(
        'Ebene umbenennen',
        field('Ebenenname', '<input name="name" maxlength="200" value="' + esc(e.name) + '">') +
          submitRow('Übernehmen'),
        (d) =>
          change(() => {
            e.name = d.name.trim()
          }),
      )
      break
    case 'alignMany': {
      const k = +arg,
        axis = k < 3 || k === 6 ? 'x' : 'y',
        size = axis === 'x' ? 'width' : 'height'
      const items = chosen()
        .map((t) => ({
          t,
          box: board.nodes.get(t.id).getClientRect({ relativeTo: board.design, skipStroke: true }),
        }))
        .sort((a, b) => a.box[axis] - b.box[axis])
      const start = items[0].box[axis],
        end = Math.max(...items.map(({ box }) => box[axis] + box[size]))
      const gap = (end - start - items.reduce((s, { box }) => s + box[size], 0)) / (items.length - 1)
      let cursor = start
      change(() => {
        for (const { t, box } of items) {
          const target = k >= 6 ? cursor : start + ((end - start - box[size]) * (k % 3)) / 2
          t[axis] = round(t[axis] + target - box[axis])
          cursor += box[size] + gap
        }
      })
      break
    }
    case 'selectAll':
      selection = list.filter((e) => e.visible && !e.locked && e.type !== 'audio').map((e) => e.id)
      selected = selection.at(-1) ?? null
      render()
      break
    case 'group':
    case 'ungroup': {
      const items = chosen()
      if ((items.length < 2 && cmd === 'group') || items.some((e) => e.locked)) return
      const group = uid('group')
      change(() => {
        for (const t of items)
          if (cmd === 'group') t.groupId = group
          else delete t.groupId
      })
      if (cmd === 'ungroup') select(selected)
      break
    }
    case 'file':
      fileMenu($('#file-menu').hidden)
      break
    case 'close':
      $('#modal').close()
      break
    case 'help':
      help()
      break
    case 'licenses':
      modal(
        'Quellen und Lizenzen',
        '<p>CDESIGN verwendet Komponenten von Canvix und OpenTempl. Echo und OpenDesign dienten als Vorbilder.</p><a href="#lizenzen">GitHub-Projekte und ihre Beiträge ansehen</a><pre style="white-space:pre-wrap;overflow-wrap:anywhere">' +
          esc($('#licenses').textContent) +
          '</pre>',
        null,
        'wide',
      )
      break
    case 'rename':
      modal(
        'Projekt umbenennen',
        field('Projektname', '<input required maxlength="150" name="name" value="' + esc(doc.name) + '">') +
          submitRow('Übernehmen'),
        ({ name }) => {
          if (!name.trim()) throw Error('Bitte gib einen Namen ein.')
          change(() => (doc.name = name.trim()))
        },
      )
      $('[name=name]').select()
      break
    case 'new':
    case 'resize':
      formatDialog(doc, cmd === 'new', (w, h, scale) => {
        if (cmd === 'new') replace({ ...blank(w, h), name: localize('Ohne Titel') })
        else if (w !== doc.width || h !== doc.height) {
          checkpoint(doc, 'Vor Formatänderung')
          change(() => resizeDoc(doc, w, h, scale), { fit: true })
        }
      })
      break
    case 'save':
      if (saveProject(doc)) dirty = false
      break
    case 'open':
      $('#project-input').click()
      break
    case 'image':
      $('#image-input').click()
      break
    case 'export':
      exportDialog(history)
      break
    case 'preview':
      {
        const shown = history.doc.pages.filter((p) => !p.hidden)
        if (!shown.length) throw Error('Alle Seiten sind ausgeblendet.')
        preview(
          { doc: { ...doc, pages: shown }, index: Math.max(0, shown.indexOf(page)) },
          arg === undefined ? undefined : Number(arg),
        )
      }
      break
    case 'undo':
    case 'redo':
      return travel(cmd === 'redo')
    case 'next':
    case 'prev':
    case 'page':
    case 'pages':
    case 'blankpage':
    case 'copypage':
    case 'delpage':
      pageAction(cmd, arg)
      break
    case 'minus':
    case 'plus':
      board.magnify(board.scale * (cmd === 'plus' ? 1.2 : 1 / 1.2))
      break
    case 'actual':
      board.magnify(1)
      break
    case 'fit':
      board.magnify(null)
      break
    case 'tool':
      closeRight()
      endPen()
      left.hidden = false
      left.classList.add('open')
      toolPanel(arg)
      refreshActions()
      board.draw(selected)
      break
    case 'collapse':
      closeTools()
      if (!small()) left.hidden = true
      nav()
      break
    case 'properties':
      if (right.classList.contains('open')) closeRight()
      else openRight()
      break
    case 'hideInspector':
      closeRight()
      break
    case 'categories':
      categoriesDialog()
      break
    case 'filter':
      $('#modal').close()
      filter(arg)
      break
    case 'template':
      const append = $('#append-template')?.checked
      return chooseTemplate(
        arg,
        append
          ? (t) => {
              appendTemplate({ history, change, select }, t)
              closeTools()
              closeRight()
            }
          : (next) => {
              checkpoint(doc, 'Vor Vorlagenwechsel')
              replace(next)
            },
      )
    case 'add':
      add(arg)
      break
    case 'graphic':
    case 'model':
    case 'emoji':
    case 'text':
      add(cmd, arg)
      break
    case 'pen': {
      const start = !board.brush
      select(null)
      board.setBrush(start ? brushes : null)
      $('[data-act=pen]').textContent = start ? 'Zeichnen beenden' : 'Zeichnen starten'
      board.draw(null)
      if (start) {
        closeTools()
        toast('Zeichnen aktiv · Esc oder „Zeichnen beenden“')
      }
      break
    }
    case 'multi':
      multi = true
    case 'select':
      endPen()
      select(arg, false, multi)
      right.scrollTop = 0
      break
    case 'deselect':
      select(null)
      closeRight()
      break
    case 'visibility':
    case 'lock': {
      const key = cmd === 'visibility' ? 'visible' : 'locked'
      change(() => {
        const value = !target[key]
        for (const t of list)
          if (t === target || (target.groupId && t.groupId === target.groupId)) t[key] = value
      })
      break
    }
    case 'duplicate':
      duplicate(chosen())
      break
    case 'remove':
      if (e && !chosen().some((t) => t.locked))
        change(() => {
          page.elements = list.filter((t) => !ids().includes(t.id))
          selection = []
          selected = null
          keepImages(doc)
        })
      break
    case 'up':
    case 'down':
      moveLayer(e, list.indexOf(e) + (cmd === 'up' ? 1 : -1))
      break
    case 'paint':
      change(() => {
        const old = e ? e.fillGradient : page.background,
          from = old?.from || e?.fill || old?.color || '#6241ef'
        const gradient = {
          type: e ? 'linear' : 'gradient',
          from: from === 'transparent' ? '#6241ef' : from,
          to: '#ff7497',
          angle: 125,
        }
        if (e) {
          e.fillGradient = arg === 'gradient' ? gradient : null
          e.fill = from
        } else page.background = arg === 'gradient' ? gradient : { type: 'solid', color: from }
      })
      break
    case 'gradient':
      change(() => (e.fillGradient.type = arg))
      break
    case 'color':
      updateProp(arg, value)
      break
    case 'palette':
    case 'align':
      updateProp(cmd, arg)
      break
    case 'toggle':
      updateProp(arg, !e[arg])
      break
    case 'pos': {
      const rect = board.nodes.get(e.id)?.getClientRect({ relativeTo: board.design, skipStroke: true }) ?? e
      const axis = arg < 3 ? 'x' : 'y',
        size = arg < 3 ? 'width' : 'height'
      updateProp(axis, round(e[axis] - rect[axis] + ((doc[size] - rect[size]) * (arg % 3)) / 2))
      break
    }
    default:
      throw Error('Diese Aktion ist nicht verfügbar. Bitte lade CDESIGN neu.')
  }
}
function fail(err) {
  console.error(err)
  const alert = $('#modal[open] [role=alert]')
  const message = err.message || 'Die Aktion konnte nicht abgeschlossen werden.'
  if (alert) {
    alert.hidden = false
    alert.textContent = message
  } else toast(message)
}
function act(action, multi) {
  try {
    Promise.resolve(run(action, multi)).catch(fail)
    if (action === 'pro:copyFormat') refreshActions()
  } catch (error) {
    fail(error)
  }
}

document.addEventListener('click', (ev) => {
  if (!ev.target.closest('#file-area')) fileMenu(false)
  const btn = ev.target.closest('[data-act]')
  if (btn && !btn.disabled && !btn.onclick) act(btn.dataset.act, ev.shiftKey || ev.ctrlKey || ev.metaKey)
})
$('#view').addEventListener('pointerdown', (ev) => {
  closeTools()
  closeRight()
  if (!ev.target.closest('#stage,.page-title,#team-layer')) select(null)
})
$('#magnify').oninput = (e) => board.magnify(e.target.value / 100)
document.addEventListener('input', (ev) => {
  const el = ev.target,
    key = el.dataset.prop
  if (!key || el.type === 'number' || el.tagName === 'SELECT') return
  const value = el.type === 'range' ? Number(el.value) : el.value
  if (el.type === 'range') {
    const out = el.closest('label').querySelector('output')
    out.textContent = value + out.dataset.unit
  }
  if (el.type === 'color') el.nextElementSibling.value = value.toUpperCase()
  updateProp(key, value, true)
})
document.addEventListener('change', (ev) => {
  if (ev.target.dataset.hex) {
    const hex = ev.target.value.trim().replace(/^#/, '')
    if (/^[a-f0-9]{6}$/i.test(hex)) {
      ev.target.previousElementSibling.value = '#' + hex
      updateProp(ev.target.dataset.hex, '#' + hex)
    } else {
      toast('Bitte sechs Zeichen von 0 bis 9 oder A bis F eingeben.')
      ev.target.value = ev.target.defaultValue
    }
    return
  }
  const el = ev.target,
    key = el.dataset.prop
  if (!key) return
  if (el.type === 'number') {
    if (el.value !== '' && el.validity.valid) updateProp(key, Number(el.value))
    else {
      toast('Bitte einen Wert von ' + el.min + ' bis ' + el.max + ' eingeben.')
      inspector(history, current(), chosen())
      refreshActions()
    }
  } else if (el.tagName === 'SELECT') updateProp(key, el.value)
  else {
    history.active = null
    if (el.type === 'color' && Object.hasOwn(el.dataset, 'prop') && key !== 'brush')
      inspector(history, current(), chosen())
    refreshActions()
  }
})
async function readFile(file, point, target) {
  if (!file) return
  const destination =
    target ||
    (point ? frameAt(history.page.elements, point) : current()?.frame === 'empty' ? current() : null)
  function putImage(img, svg) {
    if (!destination) return add('image', img, point, svg)
    if (destination.locked || !history.page.elements.includes(destination))
      throw Error('Bitte zuerst einen entsperrten Rahmen auswählen.')
    change(() => {
      Object.assign(destination, {
        src: img.src,
        naturalWidth: img.width,
        naturalHeight: img.height,
        frame: 'filled',
        cropZoom: 1,
        cropX: 50,
        cropY: 50,
      })
      delete destination.retouch
      if (svg) destination.svg = svg
      else delete destination.svg
      select(destination.id)
    })
  }
  if (/\.(pptx|pdf)$/i.test(file.name)) return importDocument(file, replace)
  if (/\.svg$/i.test(file.name) || file.type === 'image/svg+xml') return svgDialog(file, putImage)
  if (file.type === 'image/gif' && file.size <= 20000000) {
    const img = await decode(await urlOf(file)),
      c = canvasOf(img.width, img.height)
    c.getContext('2d').drawImage(img, 0, 0)
    return putImage(await decode(c.toDataURL()))
  }
  if (file.name.endsWith('.json') || file.name.endsWith('.cdesign')) {
    if (file.size > projectLimit) throw Error('Projekt größer als 100 MB.')
    const raw = JSON.parse(await file.text())
    if (raw?.v === 1) return openDraft(raw, replace)
    const project = parseProject(raw)
    await prepareImages(project)
    replace(project, true)
    toast('Projekt geöffnet.')
  } else if (/^(audio|video)\//.test(file.type)) {
    await readMedia(file, history, insert)
  } else {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 20000000)
      throw Error('Bitte PNG, JPEG oder WebP mit höchstens 20 MB auswählen.')
    const url = await new Promise((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(r.result)
      r.onerror = () => reject(r.error)
      r.readAsDataURL(file)
    })
    putImage(await decode(url))
  }
}
for (const input of $$('input[type=file]'))
  input.onchange = () => {
    readFile(input.files[0]).catch(fail)
    input.value = ''
  }
$('#view').ondragover = (ev) => ev.preventDefault()
$('#view').ondrop = (ev) => {
  ev.preventDefault()
  const r = $('#sheet').getBoundingClientRect()
  const inside =
    ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom
  readFile(
    ev.dataTransfer.files[0],
    inside ? { x: (ev.clientX - r.left) / board.scale, y: (ev.clientY - r.top) / board.scale } : undefined,
  ).catch(fail)
}
let dragged
right.ondragstart = (ev) => {
  dragged = ev.target.closest('.layer')?.dataset.id
  if (dragged) ev.dataTransfer.setData('text/plain', dragged)
}
right.ondragover = (ev) => {
  if (!dragged) return
  ev.preventDefault()
  $$('.layer.drop').forEach((x) => x.classList.remove('drop'))
  ev.target.closest('.layer')?.classList.add('drop')
}
right.ondragend = () => {
  dragged = null
  $$('.layer.drop').forEach((x) => x.classList.remove('drop'))
}
right.ondrop = (ev) => {
  ev.preventDefault()
  const id = ev.target.closest('.layer')?.dataset.id,
    list = history.page.elements
  if (dragged)
    moveLayer(
      list.find((e) => e.id === dragged),
      list.findIndex((e) => e.id === id),
    )
  dragged = null
}
function typing(el) {
  return el.matches('input:not([type=range]), textarea, select, [contenteditable]')
}
document.addEventListener('paste', (ev) => {
  if (typing(ev.target) || document.querySelector('dialog[open]')) return
  const file = ev.clipboardData.files[0]
  if (file) readFile(file).catch(fail)
  else if (clipboard) duplicate(clipboard)
})
document.addEventListener('keydown', (ev) => {
  if (document.querySelector('dialog[open]')) {
    if ($('#modal').classList.contains('preview') && ['ArrowLeft', 'ArrowRight'].includes(ev.key))
      $$('.preview form button')[ev.key === 'ArrowLeft' ? 0 : 1]?.click()
    return
  }
  const meta = ev.ctrlKey || ev.metaKey,
    key = ev.key.toLowerCase(),
    e = current()
  if (ev.key === 'ContextMenu' || (ev.shiftKey && ev.key === 'F10')) {
    if (!typing(ev.target)) {
      ev.preventDefault()
      act('context')
    }
    return
  }
  if (meta && key === 'k') {
    ev.preventDefault()
    if (!ev.repeat) act('commands')
    return
  }
  if (meta && key === 's') {
    ev.preventDefault()
    ev.target.blur()
    act('save')
    return
  }
  if (typing(ev.target)) {
    if (key === 'escape') ev.target.blur()
    return
  }
  if (meta && ev.altKey && ['KeyC', 'KeyV'].includes(ev.code)) {
    ev.preventDefault()
    act(ev.code === 'KeyC' ? 'pro:copyFormat' : 'pro:pasteFormat')
    return
  }
  if (meta) {
    const command = {
      s: 'save',
      o: 'open',
      z: ev.shiftKey ? 'redo' : 'undo',
      y: 'redo',
      d: 'duplicate',
      g: ev.shiftKey ? 'ungroup' : 'group',
      a: 'selectAll',
      0: 'fit',
      f: 'pro:find',
    }[key]
    if (command) {
      ev.preventDefault()
      act(command)
    }
    if (e && ['c', 'x'].includes(key)) {
      ev.preventDefault()
      clipboard = chosen().map(cloneElement)
      if (key === 'x') act('remove')
    }
    return
  }
  if (key === 'escape') {
    fileMenu(false)
    endPen()
    closeTools()
    closeRight()
    select(null)
    board.draw(null)
  }
  if (key === 't' && !ev.altKey) add('text')
  if (!e || e.locked) return
  if (key === 'backspace' || key === 'delete') {
    ev.preventDefault()
    act('remove')
  }
  const moves = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key]
  if (moves && !ev.target.matches('input')) {
    ev.preventDefault()
    const step = ev.shiftKey ? 10 : 1
    change(() => {
      if (!chosen().some((t) => t.locked))
        for (const item of chosen()) {
          item.x += moves[0] * step
          item.y += moves[1] * step
        }
    })
  }
})
window.addEventListener('beforeunload', (ev) => {
  if (dirty) {
    ev.preventDefault()
    ev.returnValue = ''
  }
})

Promise.all([...document.fonts].map((face) => face.load()))
  .then(() => {
    render({ fit: true })
    const params = new URLSearchParams(location.search)
    const startDraft = params.has('entwerfen') && !location.hash
    const setupAI = params.has('ki') && !location.hash
    toolPanel(startDraft || setupAI ? 'assist' : 'templates')
    refreshActions()
    document.body.dataset.ready = 'true'
    recovery({ history, replace }).catch(fail)
    if (startDraft) act('studio:ai')
    if (setupAI) act('pro:aiSettings')
    if (location.hash.startsWith('#draft=') && location.hash.length <= 500000) {
      try {
        openDraft(JSON.parse(decodeURIComponent(location.hash.slice(7))), replace)
      } catch (error) {
        toast(error.message)
      }
    }
  })
  .catch(fail)
