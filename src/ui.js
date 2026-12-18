import { languageButtons, sourceLabel } from './i18n.js'
import {
  createElement,
  Menu,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Minus,
  Plus,
  Undo2,
  Redo2,
  Save,
  Pencil,
  Play,
  Download,
  Maximize,
  SlidersHorizontal,
  LayoutTemplate,
  Shapes,
  Type,
  Image as ImageIcon,
  Box,
  PenTool,
  CircleHelp,
  Layers,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Copy,
  Trash2,
  X,
  Search,
  Crop,
  FilePlus2,
  FolderOpen,
  Square,
  Circle,
  Star,
  Triangle,
  Hexagon,
  ArrowUpRight,
  Upload,
  ArrowUp,
  ArrowDown,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignRight,
  AlignCenter,
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  FlipHorizontal2,
  FlipVertical2,
  PanelLeftClose,
  GalleryVerticalEnd,
  Scan,
  Sparkles,
  BriefcaseBusiness,
  Film,
  Ruler,
  Table2,
  ChartColumn,
  WandSparkles,
  ClipboardCheck,
  History,
  Palette,
  FileSpreadsheet,
  Group,
  Ungroup,
  Music,
  PlayCircle,
  Clock,
  FileJson,
  ListPlus,
  NotebookPen,
  PanelsTopLeft,
} from 'lucide'

const icons = {
  Menu,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Minus,
  Plus,
  Undo2,
  Redo2,
  Save,
  Pencil,
  Play,
  Download,
  Maximize,
  SlidersHorizontal,
  LayoutTemplate,
  Shapes,
  Type,
  ImageIcon,
  Box,
  PenTool,
  CircleHelp,
  Layers,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Copy,
  Trash2,
  X,
  Search,
  Crop,
  FilePlus2,
  FolderOpen,
  Square,
  Circle,
  Star,
  Triangle,
  Hexagon,
  ArrowUpRight,
  Upload,
  ArrowUp,
  ArrowDown,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignRight,
  AlignCenter,
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  FlipHorizontal2,
  FlipVertical2,
  PanelLeftClose,
  GalleryVerticalEnd,
  Scan,
  Sparkles,
  BriefcaseBusiness,
  Film,
  Ruler,
  Table2,
  ChartColumn,
  WandSparkles,
  ClipboardCheck,
  History,
  Palette,
  FileSpreadsheet,
  Group,
  Ungroup,
  Music,
  PlayCircle,
  Clock,
  FileJson,
  ListPlus,
  NotebookPen,
  PanelsTopLeft,
}
export const $ = (q) => document.querySelector(q)
export const $$ = (q) => [...document.querySelectorAll(q)]
export const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const cache = {}
export const icon = (name) =>
  (cache[name] ??= createElement(icons[name], {
    width: 19,
    height: 19,
    'stroke-width': 1.85,
    'aria-hidden': 'true',
  }).outerHTML)
export const button = (act, ic, label, cls = '', visible = false, disabled = false) =>
  `<button type="button" class="${cls}" title="${esc(label)}" aria-label="${esc(label)}" data-act="${esc(act)}" ${disabled ? 'disabled' : ''}>${ic ? icon(ic) : ''}${visible || !ic ? esc(label) : ''}</button>`
export const options = (values, current) =>
  Object.entries(values)
    .map(
      ([v, label]) =>
        `<option value="${esc(v)}" ${String(current) === v ? 'selected' : ''}>${esc(label)}</option>`,
    )
    .join('')
export const field = (label, content) => `<label class="field">${esc(label)}${content}</label>`
export const numeric = (key, value, label, min = -50000, max = 50000, step = 'any') =>
  field(
    label,
    `<input data-prop="${key}" type="number" step="${step}" min="${min}" max="${max}" value="${Math.round(value * 100) / 100}">`,
  )
export const slider = (key, value, label, min, max, step = 1, unit = '') =>
  `<label class="field"><span class="spread">${label}<output data-unit="${unit}">${value}${unit}</output></span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-prop="${key}"></label>`
export const palette = [
  '#ffffff',
  '#211d32',
  '#603ce0',
  '#ec58a3',
  '#ff805d',
  '#ffd464',
  '#37bcb0',
  '#477beb',
]
export const swatches = (key, value, colors = palette) =>
  `<div class="swatches">${colors.map((c) => `<button title="${c}" aria-label="Farbe ${c}" data-act="color:${key}:${c}" class="${c === value ? 'active' : ''}" style="--paint:${c}"></button>`).join('')}</div>`
