import { localize } from './i18n.js'
import { loadFonts } from './fonts.js'
import { $, button, modal, field, esc, options, submitRow, toast } from './ui.js'
import { parseProject, serialize, projectLimit } from './model.js'
import { storeItem } from './business.js'
import { raster, prepareImages } from './render.js'
import { urlOf } from './imports.js'
import { download } from './dialogs.js'

const put = (key, v) => storeItem('put', key, v),
  get = (key) => storeItem('get', key)
const keys = async (prefix) => (await storeItem('getAllKeys')).filter((k) => k.startsWith(prefix))
const id = () => crypto.randomUUID()
const slot = Symbol('local only')
export function preserveSlot(from, to) {
  if (from[slot]) to[slot] = from[slot]
}
const error = (e) => toast(e.message)
let pending,
  timer,
  queue = Promise.resolve(),
  enabled = true
function status(msg) {
  $('#workspace-status span').textContent = msg
  $('#workspace-status').title = msg + ' · Meine Projekte'
}
export async function recovery(ctx) {
  try {
    enabled = (await get('autosave')) !== false
    if (!enabled) return
    const last = await get('last')
    if (!last || location.hash || ctx.history.doc[slot]) return
    const item = await get('item:' + last)
    if (!item || item.trash || ctx.history.doc[slot]) return
    const banner = document.createElement('div')
    banner.id = 'recovery'
    banner.innerHTML =
      '<span class="truncate">' +
      esc(item.name) +
      '</span><button class="soft" type="button">Fortsetzen</button>' +
      button('dismiss', 'X', 'Schließen')
    $('#workspace').append(banner)
    banner.lastChild.onclick = () => banner.remove()
    banner.children[1].onclick = () => restore(ctx, last).catch(error)
  } catch {
    status('Speicher aus')
  }
}
export function schedule(doc) {
  $('#recovery')?.remove()
  if (!enabled) return
  if (pending && pending !== doc) flush()
  doc[slot] ||= id()
  pending = doc
  status('Sichere …')
  clearTimeout(timer)
  timer = setTimeout(flush, 650)
}
const previewImage = (doc) =>
  raster(doc, doc.pages[0], Math.min(184 / doc.width, 132 / doc.height)).toDataURL('image/jpeg', 0.72)
