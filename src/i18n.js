import * as creative6 from './en-creative6.js'
import * as retouch6 from './en-retouch6.js'
import * as main6 from './en-six.js'
import * as export6 from './en-export6.js'
const version6 = [main6, creative6, retouch6, export6]
import editor, { patterns as editorPatterns } from './en-edit.js'
import studio, { patterns as studioPatterns } from './en-studio.js'
import services, { patterns as servicePatterns } from './en-services.js'

// Translate the view only. Keep command IDs, form values, project data and undo history intact.
const labels = new Map(
  Object.entries({
    ...editor,
    ...studio,
    ...services,
    ...Object.assign({}, ...version6.map((part) => part.default)),
    Lizenzen: 'Licenses',
    'GitHub-Projekte und ihre Beiträge ansehen': 'View the GitHub projects and their contributions',
    Impressum: 'Legal notice',
    Datenschutz: 'Privacy',
    'KI-Hinweise': 'AI information',
    'Rechtliche Hinweise': 'Legal information',
    'Hinweise schließen': 'Close information',
    'Nicht kommerzielles Projekt': 'Non-commercial project',
    'Speicherung und Löschung': 'Storage and deletion',
    'KI-Hinweise lesen': 'About AI',
    'KI-Hinweise und Nutzungsbedingungen': 'AI information and terms',
    'Voraussetzungen für deinen Zugang': 'access requirements',
    'Nacht der Museen': 'Museum Night',
    'Berlin · 18. Mai · 19 Uhr': 'Berlin · 18 May · 7 pm',
    'Dein Text': 'Your text',
    'Ohne Titel': 'Untitled',
  }),
)
const patterns = [
  ...version6.flatMap((part) => part.patterns || []),
  ...editorPatterns,
  ...studioPatterns,
  ...servicePatterns,
]

export function english(source, element) {
  if (!source) return source
  if (source === 'Seiten' && element?.closest('.field')?.querySelector('[data-prop=sides]')) return 'Sides'
  if (source === 'Einblenden' && element?.matches('[name=kind] option[value=fade]')) return 'Fade in'
  if (source === 'Wiederholen' && element?.querySelector('[name^=loop]')) return 'Loop'
  if (source === 'Wiederholen' && element?.id === 'replay') return 'Replay'
  if (source === 'Nach vorne' && element?.matches('[data-act^="left:"]')) return 'Move left'
  if (source === 'Nach hinten' && element?.matches('[data-act^="right:"]')) return 'Move right'
  if (source === 'Wiederholen') return 'Redo'
  if (source === 'Ring') return element?.matches('[name=kind] option[value=donut]') ? 'Doughnut' : 'Ring'
  if (source === 'Kreis') return element?.matches('[name=kind] option[value=pie]') ? 'Pie' : 'Circle'
  if (labels.has(source)) return labels.get(source)
  if (source.length < 2 || source.length > 1800 || !/[a-zäöüß×]/i.test(source)) return source
  for (const [pattern, target] of patterns) {
    if (pattern.test(source)) return source.replace(pattern, target)
  }
  return source
}

export const language = () => document.documentElement.lang
export const localize = (source) => (language() === 'en' ? english(source) : source)
export const languageButtons = () =>
  '<span class="languages" role="group" aria-label="Deutsch / English" translate="no">' +
  ['de', 'en']
    .map(
      (lang) =>
        '<button type="button" lang="' +
        lang +
        '" data-lang="' +
        lang +
        '" aria-label="' +
        (lang === 'de' ? 'Deutsch' : 'English') +
        '" aria-pressed="' +
        (language() === lang) +
        '">' +
        lang.toUpperCase() +
        '</button>',
    )
    .join('') +
  '</span>'

