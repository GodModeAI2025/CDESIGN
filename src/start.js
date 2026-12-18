import { installLanguages, language } from './i18n.js'

// The legal pages must work without opening the project database or a saved key.
const dialog = document.getElementById('legal-dialog')
const articles = [...dialog.querySelectorAll('article')]
let title
function topic(hash) {
  const id = hash.slice(1).replace(/-en$/, '') + (language() === 'en' ? '-en' : '')
  return articles.find((a) => a.id === id)
}
const back = document.getElementById('legal-back')
const editor = () => import('./app.js') // Bundled inline, initialized only on first use.

function show(article, retainPosition = false) {
  if (!dialog.open) title = document.title
  const ratio = retainPosition ? dialog.scrollTop / Math.max(1, dialog.scrollHeight - dialog.clientHeight) : 0
  for (const other of articles) other.hidden = other !== article
  for (const link of dialog.querySelectorAll('.legal-switch a')) {
    if (topic(link.hash) === article) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  const heading = article.querySelector('h1')
  dialog.setAttribute('aria-labelledby', heading.id)
  document.title = heading.textContent + ' · CDESIGN'
  if (!dialog.open) dialog.showModal()
  if (!retainPosition) heading.focus({ preventScroll: true })
  dialog.scrollTop = ratio * (dialog.scrollHeight - dialog.clientHeight)
}

function route() {
  const page = topic(location.hash)
  if (page) return show(page)
  if (dialog.open) dialog.close()
  editor()
}

// Keep the editor's original URL, including any #draft= fragment, intact.
// A directly opened legal page can instead switch between bookmarkable URLs.
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]')
  if (
    !link ||
    event.defaultPrevented ||
    event.button ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return
  const page = topic(link.hash)
  if (!page && link !== back) return
  event.preventDefault()
  if (link === back) return dialog.close()
  if (topic(location.hash) && location.hash !== link.hash) location.replace(link.hash)
  else show(page)
})
dialog.addEventListener('close', () => {
  if (dialog.open) return
  document.title = title
  if (topic(location.hash)) location.replace('#')
})
document.getElementById('licences-en').textContent = document.getElementById('licenses').textContent
installLanguages(() => {
  if (dialog.open) show(topic('#' + articles.find((a) => !a.hidden).id), true)
})
window.addEventListener('hashchange', route)
route()