export async function saveVariants(variants) {
  await flush()
  const records = []
  for (const doc of variants) {
    const key = id(),
      time = Date.now(),
      json = serialize(doc)
    if (new Blob([json]).size > projectLimit) throw Error('Formatkopie größer als 100 MB.')
    parseProject(json)
    records.push(
      ['body:' + key, json],
      [
        'item:' + key,
        {
          key,
          time,
          name: doc.name,
          folder: 'Formatvarianten',
          count: doc.pages.length,
          thumb: previewImage(doc),
        },
      ],
    )
  }
  await storeItem('batch', records)
}
// Capture the pre-edit bytes synchronously. The same queue writes the new project
// afterwards, even when two edits happen inside the normal save delay.
export function checkpoint(doc, reason) {
  if (!enabled) return
  schedule(doc)
  clearTimeout(timer)
  return flush(reason)
}
export function flush(reason) {
  if (typeof reason !== 'string') reason = ''
  if (!pending) return queue
  const doc = pending,
    key = doc[slot]
  pending = null
  let json, thumb
  try {
    json = serialize(doc)
    if (new Blob([json]).size > projectLimit)
      throw Error('Arbeitskopie über 100 MB. Bitte Medien verkleinern.')
    thumb = previewImage(doc)
  } catch (e) {
    status('Ungesichert')
    error(e)
    return queue
  }
  const item = { time: Date.now(), name: doc.name, thumb, count: doc.pages.length, key }
  queue = queue
    .then(async () => {
      const old = await get('item:' + key)
      if (old?.trash) {
        status('Im Papierkorb')
        return
      }
      let checkpoint = old?.checkpoint || old?.time || item.time
      const versions = old?.versions || []
      const records = []
      if (reason) {
        const version = { key: 'version:' + key + ':' + id(), time: item.time, reason }
        versions.unshift(version)
        records.push([version.key, json])
        for (const stale of versions.splice(12)) records.push([stale.key, undefined])
        checkpoint = item.time
      } else if (old && item.time - checkpoint >= 600000) {
        const previous = await get('body:' + key)
        if (previous && previous !== json) {
          const version = { key: 'version:' + key + ':' + id(), time: old.time }
          versions.unshift(version)
          records.push([version.key, previous])
          for (const stale of versions.splice(12)) records.push([stale.key, undefined])
          checkpoint = item.time
        }
      }
      const current = { folder: old?.folder || '', ...item, backup: old?.backup, versions, checkpoint }
      const main = [
        ['body:' + key, json],
        ['item:' + key, current],
        ['last', key],
      ]
      try {
        await storeItem('batch', [...records, ...main])
      } catch (err) {
        if (!records.length) throw err
        await storeItem('batch', [main[0], [main[1][0], { ...old, ...item }], main[2]])
        toast('Aktuelle Fassung gesichert. Für den Versionsverlauf fehlt Speicher.')
      }
      if (!pending) status('Gesichert')
    })
    .catch((e) => {
      status('Ungesichert')
      error(e)
    })
  return queue
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flush()
})
window.addEventListener('pagehide', flush)
async function restore(ctx, key) {
  await flush()
  const doc = parseProject(await get('body:' + key))
  await prepareImages(doc)
  doc[slot] = key
  ctx.replace(doc, true)
  $('#modal').close()
}
export async function projects(ctx, folder = '*') {
  await flush()
  const list = (await Promise.all((await keys('item:')).map(get)))
    .filter(Boolean)
    .sort((a, b) => b.time - a.time)
  const folders = [...new Set(list.map((x) => x.folder).filter(Boolean))]
  modal(
    'Meine Projekte',
    '<div class="row">' +
      field(
        'Ansicht',
        '<select id="dir">' +
          options(
            {
              '*': 'Alle Projekte',
              ...Object.fromEntries(folders.map((f) => ['/' + f, f])),
              '!': 'Papierkorb',
            },
            folder,
          ) +
          '</select>',
      ) +
      field('Projekt suchen', '<input type="search" id="query">') +
      '</div><label class="check"><input id="auto" type="checkbox" ' +
      (enabled ? 'checked' : '') +
      '>Änderungen in diesem Browser automatisch sichern</label><p>Bei aktiver Sicherung findest du frühere Stände über das Uhrsymbol am Projekt. Speichere zusätzlich eine Projektdatei. <a href="#datenschutz">Speicherung und Löschung</a></p><div id="recent" class="cards"></div>' +
      button('snapshot', 'Save', 'Aktuelles Projekt als Kopie sichern', 'soft', true),
    null,
    'wide',
  )
  $('#dir').onchange = (e) => {
    folder = e.target.value
    draw()
  }
  $('#auto').onchange = async (e) => {
    enabled = e.target.checked
    await put('autosave', enabled)
    if (enabled) schedule(ctx.history.doc)
    else {
      pending = null
      clearTimeout(timer)
      status('Projekte')
    }
  }
  $('[data-act=snapshot]').onclick = async () => {
    const copy = { ...ctx.history.doc, [slot]: id() }
    pending = copy
    await flush()
    projects(ctx)
  }
  const grid = $('#recent')
  function draw() {
    grid.innerHTML = ''
    for (const item of list.filter(
      (x) =>
        (folder === '!' ? x.trash : !x.trash && (folder === '*' || '/' + x.folder === folder)) &&
        x.name.toLowerCase().includes($('#query').value.toLowerCase()),
    )) {
      const card = document.createElement('article')
      card.innerHTML =
        '<img alt="" src="' +
        item.thumb +
        '"><strong>' +
        esc(item.name) +
        '</strong><small>' +
        esc(item.folder || 'Ohne Ordner') +
        ' · ' +
        item.count +
        ' S. · ' +
        new Date(item.time).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) +
        '</small><div class="row">' +
        button('resume', null, item.trash ? 'Zurücklegen' : 'Öffnen', 'soft') +
        ((item.backup || item.versions?.length) && !item.trash
          ? button('backup', 'History', 'Versionsverlauf')
          : '') +
        button('move', 'FolderOpen', 'In Ordner verschieben') +
        button('trash', 'Trash2', item.trash ? 'Endgültig löschen' : 'In den Papierkorb') +
        '</div>'
      const action = (act, fn) =>
        (card.querySelector('[data-act=' + act + ']').onclick = () => Promise.resolve(fn()).catch(error))
      const update = async () => {
        $('#dir').disabled = true
        card.inert = true
        try {
          await put('item:' + item.key, item)
          await projects(ctx, folder)
        } finally {
          if ($('#dir')) $('#dir').disabled = false
          card.inert = false
        }
      }
      if ((item.backup || item.versions?.length) && !item.trash)
        action('backup', () => {
          const versions = [...(item.versions || [])]
          if (item.backup) versions.push({ key: 'backup:' + item.key })
          modal(
            'Versionsverlauf',
            '<strong translate="no">' +
              esc(item.name) +
              '</strong><p>Bei aktiver Sicherung merkt sich CDESIGN bis zu zwölf Stände. Das geschieht nach zehn Minuten bei Änderungen und direkt vor größeren Eingriffen. Öffne einen Stand als eigene Kopie.</p>' +
              field(
                'Stand auswählen',
                '<select name="version">' +
                  options(
                    Object.fromEntries(
                      versions.map((v, i) => [
                        i,
                        v.time
                          ? (v.reason ? v.reason + ' · ' : '') + new Date(v.time).toLocaleString('de-DE')
                          : 'Älterer Stand aus CDESIGN 3',
                      ]),
                    ),
                    '0',
                  ) +
                  '</select>',
              ) +
              submitRow('Als Kopie öffnen'),
            async ({ version }) => {
              const backup = parseProject(await get(versions[version].key))
              backup.name = (backup.name.slice(0, 132) + ' · Wiederhergestellt').slice(0, 150)
              await prepareImages(backup)
              ctx.replace(backup)
            },
          )
        })
      action('resume', () => {
        if (!item.trash) return restore(ctx, item.key)
        item.trash = false
        return update()
      })
      action('move', () => {
        const v = prompt(localize('Ordnername eingeben oder leer lassen'), item.folder)
        if (v === null) return
        item.folder = v.trim().slice(0, 80)
        return update()
      })
      action('trash', async () => {
        if (!item.trash) {
          item.trash = true
          if (ctx.history.doc[slot] === item.key) ctx.history.doc[slot] = id()
          return update()
        }
        if (!confirm(localize('Diese Arbeitskopie endgültig löschen?'))) return
        await storeItem(
          'batch',
          [
            'backup:' + item.key,
            'body:' + item.key,
            'item:' + item.key,
            ...(item.versions || []).map((v) => v.key),
          ].map((k) => [k, undefined]),
        )
        await projects(ctx, folder)
      })
      grid.append(card)
    }
    if (!grid.children.length) grid.innerHTML = '<p>Keine passenden Projekte.</p>'
  }
  $('#query').oninput = draw
  draw()
}
export async function assets(ctx) {
  const list = await keys('asset:')
  modal(
    'Medienbibliothek',
    field(
      'Für alle Projekte auf diesem Gerät speichern',
      '<input type="file" name="media" required multiple accept="image/png,image/jpeg,image/webp,.svg,.gif,audio/*,video/*">',
    ) +
      '<small class="action-hint">Wähle Bilder bis 20 MB oder Audio- und Videodateien bis 40 MB aus.</small>' +
      submitRow('Hinzufügen') +
      field('Suchen', '<input type="search" id="search-assets">') +
      '<div class="cards" id="assets"></div><p id="no-assets" hidden></p>',
    async () => {
      const files = Array.from($('[name=media]').files)
      if (!files.length) throw Error('Bitte zuerst Dateien auswählen.')
      for (const file of files) {
        if (/^image\/(png|jpeg|webp|gif|svg\+xml)$/i.test(file.type) || /\.svg$/i.test(file.name)) {
          if (file.size > 20000000) throw Error('Bilder bis 20 MB auswählen.')
        } else if (
          !/^(video|audio)\/(webm|mp4|mpeg|wav|x-wav|ogg|x-m4a|aac|quicktime)$/i.test(file.type) ||
          file.size > 40000000
        )
          throw Error('Wähle ein unterstütztes Bild oder eine Audio- oder Videodatei bis 40 MB.')
      }
      await storeItem(
        'batch',
        files.map((file) => ['asset:' + id(), file]),
      )
      await assets(ctx)
      return false
    },
    'wide',
  )
  const grid = $('#assets'),
    urls = []
  $('#modal').addEventListener('close', () => urls.forEach((s) => URL.revokeObjectURL(s)), { once: true })
  const picker = $('#modal [name=media]'),
    add = $('#modal button[type=submit]'),
    search = $('#search-assets'),
    empty = $('#no-assets')
  picker.onchange = () => {
    add.disabled = !picker.files.length
  }
  picker.onchange()
  const refresh = () => {
    search.disabled = !grid.children.length
    for (const child of grid.children)
      child.hidden = !child
        .querySelector('strong')
        .textContent.toLowerCase()
        .includes(search.value.trim().toLowerCase())
    empty.hidden = !!grid.querySelector('article:not([hidden])')
    empty.textContent = grid.children.length
      ? 'Keine passenden Medien gefunden.'
      : 'Die Medienbibliothek ist leer.'
  }
  search.oninput = refresh
  for (const key of list) {
    const file = await get(key)
    const card = document.createElement('article')
    card.innerHTML =
      '<strong>' +
      esc(file.name) +
      '</strong><div class="row">' +
      button('asset', null, 'Einfügen', 'soft') +
      button('forget', 'Trash2', 'Aus Bibliothek entfernen') +
      '</div>'
    if (/^image\/(jpeg|png|gif|webp)$/.test(file.type)) {
      const img = new Image()
      img.src = URL.createObjectURL(file)
      urls.push(img.src)
      card.prepend(img)
    }
    card.querySelector('[data-act=asset]').onclick = () => {
      $('#modal').close()
      ctx.readFile(file).catch(error)
    }
    card.querySelector('[data-act=forget]').onclick = async () => {
      if (confirm(localize('Medium aus der Bibliothek entfernen?'))) {
        await storeItem('delete', key)
        card.remove()
        refresh()
      }
    }
    grid.append(card)
  }
  refresh()
}
export async function typography(ctx) {
  const { doc } = ctx.history
  const files = await keys('font:')
  modal(
    'Eigene Schriften',
    field(
      'TTF, OTF, WOFF oder WOFF2 bis 5 MB',
      '<input type="file" name="fontFile" accept=".ttf,.otf,.woff,.woff2">',
    ) +
      field(
        'Oder aus der lokalen Bibliothek',
        '<select name="existing" ' +
          (files.length ? '' : 'disabled') +
          '>' +
          options({ '': 'Schrift wählen', ...Object.fromEntries(files.map((f) => [f, f.slice(5)])) }) +
          '</select>',
      ) +
      '<p>Die Schriftdatei wird in das Projekt eingebettet. Verwende nur Schriften, für die du diese Rechte hast.</p>' +
      submitRow('Im Projekt verwenden'),
    async ({ fontFile, existing }) => {
      let f
      if (fontFile.size) {
        const ext = fontFile.name.split('.').pop().toLowerCase()
        if (!['ttf', 'otf', 'woff', 'woff2'].includes(ext) || fontFile.size > 5000000)
          throw Error('Ungeeignetes Schriftformat oder zu groß.')
        const src = (await urlOf(fontFile)).replace(/^data:.*?;base64,/, 'data:font/' + ext + ';base64,')
        const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await fontFile.arrayBuffer()))
        const family =
          'Local ' +
          fontFile.name
            .replace(/\.[^.]+$/, '')
            .replace(/[^a-z0-9 -]/gi, ' ')
            .slice(0, 54) +
          ' ' +
          Array.from(hash.slice(0, 4), (n) => n.toString(16).padStart(2, '0')).join('')
        f = { family, src }
      } else if (existing) f = await get(existing)
      else throw Error('Bitte eine Schrift auswählen.')
      const fonts = [...(doc.fonts || []).filter((v) => v.family !== f.family), f]
      parseProject(serialize({ ...doc, fonts }))
      await loadFonts([f])
      await put('font:' + f.family, f)
      ctx.change(() => {
        doc.fonts = fonts
        const e = ctx.current()
        if (e?.type === 'text' && !e.locked) e.fontFamily = f.family
      })
    },
  )
  const form = $('#modal form')
  const refresh = () => {
    form.querySelector('button[type=submit]').disabled =
      !form.elements.fontFile.files.length && !form.elements.existing.value
  }
  form.onchange = refresh
  refresh()
}
export function kits(ctx) {
  const { doc } = ctx.history
  const brand = doc.brand
  const families = brand
    ? [...new Set([brand.font, brand.heading].filter((s) => s?.startsWith('Local ')))]
    : []
  const used = families.map((name) => doc.fonts?.find((f) => f.family === name))
  const preview = brand
    ? '<h3>Inhalt des Downloads</h3><div id="kit-preview"><strong translate="no">' +
      esc(brand.name) +
      '</strong><p translate="no">' +
      esc(brand.heading || brand.font) +
      ' · ' +
      esc(brand.font) +
      '</p><div class="row wrap">' +
      brand.colors.map((c) => '<i class="kit-tone" style="background:' + c + '"></i>').join('') +
      (brand.logos || [])
        .map((src, index) => {
          const image = '<img alt="Markenlogo" width="38" height="38" src="' + esc(src) + '">'
          return index === (brand.logoIndex ?? 0)
            ? '<span class="row" data-active-logo>' + image + '<small>Aktives Logo</small></span>'
            : image
        })
        .join('') +
      '</div></div><small>Nur ausgewählte Markenschriften werden eingebettet. Prüfe vor dem Teilen die Nutzungsrechte.</small>' +
      used
        .map((f, i) =>
          f
            ? '<label class="check"><input type="checkbox" data-kitfont="' +
              i +
              '" checked><span translate="no">' +
              esc(f.family) +
              '</span></label>'
            : '<p class="danger">Schriftdatei fehlt · <span translate="no">' +
              esc(families[i]) +
              '</span></p>',
        )
        .join('')
    : ''
  modal(
    'Markenpakete',
    field('Paket importieren', '<input name="kit" required type="file" accept=".json">') +
      '<p>Übernimmt Farben, Schriften und Logos in dieses Projekt. Unter „Marken verwalten“ kannst du sie anwenden.</p>' +
      submitRow('Importieren') +
      preview +
      (doc.brand ? button('pack', null, 'Markenpaket herunterladen', 'soft') : ''),
    async ({ kit }) => {
      if (kit.size > projectLimit) throw Error('Paket zu groß.')
      const raw = JSON.parse(await kit.text())
      if (raw.format !== 'CDESIGN-brand' || !raw.brand) throw Error('Kein Markenpaket.')
      const merged = [
        ...new Map([...(doc.fonts || []), ...(raw.fonts || [])].map((f) => [f.family, f])).values(),
      ]
      const imported = serialize({ ...doc, brand: raw.brand, fonts: merged })
      if (new Blob([imported]).size > projectLimit) throw Error('Projekt zu groß.')
      const { brand, fonts } = parseProject(imported)
      await loadFonts(fonts)
      ctx.change(() => Object.assign(doc, { brand, fonts }))
      await put('brand:' + brand.name, brand)
    },
  )
  const kit = $('#modal [name=kit]')
  kit.onchange = () => {
    $('#modal button[type=submit]').disabled = !kit.files.length
  }
  kit.onchange()
  if (doc.brand)
    $('[data-act=pack]').onclick = () =>
      download(
        new Blob(
          [
            JSON.stringify({
              format: 'CDESIGN-brand',
              brand,
              fonts: used.filter((f, i) => f && $('#modal [data-kitfont="' + i + '"]')?.checked),
            }),
          ],
          {
            type: 'application/json',
          },
        ),
        doc.brand.name + '.brand.json',
      )
}