// Only inspect UI text and accessible labels. Never touch attributes that hold user input.
const attributes = ['title', 'aria-label', 'placeholder', 'alt']
const skip = [
  'script',
  'style',
  'svg',
  'canvas',
  'pre',
  'code',
  '[translate=no]',
  '[contenteditable]',
  '#stage',
  '#project span',
  '#legal-dialog article',
  '#recovery span',
  '#recent strong',
  '#assets strong',
  '#slide',
  '.track strong',
  '.peer-cursor span',
  '.comment-pin',
  '.chat span',
  '.chat small:not(:first-child)',
  '.chat-reply small',
  '#modal.preview details p',
  '#dir option[value^="/"]',
  '[name=saved] option[value^="brand:"]',
  '[name=existing] option[value^="font:"]',
  '[name=plugin] option[value^="plugin:"]',
  'option:not([value])',
].join(',')
const originals = new WeakMap()

// Read the untranslated source when a menu builds a new control from another control.
export function sourceLabel(el, key) {
  const prior = originals.get(el)?.[key]
  const value = key === 'text' ? el.data : el.getAttribute(key)
  return prior && prior.en === value ? prior.de : value
}

function translate(node, key) {
  const value = key === 'text' ? node.data : node.getAttribute(key)
  const prior = originals.get(node)?.[key]
  if (prior && prior.en === value) return
  if (prior) delete originals.get(node)[key]
  const source = value?.trim()
  if (!source) return
  const label = english(source, key === 'text' ? node.parentElement : node)
  if (label === source) return
  const en = value.replace(source, () => label)
  if (!originals.has(node)) originals.set(node, {})
  originals.get(node)[key] = { de: value, en }
  if (key === 'text') node.data = en
  else node.setAttribute(key, en)
}

function walk(node, restore = false) {
  if (restore) {
    const original = originals.get(node)
    if (original) {
      for (const key of Object.keys(original)) {
        const { de, en } = original[key]
        if (key === 'text') {
          if (node.data === en) node.data = de
        } else if (node.getAttribute(key) === en) node.setAttribute(key, de)
      }
      originals.delete(node)
    }
  } else if (node.nodeType === Node.TEXT_NODE) {
    if (node.parentElement?.tagName !== 'TEXTAREA') translate(node, 'text')
    return
  } else if (node.nodeType === Node.ELEMENT_NODE) {
    if (node.matches(skip)) return
    for (const key of attributes) if (node.hasAttribute(key)) translate(node, key)
  }
  for (const child of node.childNodes) walk(child, restore)
}

// The editor renders panels and asynchronously generated messages independently.
// Mutating text nodes in place preserves focus, selection, editing and open dialogs.
export function installLanguages(onChange) {
  const observer = new MutationObserver((changes) => {
    for (const change of changes) {
      const node = change.target
      if (!node.isConnected || (node.parentElement && node.parentElement.closest(skip))) continue
      if (change.type === 'attributes') {
        if (!node.matches(skip)) translate(node, change.attributeName)
      } else if (change.type === 'characterData') walk(node)
      else if (!node.matches(skip)) for (const added of change.addedNodes) walk(added)
    }
  })
  function setLanguage(next, updateUrl) {
    observer.disconnect()
    document.documentElement.lang = next
    if (updateUrl && /^https?:$/.test(location.protocol)) {
      const url = new URL(location.href)
      if (next === 'en') url.searchParams.set('lang', 'en')
      else url.searchParams.delete('lang')
      history.replaceState(history.state, '', url.href)
    }
    for (const button of document.querySelectorAll('button[data-lang]'))
      button.setAttribute('aria-pressed', button.dataset.lang === next)
    if (next === 'en') {
      walk(document.body)
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributeFilter: attributes,
      })
    } else if (updateUrl) walk(document.body, true)
    onChange()
  }
  for (const placeholder of document.querySelectorAll('[data-languages]'))
    placeholder.outerHTML = languageButtons()
  document.addEventListener('click', (event) => {
    const toggle = event.target.closest('button[data-lang]')
    if (toggle && toggle.dataset.lang !== language()) setLanguage(toggle.dataset.lang, true)
  })
  const initial = new URLSearchParams(location.search).get('lang')
  setLanguage(
    initial === 'en' || (!initial && /^#(impressum|datenschutz|ki-hinweise|lizenzen)-en$/.test(location.hash))
      ? 'en'
      : 'de',
    false,
  )
}
