import { localize, language } from './i18n.js'
import { directGemini, hasGemini } from './ai-settings.js'
import { parseGeminiJSON } from './gemini.js'
import { visibleDoc } from './model.js'
import { $, esc, button, field, options, modal, submitRow, toast, getProjectColors } from './ui.js'
import { parseProject, serialize, projectLimit } from './model.js'
import { createImageElement, createShapeElement } from './canvix/types.ts'
import { magicAnimatePage, clearPageAnimations } from './canvix/animations.ts'
import { prepareImages, decode, raster, nodeFor } from './render.js'
import { loadClip } from './clips.js'
import { play } from './movie.js'
import { dataElement, dataText, storeItem, applyBrand, fields, series, checkDesign, applyDesignFix } from './business.js'
import { fromDraft, compose, example, recommend, adapted } from './drafts.js'

const input = (label, key, value, attrs = '') =>
  field(label, '<input name="' + key + '" value="' + esc(value) + '" ' + attrs + '>')
const num = (label, key, value, min, max) =>
  input(label, key, value, 'required type="number" step="any" min="' + min + '" max="' + max + '"')
const check = (label, key, on) =>
  '<label class="check"><input type="checkbox" name="' +
  key +
  '" ' +
  (on ? 'checked' : '') +
  '>' +
  label +
  '</label>'
const pick = (label, key, values, current) =>
  field(label, '<select name="' + key + '">' + options(values, current) + '</select>')
const area = (label, key, value) =>
  field(label, '<textarea rows="6" name="' + key + '" required>' + esc(value) + '</textarea>')
