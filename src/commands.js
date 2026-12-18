import { english, sourceLabel } from './i18n.js'
import { $, $$, modal, icon, esc } from './ui.js'
import { tools } from './library.js'
import { formatHint } from './reuse.js'

const normalize = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('ß', 'ss')
    .replace(/ae/g, 'a')
    .replace(/ue/g, 'u')
    .replace(/oe/g, 'o')
const hotkeys = {
  save: 'S',
  open: 'O',
  undo: 'Z',
  redo: '⇧ Z',
  duplicate: 'D',
  group: 'G',
  ungroup: '⇧ G',
  selectAll: 'A',
  fit: '0',
  'pro:find': 'F',
}
const synonyms = {
  'pro:creative': 'symbol icon vector muster pattern mockup rahmen palette schriftpaar farben',
  'pro:retouch': 'retusche entfernen reparieren radierer restore duotone verpixeln pixelate inpaint',
  'pro:onDevice': 'ocr texterkennung freistellen hintergrund remove background offline tesseract',
  export: 'herunterladen jpg png pdf pptx powerpoint gif film video zip svg druck webp',
  save: 'datei speichern projekt sicherung',
  'pro:team': 'pins kommentieren erledigt zusammenarbeit teilen live sitzung',
  'pro:aiSettings': 'api key schlüssel gemini konto',
  'pro:projects': 'ablage versionsverlauf wiederherstellen papierkorb sicherung',
  'studio:brand': 'markenfarben logo',
  'pro:vision': 'freistellen ocr apple vision mac',
  distribute: 'alle seiten kopieren auswahl verteilen verschieben move between pages',
  arrange: 'gitter spalten abstand anordnen',
  crop: 'ausschnitt zuschnitt bild foto',
  'pro:variants': 'story quadrat folie kopien',
  'studio:ai': 'prompt entwurf beispiel',
  'tool:draw': 'stift freihand',
  'tool:elements': 'sticker formen grafiken',
  'pro:generate': 'gemini generieren',
  'focus:listStyle': 'aufzählungen nummerierte listen',
  'toggle:autoFit': 'größe zeilenlimit anpassen',
}
function catalog({ history, items, context }) {
  const commands = new Map()
  const mac = /Mac|iPhone|iPad/.test(navigator.platform)
  const add = (id, name, section, reason = '', symbol = 'ArrowUpRight') => {
    if (commands.has(id)) return
    commands.set(id, {
      id,
      name,
      section,
      reason,
      symbol,
      keys: hotkeys[id] ? (mac ? '⌘ ' : 'Strg ') + hotkeys[id] : '',
      search: normalize([name, section, english(name), english(section), synonyms[id] || ''].join(' ')),
    })
  }
  const visible = history.doc.pages.some((p) => !p.hidden) ? '' : 'Blende mindestens eine Seite ein.'
  const selected = items.length > 0,
    single = items.length === 1 && items[0]
  const prerequisites = {
    'pro:copyFormat': 'Wähle eine einzelne Ebene ohne Tonspur.',
    'pro:pasteFormat': formatHint(items) || 'Wähle eine Ebene für das kopierte Format.',
    group: 'Wähle mindestens zwei entsperrte Ebenen.',
    ungroup: 'Wähle eine entsperrte Gruppe.',
    duplicate: 'Wähle eine oder mehrere Ebenen aus.',
    remove: 'Wähle eine oder mehrere entsperrte Ebenen.',
    'studio:animate': 'Wähle eine einzelne entsperrte Ebene ohne Tonspur.',
    'studio:shadow': 'Wähle zum Beispiel ein Textfeld, Foto oder eine Form.',
    'pro:link': 'Wähle eine einzelne entsperrte Ebene ohne Tonspur.',
    'pro:cells': 'Wähle eine entsperrte Tabelle.',
    'pro:boolean': 'Wähle mindestens zwei entsperrte Formen.',
    'studio:field': 'Wähle ein entsperrtes Textfeld oder Bild.',
    'studio:trim': 'Wähle ein Video oder eine Tonspur.',
    'pro:editQr': 'Wähle einen in CDESIGN erstellten QR-Code.',
    'pro:editSvg': 'Wähle ein importiertes SVG mit erkannten Farben.',
    'pro:fillFrame': 'Wähle einen entsperrten Bildrahmen.',
    'studio:data': 'Wähle eine Tabelle oder ein Diagramm.',
    layername: 'Wähle eine einzelne Ebene.',
    up: 'Wähle eine entsperrte Ebene unter einer anderen.',
    down: 'Wähle eine entsperrte Ebene über einer anderen.',
  }
  const inspector = (id, name, reason = prerequisites[id]) => {
    const ctrl = $('#inspector [data-act="' + id + '"]')
    add(
      id,
      name,
      'Auswahl',
      ctrl && !ctrl.disabled
        ? ''
        : ctrl?.disabled && ctrl.title && sourceLabel(ctrl, 'title') !== sourceLabel(ctrl, 'aria-label')
          ? sourceLabel(ctrl, 'title')
          : reason,
    )
  }
  const selectable = history.page.elements.filter((e) => !e.locked && e.type !== 'audio')
  const pic = 'Wähle ein entsperrtes Bild und fülle leere Rahmen zuerst.'
  const text = 'Wähle ein einzelnes, entsperrtes Textfeld ohne Biegung.'
  const many = 'Wähle mindestens zwei sichtbare, entsperrte Ebenen.'
  if (selected) {
    add('inspect', 'Eigenschaften der Auswahl', 'Auswahl', '', 'SlidersHorizontal')
    inspector('duplicate', 'Auswahl duplizieren')
    inspector('arrange', 'Als Raster anordnen', many)
    inspector(
      'distribute',
      'Auf andere Seiten übertragen',
      'Wähle sichtbare Ebenen in einem mehrseitigen Projekt.',
    )
    inspector('crop', 'Bild zuschneiden', pic)
    inspector('pro:copyFormat', 'Format kopieren', 'Wähle eine einzelne grafische Ebene.')
    inspector('pro:pasteFormat', 'Format anwenden')
    inspector('group', 'Gruppieren', many)
    inspector('ungroup', 'Gruppe auflösen', 'Wähle eine entsperrte Gruppe.')
    if (single) {
      add('lock:' + single.id, single.locked ? 'Ebene entsperren' : 'Ebene sperren', 'Auswahl')
      add('visibility:' + single.id, single.visible ? 'Ebene ausblenden' : 'Ebene einblenden', 'Auswahl')
    }
    inspector('remove', 'Auswahl löschen', 'Entsperre die ausgewählten Ebenen.')
  } else {
    add('add:text', 'Text hinzufügen', 'Einfügen', '', 'Type')
    add('image', 'Bild einfügen', 'Einfügen', '', 'ImageIcon')
    add('add:rect', 'Rechteck einfügen', 'Einfügen', '', 'Square')
  }
  add('pro:team', 'Team & Kommentare', 'Zusammenarbeit', '', 'Group')
  add('pages', 'Seitenübersicht', 'Seiten', '', 'PanelsTopLeft')
  add(
    'blankpage',
    'Neue Seite hinzufügen',
    'Seiten',
    history.doc.pages.length >= 100 ? 'Maximal 100 Seiten.' : '',
    'Plus',
  )
  add(
    'copypage',
    'Seite duplizieren',
    'Seiten',
    history.doc.pages.length >= 100 ? 'Maximal 100 Seiten.' : '',
    'Copy',
  )
  add('fit', 'Seite einpassen', 'Ansicht', '', 'Maximize')
  if (context) {
    add('commands', 'Alle Befehle suchen', 'Suchen', '', 'Search')
    return [...commands.values()].filter((c) => !c.reason)
  }
  for (const btn of $$('#file-menu [data-act],header .actions [data-act=preview],nav [data-act^="tool:"]')) {
    const id = btn.dataset.act
    if (id === 'commands') continue
    const tool = id.startsWith('tool:') && tools[id.split(':')[1]]
    add(
      id,
      sourceLabel(btn, 'aria-label'),
      tool ? 'Werkzeuge' : 'Datei',
      btn.disabled ? sourceLabel(btn, 'title') : '',
      tool?.[1] || 'FileJson',
    )
  }
  add('undo', 'Rückgängig', 'Bearbeiten', history.past.length ? '' : 'Noch keine Änderungen.')
  add(
    'redo',
    'Wiederholen',
    'Bearbeiten',
    history.future.length ? '' : 'Mache zuerst eine Änderung rückgängig.',
  )
  add(
    'selectAll',
    'Alle Ebenen auswählen',
    'Auswahl',
    selectable.some((t) => t.visible) ? '' : 'Füge eine sichtbare, entsperrte Ebene ein.',
  )
  add(
    'delpage',
    'Seite löschen',
    'Seiten',
    history.doc.pages.length === 1 ? 'Eine Seite muss erhalten bleiben.' : '',
  )
  add('prev', 'Vorherige Seite', 'Seiten', history.index === 0 ? 'Du bist auf der ersten Seite.' : '')
  add(
    'next',
    'Nächste Seite',
    'Seiten',
    history.index + 1 === history.doc.pages.length ? 'Du bist auf der letzten Seite.' : '',
  )
  for (const [section, entries] of [
    [
      'Einfügen',
      {
        'pro:creative': 'Kreativwerkzeuge',
        'add:text': 'Text hinzufügen',
        image: 'Bild einfügen',
        'pro:frame': 'Bildrahmen einfügen',
        'pro:path': 'Bézierpfad zeichnen',
        'pro:qr': 'QR-Code erstellen',
        'studio:table': 'Tabelle einfügen',
        'studio:chart': 'Diagramm einfügen',
        'add:rect': 'Rechteck einfügen',
        'add:ellipse': 'Ellipse einfügen',
        'add:line': 'Linie einfügen',
        'add:arrow': 'Pfeil einfügen',
        'add:star': 'Stern einfügen',
        'add:triangle': 'Dreieck einfügen',
        'add:polygon': 'Vieleck einfügen',
      },
    ],
    ['Text', { 'pro:find': 'Suchen und Ersetzen', 'pro:fonts': 'Eigene Schriften' }],
    [
      'Business',
      { 'studio:brand': 'Marken verwalten', 'pro:kits': 'Markenpakete', 'studio:series': 'Serie aus CSV' },
    ],
    [
      'Medien',
      {
        'studio:media': 'Video oder Audio einfügen',
        'pro:timeline': 'Zeitleiste und Musik',
        'pro:voice': 'Sprachaufnahme',
        'studio:timing': 'Dauer und Übergang',
        'studio:notes': 'Sprechnotizen',
      },
    ],
    [
      'KI-Studio',
      {
        'studio:ai': 'Design entwerfen',
        'pro:aiSettings': 'KI einrichten',
        'pro:editAI': 'Design per Anweisung bearbeiten',
        'pro:translate': 'Design übersetzen',
        'pro:generate': 'Bild, Grafik oder Video erstellen',
        'studio:draft': 'OpenTempl & MCP',
      },
    ],
    ['Ansicht', { plus: 'Vergrößern', minus: 'Verkleinern', actual: 'Originalgröße' }],
  ])
    for (const [id, name] of Object.entries(entries)) add(id, name, section)
  add('studio:play', 'Alles abspielen', 'Medien', visible)
  add('pro:present', 'Referentenansicht', 'Medien', visible)
  add(
    'studio:auto',
    'Seite animieren',
    'Medien',
    selectable.some((t) => t.visible) ? '' : 'Füge ein sichtbares, entsperrtes Element ein.',
  )
  add(
    'studio:clear',
    'Animationen entfernen',
    'Medien',
    history.page.transition || selectable.some((t) => t.animation && t.animation.kind !== 'none')
      ? ''
      : 'Keine entfernbaren Animationen.',
  )
  inspector('arrange', 'Als Raster anordnen', many)
  inspector(
    'distribute',
    'Auf andere Seiten übertragen',
    'Wähle sichtbare Ebenen in einem mehrseitigen Projekt.',
  )
  inspector('crop', 'Bild zuschneiden', pic)
  const bitmap =
    single?.type === 'image' &&
    !single.locked &&
    single.visible &&
    single.frame !== 'empty' &&
    !single.qr &&
    !single.svg
  const reason = bitmap ? '' : 'Wähle ein sichtbares, entsperrtes Foto ohne SVG oder QR-Code.'
  add('pro:retouch', 'Retusche & Zweiton', 'Bilder', reason)
  add('pro:onDevice', 'Lokale Bildmodelle', 'Bilder', reason)
  inspector('pro:photo', 'Fotowerkzeuge', pic)
  inspector('pro:vision', 'Motiv und Text trennen', pic)
  inspector(
    'toggle:autoFit',
    single?.autoFit ? 'Automatisches Einpassen ausschalten' : 'Text automatisch einpassen',
    text,
  )
  inspector('pro:rich', 'Textstellen formatieren', text)
  add(
    'focus:listStyle',
    'Aufzählung oder Nummerierung',
    'Text',
    single?.type === 'text' && !single.locked && !single.curve ? '' : text,
  )
  for (const [id, name] of Object.entries({
    'pro:copyFormat': 'Format kopieren',
    'pro:pasteFormat': 'Format anwenden',
    group: 'Gruppieren',
    ungroup: 'Gruppe auflösen',
    duplicate: 'Auswahl duplizieren',
    remove: 'Auswahl löschen',
    'studio:animate': 'Element animieren',
    'studio:shadow': 'Schatten einstellen',
    'pro:link': 'PDF-Link bearbeiten',
    'pro:cells': 'Zellen bearbeiten',
    'pro:boolean': 'Formen kombinieren',
    'studio:field': 'Vorlagenfeld einrichten',
    'studio:trim': 'Schnitt und Ton',
    'pro:editQr': 'QR-Code bearbeiten',
    'pro:editSvg': 'SVG-Farben ändern',
    'pro:fillFrame': 'Bildrahmen füllen oder austauschen',
    'studio:data': 'Tabellen- oder Diagrammdaten bearbeiten',
    layername: 'Ebene umbenennen',
    up: 'Nach vorne',
    down: 'Nach hinten',
  }))
    inspector(id, name)
  return [...commands.values()]
}