let projectColors = []
export const getProjectColors = () => [...projectColors]
function brandTones(key, value, label) {
  if (!projectColors.length) return ''
  return `<div class="brand-tones" data-brand-for="${esc(key)}" role="group" aria-label="Markenfarben für ${esc(label)}"><span>Marke</span>${projectColors
    .map((c) => {
      const title = 'Markenfarbe ' + c.toUpperCase()
      return `<button type="button" class="brand-tone" data-brand-color="${c}" aria-label="${title}" title="${title}" aria-pressed="${value.toLowerCase() === c}" style="--paint:${c}"></button>`
    })
    .join('')}</div>`
}
export function setProjectColors(colors = []) {
  const valid = [
    ...new Set(colors.filter((c) => /^#[a-f\d]{6}$/i.test(c)).map((c) => c.toLowerCase())),
  ].slice(0, 24)
  if (valid.join() === projectColors.join()) return
  projectColors = valid
  // The drawing panel can stay open while undoing or loading a different brand.
  for (const input of $$('#tools .color input[type=color]')) {
    const field = input.parentElement
    field.querySelector('.brand-tones')?.remove()
    field.insertAdjacentHTML(
      'beforeend',
      brandTones(input.dataset.prop, input.value, sourceLabel(input, 'aria-label')),
    )
  }
}
function addBrandTones(dialog) {
  if (!projectColors.length) return
  for (const input of dialog.querySelectorAll('input[type=color],select[name=accent]')) {
    const label = input.closest('label.field')
    if (!label) continue
    const wrap = document.createElement('div')
    wrap.className = 'brand-field'
    label.replaceWith(wrap)
    wrap.append(label)
    wrap.insertAdjacentHTML('beforeend', brandTones(input.name, input.value, label.firstChild.textContent))
  }
}
function syncBrandTone({ target }) {
  const field = target.closest('.color,.brand-field')
  if (!field) return
  const value = target.value.trim().toLowerCase()
  for (const swatch of field.querySelectorAll('[data-brand-color]')) {
    swatch.setAttribute('aria-pressed', swatch.dataset.brandColor === value)
  }
}
function chooseBrandTone({ target }) {
  const button = target.closest('[data-brand-color]')
  if (!button) return
  const input = button.closest('.color,.brand-field').querySelector('input[type=color],select')
  if (input.disabled) return
  input.value = button.dataset.brandColor
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
}
export const color = (key, value, label = 'Farbe') =>
  `<div class="color"><input type="color" data-prop="${key}" value="${value === 'transparent' ? '#ffffff' : value}" aria-label="${label}"><input class="hex" aria-label="${label} als Hex-Code" data-hex="${key}" value="${value === 'transparent' ? 'Transparent' : value.toUpperCase()}" maxlength="11" spellcheck="false">${brandTones(key, value, label)}</div>`
export const segment = (prefix, values, value) =>
  `<div class="segment">${Object.entries(values)
    .map(([v, t]) => button(prefix + ':' + v, null, t, v === value ? 'on' : ''))
    .join('')}</div>`
export const shortcut = (act, ic, title) => button(act, ic, title, '', true)

let toastTimeout
export function toast(message) {
  $('#toast').textContent = message
  $('#toast').hidden = false
  clearTimeout(toastTimeout)
  toastTimeout = setTimeout(() => ($('#toast').hidden = true), 3200)
}
export function modal(title, content, submit, cls = '') {
  const dlg = $('#modal')
  dlg.className = cls
  dlg.innerHTML = `<div class="modal-head"><h2 id="modal-heading">${esc(title)}</h2>${languageButtons()}${button('close', 'X', 'Schließen')}</div><form class="stack">${content}<p role="alert" hidden class="danger"></p></form>`
  addBrandTones(dlg)
  dlg.querySelector('form').onsubmit = async (ev) => {
    ev.preventDefault()
    const alert = dlg.querySelector('[role=alert]')
    const btn = ev.submitter
    if (btn) btn.disabled = true
    try {
      if (submit && (await submit(Object.fromEntries(new FormData(ev.target)))) === false) return
      if (ev.target.isConnected) dlg.close()
    } catch (error) {
      alert.hidden = false
      alert.textContent = error.message
    } finally {
      if (btn) btn.disabled = false
    }
  }
  if (!dlg.open) dlg.showModal()
}
export const submitRow = (label) =>
  `<footer>${button('close', null, 'Abbrechen', 'outline')}<button class="primary" type="submit">${esc(label)}</button></footer>`
export const small = () => matchMedia('(max-width:760px)').matches
export function init() {
  document.addEventListener('click', chooseBrandTone)
  document.addEventListener('input', syncBrandTone)
  document.addEventListener('change', syncBrandTone)
  $$('i[data-icon]').forEach((i) => {
    const svg = createElement(icons[i.dataset.icon], {
      width: 19,
      height: 19,
      'stroke-width': 1.85,
      'aria-hidden': 'true',
    })
    if (i.className) svg.classList.add(i.className)
    i.replaceWith(svg)
  })
  $('#modal').addEventListener('click', (e) => {
    if (e.target !== $('#modal')) return
    const r = e.target.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      e.target.close()
  })
  $('#file-menu').innerHTML =
    shortcut('commands', 'Search', 'Befehle suchen') +
    shortcut('new', 'FilePlus2', 'Neues Design') +
    shortcut('open', 'FolderOpen', 'Öffnen · PDF, PPTX, SVG …') +
    shortcut('pro:projects', 'History', 'Meine Projekte') +
    shortcut('pro:assets', 'ImageIcon', 'Medienbibliothek') +
    shortcut('pro:team', 'Group', 'Team & Kommentare') +
    shortcut('pro:plugins', 'PanelsTopLeft', 'Erweiterungen') +
    shortcut('save', 'Save', 'Projekt speichern') +
    shortcut('rename', 'Pencil', 'Umbenennen') +
    shortcut('studio:versions', 'History', 'Versionen & Vorlagen') +
    shortcut('studio:layout', 'Ruler', 'Raster & Hilfslinien') +
    shortcut('studio:check', 'ClipboardCheck', 'Designcheck') +
    shortcut('pro:variants', 'PanelsTopLeft', 'Formatvarianten') +
    shortcut('resize', 'Scan', 'Format ändern') +
    shortcut('export', 'Download', 'Exportieren') +
    shortcut('help', 'CircleHelp', 'Hilfe')
}