const row = (...args) => '<div class="row">' + args.join('') + '</div>'
const picker = '<input id="csv-input" aria-label="CSV-Datei" type="file" accept=".csv,.tsv,text/csv">'
function attachCsv() {
  $('#csv-input').onchange = async (ev) => {
    const file = ev.target.files[0]
    if (!file) return
    if (file.size > 2000000) return errorText(Error('Maximal 2 MB.'))
    $('#modal textarea').value = await file.text()
  }
}
function errorText(err) {
  const el = $('#modal [role=alert]')
  if (el) {
    el.hidden = false
    el.textContent = err.message
  }
}
function dataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(Error('Datei nicht lesbar.'))
    reader.readAsDataURL(file)
  })
}
function assertSize(doc) {
  if (new Blob([serialize(doc)]).size > projectLimit) throw Error('Das Projekt würde 100 MB überschreiten.')
}
export async function readMedia(file, history, insert) {
  if (
    file.size > 40000000 ||
    !/^((video|audio)\/(webm|mp4|mpeg|wav|x-wav|ogg|x-m4a|aac|quicktime))$/i.test(file.type)
  )
    throw Error('Bitte MP4, WebM, MP3, WAV, OGG oder M4A bis 40 MB wählen.')
  const { doc, page } = history
  const src = await dataUrl(file),
    clip = await loadClip(src),
    type = file.type.split('/')[0]
  if (!Number.isFinite(clip.duration) || clip.duration < 0.01 || clip.duration > 86400)
    throw Error('Unbekannte oder ungültige Spieldauer.')
  if (type === 'video') await decode(src)
  const scale =
    type === 'video'
      ? Math.min((doc.width * 0.8) / clip.videoWidth, (doc.height * 0.8) / clip.videoHeight)
      : 0
  const width = scale * (clip.videoWidth || 0),
    height = scale * (clip.videoHeight || 0)
  const e = {
    ...createShapeElement('rect', {
      width,
      height,
      x: (doc.width - width) / 2,
      y: (doc.height - height) / 2,
    }),
    type,
    src,
    name: file.name.slice(0, 200),
    volume: 0.85,
    trimStart: 0,
    trimEnd: clip.duration,
    duration: clip.duration,
    loop: false,
  }
  if (history.page !== page) throw Error('Die Seite hat gewechselt. Bitte erneut einfügen.')
  const test = {
    ...doc,
    pages: doc.pages.map((p) => (p === page ? { ...p, elements: [...p.elements, e] } : p)),
  }
  assertSize(test)
  parseProject(serialize(test))
  insert(e)
  toast('Medienebene hinzugefügt. Die Seitendauer legst du unter „Medien“ fest.')
}
function shrink(e, before) {
  // The text layout engine fits these fields at draw time and keeps their authored size.
  if (e.autoFit || (e.listStyle && e.listStyle !== 'none')) return
  const measure = () => {
    const g = nodeFor({ ...e, curve: 0 }, 1)
    const t = g.getChildren()[0]
    const result = e.runs?.length
      ? [Math.round(g.height() / (e.lineHeight * e.fontSize)), g.getClientRect().width > e.width + 0.5]
      : [t.textArr.length, t.textArr.some((l) => l.width > e.width + 0.5)]
    g.destroy()
    return result
  }
  const text = e.text
  e.text = before
  const lines = measure()[0]
  e.text = text
  const max = e.fontSize,
    spacing = e.letterSpacing || 0
  let low = Math.max(1, max * 0.4),
    high = max
  for (let i = 0; i < 10; i++) {
    const size = i ? (low + high) / 2 : high
    e.fontSize = size
    e.letterSpacing = (spacing * size) / max
    const [count, overflow] = measure()
    if (count <= lines && !overflow) {
      low = size
      if (!i) return
    } else high = size
  }
  e.fontSize = low
  e.letterSpacing = (spacing * low) / max
  e.height *= low / max
}
function businessData(type, doc, old, insert, change) {
  const chart = type === 'chart'
  const seed = chart
    ? (language() === 'en' ? 'Quarter;Sales' : 'Quartal;Umsatz') + '\nQ1;42\nQ2;71\nQ3;56\nQ4;93'
    : (language() === 'en' ? 'Quarter;Plan;Actual' : 'Quartal;Plan;Ist') + '\nQ1;40;42\nQ2;65;71\nQ3;55;56'
  modal(
    chart ? 'Diagramm' : 'Tabelle',
    (chart
      ? pick(
          'Diagrammtyp',
          'kind',
          {
            bar: 'Säulen',
            line: 'Linien',
            donut: 'Ring',
            pie: 'Kreis',
            area: 'Fläche',
            stack: 'Gestapelte Säulen',
            scatter: 'XY-Punkte',
            progress: 'Fortschritt in %',
          },
          old?.barMode === 'stack' ? 'stack' : old?.kind,
        )
      : '') +
      input(
        'Akzentfarbe',
        'accent',
        old?.headerFill || old?.series?.[0]?.color || '#6241e8',
        'type="color"',
      ) +
      area('Daten mit Kopfzeile', 'text', old ? dataText(old) : seed) +
      picker +
      '<p>Trenne die Spalten mit Semikolon, Komma oder Tabulator.</p>' +
      submitRow(old ? 'Übernehmen' : 'Einfügen'),
    ({ text, kind, accent }) => {
      const next = dataElement(type, doc, text, kind, accent, old)
      if (old) change(() => Object.assign(old, next))
      else insert(next)
    },
  )
  attachCsv()
}
async function brandKit(doc, change) {
  const all = (await storeItem('getAllKeys')).filter((k) => k.startsWith('brand:'))
  const initial = doc.brand || {
    name: 'Studio',
    font: 'Inter',
    colors: ['#191823', '#6141eb', '#fb6887', '#faf9f2'],
  }
  let logos = [...(initial.logos || [])]
  const fonts = Object.fromEntries(
    [...__FONTS__, ...(doc.fonts || []).map((f) => f.family)].map((f) => [f, f]),
  )
  modal(
    'Marken verwalten',
    pick(
      'Gespeicherte Marken',
      'saved',
      { '': 'Projektfarben', ...Object.fromEntries(all.map((k) => [k, k.slice(6)])) },
      '',
    ) +
      '<button id="delete-brand" class="danger" type="button" hidden>Gespeicherte Marke löschen</button>' +
      input('Markenname', 'name', initial.name, 'required maxlength="80"') +
      pick('Fließtext', 'font', fonts, initial.font) +
      pick('Überschriften', 'heading', fonts, initial.heading || initial.font) +
      '<p id="brand-missing-font" role="status" hidden><span>Fehlende Schriften</span> · <strong translate="no"></strong><br>Zum Anwenden wähle eine verfügbare Schrift oder lade die fehlende Schrift unter „Text“ ins Projekt. Beim Speichern bleiben die Namen erhalten.</p>' +
      '<div class="row wrap"><b>Markenfarben</b><button type="button" class="outline" id="remove-tone">Letzte entfernen</button><button type="button" class="soft" id="add-tone">Farbe hinzufügen</button></div><div id="brand-colors"></div>' +
      field(
        'Logos hinzufügen',
        '<input type="file" multiple id="brand-logo" accept="image/png,image/jpeg,image/webp"><img hidden id="logo-view" alt="Markenlogo" style="max-width:100%;max-height:70px">',
      ) +
      pick('Aktives Logo', 'logoIndex', {}, '') +
      button('discardLogo', null, 'Logo aus Paket entfernen', 'outline') +
      check('Logo auf jeder Seite als Bild einfügen', 'addLogo', false) +
      check('Farben und Schrift auf alle Seiten anwenden', 'apply', true) +
      '<p id="brand-few-colors" role="status" hidden>Zum Anwenden brauchst du mindestens zwei verschiedene Farben. Du kannst diese Palette trotzdem speichern.</p>' +
      '<p>Die Zuordnung folgt der Helligkeit. Gesperrte Ebenen bleiben erhalten. Gleiche Markennamen aktualisieren die gespeicherte Marke.</p>' +
      submitRow('Lokal speichern'),
    async (data) => {
      const brand = {
        name: data.name.trim(),
        font: data.font,
        heading: data.heading,
        logos: [...logos],
        ...(logos.length ? { logoIndex: +data.logoIndex } : {}),
        colors: paletteValues(),
      }
      if (!brand.name) throw Error('Markenname fehlt.')
      const logo = logos[data.logoIndex]
      if (data.addLogo && !logo) throw Error('Bitte zuerst ein Logo wählen.')
      const next = structuredClone(doc)
      if (data.apply) applyBrand(next, brand)
      else next.brand = brand
      if (data.addLogo) {
        const img = await decode(logo)
        const scale = Math.min((next.width * 0.18) / img.width, (next.height * 0.12) / img.height)
        for (const page of next.pages) {
          const e = createImageElement(logo, img.width, img.height, {
            name: brand.name + ' · Logo',
            alt: brand.name,
            radius: 0,
            width: img.width * scale,
            height: img.height * scale,
            x: next.width * 0.05,
            y: next.height * 0.05,
          })
          page.elements.push(e)
        }
      }
      assertSize(next)
      parseProject(serialize(next))
      await storeItem('put', 'brand:' + brand.name, brand)
      change(() => {
        Object.assign(doc, next)
      })
    },
  )
  const form = $('#modal form'),
    { saved, logoIndex, addLogo, font, heading, apply } = form.elements,
    upload = $('#brand-logo'),
    preview = $('#logo-view'),
    discard = $('[data-act=discardLogo]'),
    del = $('#delete-brand'),
    submit = form.querySelector('[type=submit]')
  const tones = $('#brand-colors')
  const paletteValues = () => Array.from(tones.querySelectorAll('input'), (input) => input.value)
  function updateApply() {
    const few = new Set(paletteValues()).size < 2
    const missing = [...new Set([font.value, heading.value].filter((family) => !Object.hasOwn(fonts, family)))]
    $('#brand-few-colors').hidden = !few
    $('#brand-missing-font').hidden = !missing.length
    $('#brand-missing-font strong').textContent = missing.join(', ')
    apply.disabled = few || !!missing.length
    if (apply.disabled) apply.checked = false
  }
  function setFont(select, family) {
    select.querySelector('[data-missing]')?.remove()
    if (!Object.hasOwn(fonts, family)) {
      const option = new Option(family, family)
      option.dataset.missing = ''
      option.translate = false
      select.prepend(option)
    }
    select.value = family
  }
  tones.oninput = tones.onchange = font.onchange = heading.onchange = updateApply
  function showColors(colors) {
    tones.innerHTML = colors.map((c, i) => input('Farbe ' + (i + 1), 'c' + i, c, 'type="color"')).join('')
    $('#add-tone').disabled = colors.length >= 24
    $('#remove-tone').disabled = colors.length <= 1
    updateApply()
  }
  $('#add-tone').onclick = () => showColors([...paletteValues(), '#6852dd'])
  $('#remove-tone').onclick = () => showColors(paletteValues().slice(0, -1))
  function showLogo() {
    const logo = logos[logoIndex.value]
    preview.hidden = !logo
    if (logo) preview.src = logo
    else preview.removeAttribute('src')
  }
  function refresh(index = 0) {
    logoIndex.innerHTML = logos.length
      ? options(Object.fromEntries(logos.map((_, i) => [i, 'Logo ' + (i + 1)])), index)
      : '<option value="">Noch kein Logo</option>'
    if (!logos.length) addLogo.checked = false
    showLogo()
  }
  function busy(active) {
    submit.disabled = upload.disabled = saved.disabled = del.disabled = active
    logoIndex.disabled = discard.disabled = addLogo.disabled = active || !logos.length
  }
  async function load(task) {
    busy(true)
    form.querySelector('[role=alert]').hidden = true
    try {
      await task()
    } catch (error) {
      if (form.isConnected) errorText(error)
    } finally {
      busy(false)
    }
  }
  logoIndex.onchange = showLogo
  discard.onclick = () => {
    const index = +logoIndex.value
    logos.splice(index, 1)
    refresh(Math.min(index, logos.length - 1))
    busy(false)
  }
  upload.onchange = () =>
    load(async () => {
      const files = [...upload.files]
      upload.value = ''
      if (!files.length) return
      if (logos.length + files.length > 12) throw Error('Maximal 12 Logos pro Marke.')
      const added = []
      for (const file of files) {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5000000)
          throw Error('Bitte ein Logo als PNG, JPG oder WebP bis 5 MB wählen.')
        const logo = await dataUrl(file)
        await decode(logo)
        added.push(logo)
      }
      logos.push(...added)
      refresh(logos.length - 1)
    })
  const restore = (brand) => {
    logos = [...(brand.logos || (brand.logo ? [brand.logo] : []))]
    refresh(brand.logoIndex)
    setFont(heading, brand.heading || brand.font)
    del.hidden = !saved.value
    form.elements.namedItem('name').value = brand.name
    setFont(font, brand.font)
    showColors(brand.colors)
  }
  del.onclick = () => {
    if (!saved.value || !confirm(localize('Gespeicherte Marke löschen?'))) return
    return load(async () => {
      await storeItem('delete', saved.value)
      saved.selectedOptions[0].remove()
      saved.value = ''
      restore(initial)
    })
  }
  saved.onchange = () =>
    load(async () => restore(saved.value ? await storeItem('get', saved.value) : initial))
  restore(initial)
  busy(false)
}
async function versions(doc, replace) {
  const keys = (await storeItem('getAllKeys')).filter((k) => k.startsWith('doc:')).reverse()
  modal(
    'Versionen & Vorlagen',
    input('Bezeichnung', 'label', doc.name, 'required maxlength="150"') +
      check('Als eigene Vorlage speichern', 'template', false) +
      '<p>Die Kopie bleibt in diesem Browserprofil. Sichere wichtige Projekte zusätzlich als Datei.</p>' +
      submitRow('Kopie speichern') +
      '<h3>Lokale Bibliothek</h3><div id="versions" class="stack"></div>',
    async (data) => {
      assertSize(doc)
      const key =
        'doc:' + new Date().toISOString() + ':' + (data.template ? 'Vorlage' : 'Version') + ' · ' + data.label
      await storeItem('put', key, serialize(doc))
      toast('Lokale Kopie gespeichert.')
    },
  )
  const holder = $('#versions')
  if (!keys.length) holder.textContent = 'Noch keine Kopien vorhanden.'
  for (const key of keys) {
    const item = document.createElement('div')
    item.className = 'spread saved'
    item.innerHTML =
      '<button type="button" class="outline">' +
      esc(key.slice(29)) +
      '<small>' +
      new Date(key.slice(4, 28)).toLocaleString('de-DE') +
      '</small></button>' +
      button('localDelete', 'Trash2', 'Kopie löschen', 'danger')
    item.firstChild.onclick = async () => {
      try {
        const restored = parseProject(await storeItem('get', key))
        await prepareImages(restored)
        if (key.slice(29).startsWith('Vorlage')) restored.name = (restored.name + ' · Kopie').slice(0, 150)
        replace(restored)
        $('#modal').close()
      } catch (err) {
        errorText(err)
      }
    }
    item.lastChild.onclick = async () => {
      if (!confirm(localize('Diese lokale Kopie löschen?'))) return
      await storeItem('delete', key)
      item.remove()
    }
    holder.append(item)
  }
}
function bulk(doc, replace) {
  const f = fields(doc)
  const hasImages = [...f.values()].includes('image')
  if (!f.size)
    return modal(
      'Serie aus CSV',
      '<p>Wähle eine Text- oder Bildebene und dann „Vorlagenfeld einrichten“. Alternativ kannst du Platzhalter wie <b>{{name}}</b> direkt in einen Text schreiben. Ein Feld darf auf mehreren Seiten vorkommen.</p>',
    )
  modal(
    'Serie aus CSV',
    '<p>Pro Zeile entsteht eine Kopie aller Seiten. Maximal 100 Seiten. ' +
      (hasImages ? 'Für Bildfelder den genauen Dateinamen eintragen.' : '') +
      '</p>' +
      area('Daten mit Spaltennamen', 'csv', [...f.keys()].join(';') + '\n') +
      picker +
      (hasImages
        ? field(
            'Lokale Bilder',
            '<input type="file" id="pictures" multiple accept="image/png,image/jpeg,image/webp">',
          )
        : '') +
      check('Lange Texte einpassen', 'fit', true) +
      submitRow('Seiten erzeugen'),
    async (data) => {
      const images = new Map()
      let bytes = 0
      for (const file of $('#pictures')?.files || []) {
        bytes += file.size
        if (
          bytes > 70000000 ||
          file.size > 20000000 ||
          !['image/png', 'image/webp', 'image/jpeg'].includes(file.type)
        )
          throw Error('Bitte gültige Bilder bis 20 MB, insgesamt bis 70 MB.')
        images.set(file.name, await decode(await dataUrl(file)))
      }
      const result = series(doc, data.csv, images, data.fit ? shrink : undefined)
      assertSize(result)
      replace(result)
    },
  )
  attachCsv()
}
function proof(doc, replace, back) {
  modal(
    'Entwurf prüfen',
    '<div id="proof"></div><p>' +
      (back ? '' : esc(doc.name) + ' · ') +
      (doc.pages.length === 1 ? '' : doc.pages.length + ' Seiten · ') +
      doc.width +
      ' × ' +
      doc.height +
      ' px</p><p>Du kannst den Wechsel rückgängig machen.</p>' +
      (back
        ? '<footer><button type="button" class="outline" id="draft-back">Zurück</button><button type="submit" class="primary">Entwurf übernehmen</button></footer>'
        : submitRow('Entwurf übernehmen')),
    () => replace(doc),
    back ? 'wide draft-preview' : 'wide',
  )
  if (back) $('#draft-back').onclick = back
  for (const p of doc.pages.slice(0, 6)) {
    const c = raster(doc, p, Math.min(460 / doc.width, 500 / doc.height))
    c.className = 'proof'
    $('#proof').append(c)
  }
}
export function openDraft(draft, replace) {
  proof(fromDraft(draft), replace)
}
async function assistant(replace, state = {}) {
  const spec = () => ({
    expectedInputs: [{ type: 'text', languages: [language()] }],
    expectedOutputs: [{ type: 'text', languages: [language()] }],
  })
  let availability
  try {
    availability = await window.LanguageModel?.availability(spec())
  } catch {}
  const aiOption =
    availability === 'available'
      ? 'Titel, Unterzeile und Farbe mit der KI im Browser vorschlagen lassen'
      : ['downloadable', 'downloading'].includes(availability)
        ? 'KI im Browser für Text und Farbe nutzen (Download von mehreren GB möglich)'
        : ''
  modal(
    'Design entwerfen',
    '<div class="spread wrap"><p>Ein Titel reicht aus.</p><button id="draft-example" type="button" class="soft">Beispiel einsetzen</button></div>' +
      field(
        'Titel',
        '<textarea rows="1" class="draft-title" name="prompt" required maxlength="500" placeholder="z. B. Nacht der Museen">' +
          esc(state.prompt) +
          '</textarea>',
      ) +
      input(
        'Unterzeile (optional)',
        'subtitle',
        state.subtitle,
        'maxlength="220" placeholder="z. B. Berlin · 18. Mai · 19 Uhr"',
      ) +
      row(
        pick(
          'Format',
          'format',
          {
            '': 'Automatisch',
            portrait: 'Hochformat (4∶5)',
            story: 'Story (9∶16)',
            square: 'Quadrat (1∶1)',
            slide: 'Querformat (16∶9)',
          },
          state.format,
        ),
        pick(
          'Akzentfarbe',
          'accent',
          {
            '': 'Automatisch',
            '#2864fa': 'Blau',
            '#00986f': 'Grün',
            '#f04436': 'Rot',
            '#8352fa': 'Violett',
            ...Object.fromEntries(
              getProjectColors().map((c, i) => [c, 'Marke ' + (i + 1) + ' · ' + c.toUpperCase()]),
            ),
          },
          state.accent,
        ),
      ) +
      (aiOption ? check(aiOption, 'ai', !!state.ai) : '') +
      (hasGemini()
        ? check(
            'Text und Farbe von Gemini vorschlagen lassen. Sendet deine Eingaben an Google und kann Kosten verursachen.',
            'gemini',
            false,
          )
        : '') +
      (aiOption || hasGemini()
        ? '<p>Ohne Häkchen entsteht dein Entwurf mit festen Regeln. <a href="#ki-hinweise">KI-Hinweise</a> · <a href="#datenschutz">Datenschutz</a></p>'
        : '') +
      '<details id="draft-options" hidden><summary>Andere Vorlagen mit deinem Text</summary><div id="matches" class="stack"></div></details>' +
      '<p role="status" id="draft-status" hidden></p>' +
      submitRow('Entwurf anzeigen'),
    async (data) => {
      const prompt = message()
      if (!data.prompt.trim()) throw Error('Gib bitte einen Titel ein oder wähle „Beispiel einsetzen“.')
      if (!data.ai && !data.gemini && data.prompt.trim().length > 110)
        throw Error('Kürze den Titel bitte auf 110 Zeichen. Für weitere Angaben gibt es die Unterzeile.')
      if (prompt.length > 500) throw Error('Kürze deinen Text bitte auf 500 Zeichen.')
      let style = {}
      if (data.gemini) {
        const status = $('#draft-status')
        status.hidden = false
        status.textContent = 'Gemini erstellt deinen Vorschlag …'
        try {
          const result = await directGemini(
            data.gemini,
            'text',
            (language() === 'en'
              ? 'Write a short English poster title, subtitle and accent colour in hex. Return only JSON {"title":"…","subtitle":"…","color":"#rrggbb"}. Brief: '
              : 'Erstelle einen kurzen deutschen Plakattitel, eine Unterzeile und eine Akzentfarbe in Hex. Antworte nur als JSON {"title":"…","subtitle":"…","color":"#rrggbb"}. Vorgabe: ') +
              prompt,
          )
          try {
            const answer = parseGeminiJSON(result.text)
            if (
              typeof answer.title !== 'string' ||
              typeof answer.subtitle !== 'string' ||
              typeof answer.color !== 'string'
            )
              throw Error()
            style = { title: answer.title, subtitle: answer.subtitle, color: answer.color }
          } catch {
            throw Error(
              'Gemini hat keinen passenden Entwurf geliefert. Versuche es mit einem kürzeren Titel oder ohne Gemini.',
            )
          }
        } finally {
          status.hidden = true
        }
      } else if (data.ai) {
        const status = $('#draft-status')
        status.hidden = false
        status.textContent = 'Die KI im Browser bereitet deinen Entwurf vor …'
        try {
          const model = await window.LanguageModel.create(spec())
          try {
            const answer = await model.prompt(
              (language() === 'en'
                ? 'Write a short English poster title, subtitle and accent colour in hex. Return JSON only. '
                : 'Gestalte aus diesem Briefing einen knappen deutschen Plakattitel, eine Unterzeile und eine Akzentfarbe in Hex. Antworte nur mit JSON. ') +
                prompt,
              {
                responseConstraint: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    subtitle: { type: 'string' },
                    color: { type: 'string' },
                  },
                  required: ['title', 'subtitle', 'color'],
                },
              },
            )
            style = JSON.parse(answer)
          } finally {
            model.destroy()
          }
        } catch {
          throw Error(
            'Die KI im Browser ist gerade nicht verfügbar. Entferne das Häkchen und klicke erneut auf „Entwurf anzeigen“.',
          )
        } finally {
          status.hidden = true
        }
      }
      if (!form.isConnected || !$('#modal').open) return false
      const doc = fromDraft(compose(prompt, { ...style, format: data.format, accent: data.accent }))
      proof(doc, replace, () => assistant(replace, data))
      return false
    },
    'draft-form',
  )
  const form = $('#modal form')
  const { prompt, subtitle, format, accent } = form.elements
  const message = () => [prompt.value.trim(), subtitle.value.trim()].filter(Boolean).join('\n')
  function suggestions() {
    const matches = $('#matches')
    matches.replaceChildren()
    const hide = prompt.value.trim().length < 3
    $('#draft-options').hidden = hide
    if (hide) return
    matches.innerHTML = '<p>Diese Vorlagen haben eigene Farben und Formate.</p>'
    for (const t of recommend(message()).slice(0, 3)) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'outline'
      b.textContent = t.name
      b.onclick = () => {
        const data = Object.fromEntries(new FormData(form))
        proof(adapted(t, message(), shrink), replace, () => assistant(replace, data))
      }
      matches.appendChild(b)
    }
  }
  const { ai, gemini } = form.elements
  if (ai && gemini) {
    ai.onchange = () => {
      if (ai.checked) gemini.checked = false
    }
    gemini.onchange = () => {
      if (gemini.checked) ai.checked = false
    }
  }
  $('#draft-example').onclick = () => {
    prompt.value = localize('Nacht der Museen')
    subtitle.value = localize('Berlin · 18. Mai · 19 Uhr')
    format.value = 'story'
    accent.value = '#2864fa'
    accent.dispatchEvent(new Event('change', { bubbles: true }))
    if (ai) ai.checked = false
    if (gemini) gemini.checked = false
    form.querySelector('[role=alert]').hidden = true
    suggestions()
    form.querySelector('button[type=submit]').focus()
  }
  prompt.onkeydown = (ev) => {
    if (ev.key === 'Enter' && !ev.isComposing) {
      ev.preventDefault()
      subtitle.focus()
    }
  }
  prompt.oninput = () => {
    const [first, ...lines] = prompt.value.split('\n')
    if (first.trim() && lines.length && !subtitle.value && lines.join(' ').length <= 220) {
      prompt.value = first
      subtitle.value = lines.join(' ')
    }
    suggestions()
  }
  subtitle.oninput = suggestions
  suggestions()
  if (matchMedia('(pointer: fine)').matches) prompt.focus()
}
export function studio(action, { history, change, insert, replace, select, current, openRight, render }) {
  const { doc, page } = history,
    e = current()
  const patch = (props) => change(() => Object.assign(e, props))
  switch (action) {
    case 'table':
    case 'chart':
    case 'data':
      return businessData(
        action === 'data' ? e.type : action,
        doc,
        action === 'data' ? e : null,
        insert,
        change,
      )
    case 'field':
      return modal(
        'Vorlagenfeld einrichten',
        input(
          'Feldname',
          'key',
          e.fieldName || '',
          'maxlength="48" pattern="[a-z][a-z0-9_]*" placeholder="name"',
        ) +
          '<p>Verwende Kleinbuchstaben, Zahlen und Unterstriche. Gleiche Feldnamen werden gemeinsam befüllt. Leer lassen zum Entfernen.</p>' +
          (e.type === 'image' ? input('Alternativtext', 'alt', e.alt, 'maxlength="500"') : '') +
          submitRow('Übernehmen'),
        (data) =>
          change(() => {
            if (data.key) e.fieldName = data.key
            else delete e.fieldName
            if (e.type === 'image') e.alt = data.alt
          }),
      )
    case 'series':
      return bulk(doc, replace)
    case 'brand':
      return brandKit(doc, change)
    case 'versions':
      return versions(doc, replace)
    case 'layout': {
      const l = doc.layout || { grid: true, rulers: true, snap: true, spacing: 50, x: [], y: [] }
      return modal(
        'Raster & Hilfslinien',
        check('Lineale anzeigen', 'rulers', l.rulers) +
          check('Raster anzeigen', 'grid', l.grid) +
          num('Rasterweite in Pixeln', 'spacing', l.spacing, 5, 2000) +
          check('An Raster und Hilfslinien einrasten', 'snap', l.snap) +
          input('Senkrechte Linien · X in px', 'x', l.x.join(', ')) +
          input('Waagerechte Linien · Y in px', 'y', l.y.join(', ')) +
          '<p>Mehrere Positionen mit Komma trennen. Die Hilfen erscheinen nur im Editor. Alt unterbricht das Einrasten.</p>' +
          submitRow('Übernehmen'),
        (data) => {
          const values = (s, max) => {
            const ns = s.trim()
              ? s
                  .trim()
                  .split(/[ ,;]+/)
                  .map(Number)
              : []
            if (ns.length > 50 || ns.some((n) => !Number.isFinite(n) || n < 0 || n > max))
              throw Error('Bitte bis zu 50 Positionen zwischen 0 und ' + max + ' eintragen.')
            return ns
          }
          const layout = {
            grid: !!data.grid,
            rulers: !!data.rulers,
            snap: !!data.snap,
            spacing: +data.spacing,
            x: values(data.x, doc.width),
            y: values(data.y, doc.height),
          }
          change(() => (doc.layout = layout))
        },
      )
    }
    case 'shadow': {
      const s = e.shadow || { color: '#000000', blur: 12, offsetX: 0, offsetY: 6 }
      return modal(
        'Schatten',
        check('Schatten aktiv', 'enabled', s.enabled ?? false) +
          input('Farbe', 'color', s.color, 'type="color"') +
          num('Weichzeichnung', 'blur', s.blur, 0, 500) +
          row(num('Versatz X', 'x', s.offsetX, -1000, 1000), num('Versatz Y', 'y', s.offsetY, -1000, 1000)) +
          submitRow('Übernehmen'),
        (data) =>
          patch({
            shadow: {
              enabled: !!data.enabled,
              color: data.color,
              blur: +data.blur,
              offsetX: +data.x,
              offsetY: +data.y,
            },
          }),
      )
    }
    case 'media':
      $('#media-input').click()
      return
    case 'trim':
      return modal(
        'Schnitt & Ton',
        row(
          num('Anfang in Sekunden', 'start', e.trimStart, 0, e.duration),
          num('Ende in Sekunden', 'end', e.trimEnd, 0, e.duration),
        ) +
          num('Lautstärke in Prozent', 'volume', Math.round(e.volume * 100), 0, 100) +
          check('Wiederholen', 'loop', e.loop) +
          check('Seitendauer an Ausschnitt anpassen', 'match', false) +
          submitRow('Übernehmen'),
        (d) => {
          const duration = d.end - d.start
          if (duration <= 0 || (d.match && (duration < 0.2 || duration > 300)))
            throw Error('Der Anfang muss vor dem Ende liegen. Die Seitendauer beträgt 0,2 bis 300 Sekunden.')
          change(() => {
            Object.assign(e, {
              trimStart: +d.start,
              trimEnd: +d.end,
              volume: d.volume / 100,
              loop: !!d.loop,
            })
            if (d.match) page.duration = duration
          })
        },
      )
    case 'animate': {
      const a = e.animation || {}
      modal(
        'Animation',
        pick(
          'Effekt',
          'kind',
          {
            none: 'Ohne',
            fade: 'Einblenden',
            pan: 'Einschieben',
            rise: 'Schweben',
            pop: 'Aufspringen',
            zoom: 'Zoom',
            rotate: 'Drehen',
            wipe: 'Wischen',
            breathe: 'Pulsieren',
          },
          a.kind || 'none',
        ) +
          pick(
            'Startposition',
            'direction',
            { left: 'Links', right: 'Rechts', up: 'Oben', down: 'Unten' },
            a.direction || (a.kind === 'rise' ? 'up' : 'left'),
          ) +
          row(
            num('Dauer in s', 'duration', a.duration ?? 0.9, 0.05, 10),
            num('Verzögerung in s', 'delay', a.delay || 0, 0, 60),
          ) +
          submitRow('Übernehmen'),
        (d) =>
          patch({
            animation:
              d.kind === 'none'
                ? undefined
                : {
                    kind: d.kind,
                    direction: d.direction,
                    duration: +d.duration,
                    delay: +d.delay,
                    easing: d.kind === a.kind ? a.easing || 'easeOut' : 'easeOut',
                  },
          }),
      )
      const { kind, direction, duration, delay } = $('#modal form').elements
      const update = () => {
        const rise = kind.value === 'rise'
        direction.disabled = kind.value !== 'pan' && !rise
        for (const opt of direction.options) opt.disabled = rise && ['left', 'right'].includes(opt.value)
        if (rise && direction.selectedOptions[0]?.disabled) direction.value = 'up'
        duration.disabled = delay.disabled = kind.value === 'none'
        $('#modal [type=submit]').disabled = kind.value === 'none' && !e.animation
      }
      kind.onchange = update
      return update()
    }
    case 'auto':
    case 'clear': {
      const targets = page.elements.filter((t) => !t.locked && t.type !== 'audio')
      if (action === 'auto' && !targets.length)
        return toast('Füge ein Element ein oder entsperre eine Ebene, um die Seite zu animieren.')
      if (action === 'clear' && !page.transition && !targets.some((t) => t.animation))
        return toast('Auf dieser Seite gibt es keine entfernbaren Animationen.')
      const next = action === 'auto' ? magicAnimatePage(page, doc.height) : clearPageAnimations(page)
      change(() => {
        page.transition = next.transition
        page.elements.forEach((t, i) => {
          if (!t.locked && t.type !== 'audio') t.animation = next.elements[i].animation
        })
      })
      toast(
        action === 'auto'
          ? 'Seite animiert. Starte die Wiedergabe mit „Alles abspielen“.'
          : 'Animationen entfernt.',
      )
      return
    }
    case 'timing': {
      const previous = doc.pages.slice(0, history.index).some((p) => !p.hidden)
      modal(
        'Dauer & Übergang',
        num('Seitendauer in Sekunden', 'duration', page.duration || 4, 0.2, 300) +
          pick(
            'Übergang zur Seite',
            'transition',
            { none: 'Schnitt', fade: 'Überblenden', slide: 'Einschieben' },
            page.transition?.kind || 'none',
          ) +
          num('Übergang in Sekunden', 'length', page.transition?.duration ?? 0.6, 0.1, 3) +
          (!previous
            ? '<p>Der Übergang ist erst sichtbar, wenn eine eingeblendete Seite vor dieser Seite liegt.</p>'
            : '') +
          submitRow('Übernehmen'),
        (d) =>
          change(() => {
            page.duration = +d.duration
            page.transition =
              d.transition === 'none'
                ? undefined
                : { kind: d.transition, duration: Math.min(+d.length, page.duration) }
          }),
      )
      const transition = $('#modal [name=transition]'),
        length = $('#modal [name=length]')
      transition.onchange = () => {
        length.disabled = transition.value === 'none'
      }
      return transition.onchange()
    }
    case 'notes':
      return modal(
        'Sprechnotizen',
        field(
          'Für diese Seite',
          '<textarea name="notes" rows="8" maxlength="10000">' + esc(page.notes) + '</textarea>',
        ) +
          '<p>Die Notizen sind in der Vorschau aufklappbar und werden mit PowerPoint exportiert.</p>' +
          submitRow('Übernehmen'),
        (d) => change(() => (page.notes = d.notes)),
      )
    case 'play': {
      modal(
        'Wiedergabe',
        '<canvas id="screen" class="proof"></canvas><div class="spread"><span id="time">Vorbereitung …</span><button type="button" class="outline" id="replay" disabled>Wiederholen</button></div>',
        null,
        'wide',
      )
      const controller = new AbortController(),
        screen = $('#screen'),
        status = $('#time'),
        retry = $('#replay')
      $('#modal').addEventListener('close', () => controller.abort(), { once: true })
      retry.onclick = async () => {
        retry.disabled = true
        try {
          await play(
            visibleDoc(doc),
            screen,
            controller.signal,
            (t, total) => (status.textContent = t.toFixed(1) + ' / ' + total.toFixed(1) + ' s'),
          )
        } catch (err) {
          if (!controller.signal.aborted) errorText(err)
        } finally {
          retry.disabled = false
        }
      }
      return retry.onclick()
    }
    case 'ai':
      return assistant(replace)
    case 'draft':
      return modal(
        'OpenTempl & MCP',
        '<p>Füge einen Entwurf v1 mit Breite, Höhe, Text, Grundformen und Linien ein. Alternativ kannst du die JSON-Datei unter „Datei“ öffnen. Externe Bilder werden nicht geladen.</p>' +
          area('Entwurf als JSON', 'draft', JSON.stringify(example, null, 2)) +
          '<p>Der optionale lokale MCP-Server startet mit <code>node scripts/mcp.mjs</code> im installierten CDESIGN-Projekt.</p>' +
          submitRow('Vorschau'),
        (d) => {
          openDraft(JSON.parse(d.draft), replace)
          return false
        },
        'wide',
      )
    case 'check': {
      const issues = checkDesign(doc)
      modal(
        'Designcheck · ' + issues.length + ' Hinweise',
        '<p>Geprüft werden Textgröße, leere Texte, Bildauflösung, Alternativtexte und Seitenposition. Die Kontrastschätzung nutzt einfarbige Flächen.</p><div id="issues" class="stack"></div>',
      )
      const holder = $('#issues')
      const fixes = issues.filter((issue) => issue.fix && ('fontSize' in issue.fix || 'fill' in issue.fix))
      if (fixes.length) {
        const all = document.createElement('button')
        all.type = 'button'
        all.id = 'fix-all'
        all.className = 'soft'
        all.textContent = 'Schriftgröße und Kontrast korrigieren (' + fixes.length + ')'
        all.onclick = () => {
          change(() => {
            for (const issue of fixes) {
              const e = doc.pages[issue.page].elements.find((el) => el.id === issue.id)
              applyDesignFix(e, issue)
            }
          })
          $('#modal').close()
          toast('Korrekturen übernommen. Bitte das Layout prüfen.')
        }
        holder.before(all)
      }
      for (const issue of issues) {
        const item = document.createElement('div')
        item.className = 'spread saved'
        item.innerHTML =
          '<button type="button" class="outline">' +
          esc(issue.reason) +
          '<small>Seite ' +
          (issue.page + 1) +
          ' · ' +
          esc(issue.title) +
          '</small></button>' +
          (issue.fix ? '<button class="soft" type="button">Korrigieren</button>' : '')
        function jump(fix) {
          $('#modal').close()
          history.index = issue.page
          const el = history.page.elements.find((t) => t.id === issue.id)
          if (fix) change(() => applyDesignFix(el, issue))
          render()
          select(issue.id)
          openRight()
        }
        item.firstChild.onclick = () => jump(false)
        if (issue.fix) item.lastChild.onclick = () => jump(true)
        holder.append(item)
      }
      return
    }
    default:
      throw Error('Dieses Werkzeug ist nicht verfügbar. Bitte lade CDESIGN neu.')
  }
}