export function showCommands(ctx) {
  const { context, act, openRight } = ctx
  const entries = catalog(ctx)
  modal(
    context ? (ctx.items.length ? 'Auswahl bearbeiten' : 'Seite bearbeiten') : 'Befehle suchen',
    (context
      ? ''
      : '<label class="command-field">' +
        icon('Search') +
        '<input autocomplete="off" type="search" aria-label="Befehl suchen" aria-controls="command-list" id="command-query" placeholder="z. B. Bild zuschneiden, QR-Code, PDF"></label>') +
      '<div id="command-list"></div>' +
      (context
        ? ''
        : '<small class="command-footer"><span id="command-count" role="status"></span><span>↑ ↓ wählen · ↵ ausführen</span></small>'),
    null,
    context ? 'quick-menu' : 'commands',
  )
  const input = $('#command-query'),
    box = $('#command-list')
  let active
  function select(button) {
    active?.classList.remove('current')
    active = button
    if (input) input.removeAttribute('aria-activedescendant')
    if (!active) return
    active.classList.add('current')
    if (input) input.setAttribute('aria-activedescendant', active.id)
    active.scrollIntoView({ block: 'nearest' })
  }
  const invoke = (id) => {
    const dlg = $('#modal')
    // Keep pop-ups and system pickers in the original click. Presentation
    // replaces the contents of the open dialog, so no close event is queued.
    if (['pro:present', 'open', 'image', 'studio:media', 'pro:fillFrame', 'save'].includes(id)) {
      act(id)
      if (box.isConnected) dlg.close()
      return
    }
    // A previous close event must never abort a new playback or recording.
    dlg.addEventListener(
      'close',
      () => {
        if (!dlg.open) execute(id)
      },
      { once: true },
    )
    dlg.close()
  }
  const execute = (id) => {
    if (id === 'inspect' || id.startsWith('focus:')) {
      openRight()
      const target = id === 'inspect' ? $('#inspector h2') : $('#inspector [data-prop="' + id.slice(6) + '"]')
      target?.scrollIntoView({ block: 'center' })
      if (id !== 'inspect') target?.focus()
    } else {
      act(id)
      if (id === 'toggle:autoFit') {
        openRight()
        $('#fit-info')?.scrollIntoView({ block: 'center' })
      }
    }
  }
  function draw() {
    const terms = normalize(input?.value.trim() || '').split(/\s+/)
    const matches = entries.filter((c) => terms.every((t) => c.search.includes(t)))
    if (terms[0])
      matches.sort(
        (a, b) =>
          Number(normalize(b.name).startsWith(terms[0])) - Number(normalize(a.name).startsWith(terms[0])),
      )
    box.innerHTML =
      matches
        .map(
          (c, i) =>
            '<button id="result-' +
            i +
            '" data-command="' +
            esc(c.id) +
            '" type="button" ' +
            (c.reason ? 'disabled' : '') +
            '>' +
            icon(c.symbol) +
            '<span>' +
            esc(c.name) +
            (c.reason ? '<small>' + esc(c.reason) + '</small>' : '') +
            '</span>' +
            (context ? '' : '<small>' + esc(c.keys || c.section) + '</small>') +
            '</button>',
        )
        .join('') || '<p>Kein Treffer. Versuche ein kürzeres Suchwort.</p>'
    if (input)
      $('#command-count').textContent = matches.length + (matches.length === 1 ? ' Befehl' : ' Befehle')
    box.scrollTop = 0
    select(box.querySelector('button:not(:disabled)'))
  }
  box.onclick = (ev) => {
    const btn = ev.target.closest('button:not(:disabled)')
    if (btn) invoke(btn.dataset.command)
  }
  const form = $('#modal form')
  form.onsubmit = (ev) => {
    ev.preventDefault()
    active?.click()
  }
  form.onkeydown = (ev) => {
    if (ev.key === 'Enter' && ev.target === input) {
      ev.preventDefault()
      active?.click()
      return
    }
    if (!['ArrowDown', 'ArrowUp'].includes(ev.key)) return
    ev.preventDefault()
    const options = [...box.querySelectorAll('button:not(:disabled)')]
    if (!options.length) return
    const next =
      (options.indexOf(active) + (ev.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length
    select(options[next])
    if (ev.target !== input) active.focus()
  }
  box.onfocusin = (ev) => select(ev.target)
  draw()
  if (input) {
    input.oninput = draw
    input.focus()
  } else active?.focus()
}
