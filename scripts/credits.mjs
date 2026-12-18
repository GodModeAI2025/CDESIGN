// The same pinned revisions supply the source links and original copyright notices.
export const projects = [
  {
    name: 'CDESIGN',
    repo: 'GodModeAI2025/CDESIGN',
    author: 'Mark Zimmermann',
    file: 'LICENSE',
    de: 'Eigenständiger Grafikeditor, Benutzeroberfläche und Einzeldatei.',
    en: 'Standalone graphic editor, interface and single-file application.',
  },
  {
    name: 'Canvix',
    repo: 'mir-ashiq/canvix',
    author: 'Ashiq Hussain Mir',
    rev: 'f9ea9caf96d91226b4049f6e168d8aaa1ef2d0fa',
    file: 'src/canvix/LICENSE',
    de: 'Vorlagen und Varianten, Grafikobjekte, 562 Lucide-Symbole, Hilfslinien, Bildfilter, Animationen und Teile des SVG-, PDF- und PowerPoint-Exports. Module wurden für CDESIGN angepasst.',
    en: 'Templates and variants, drawing objects, 562 Lucide icons, snapping, image filters, animations and parts of SVG, PDF and PowerPoint export. Modules were adapted for CDESIGN.',
  },
  {
    name: 'OpenTempl',
    repo: 'noah-thing/opentempl',
    author: 'Noah',
    rev: '015064f1005e63563f73ebe0dfbeb84d90439bcc',
    file: 'src/opentempl/LICENSE',
    de: 'Der integrierte Interpreter liest Entwürfe im OpenTempl-Format. Die Entwurfsprüfung diente als Vorbild für den Designcheck.',
    en: 'The bundled interpreter reads OpenTempl design recipes. The review panel inspired the design check.',
  },
  {
    name: 'OpenDesign',
    repo: 'clawnify/OpenDesign',
    author: 'Clawnify',
    rev: '827839e2a977bcd783c42c2b0f770b5c95bab6b9',
    de: 'Anregungen für wiederverwendbare Felder, Textanpassung und die Zuordnung von Markenfarben nach Helligkeit. Diese Funktionen sind in CDESIGN eigenständig umgesetzt.',
    en: 'Inspired reusable fields, text fitting and matching brand colours by brightness. CDESIGN implements these features independently.',
  },
  {
    name: 'Echo',
    repo: 'GodModeAI2025/Echo',
    author: 'Mark Zimmermann',
    rev: '32fe15268be52aaa821bb3483c2ca942536b23c1',
    de: 'Vorbild für die Verteilung als einzelne HTML-Datei, die Gestaltung der Oberfläche und den Aufbau der Dokumentation.',
    en: 'Inspired the single HTML file distribution, interface design and documentation structure.',
  },
]

const libraries = [
  [
    'onnxruntime-web',
    'ONNX Runtime Web',
    'microsoft/onnxruntime',
    'MIT',
    'Lokale Motivtrennung',
    'Local subject separation',
  ],
  [
    'tesseract.js-core',
    'Tesseract.js Core',
    'naptha/tesseract.js-core',
    'Apache-2.0',
    'Lokale Texterkennung',
    'Local text recognition',
  ],
  ['three', 'Three.js', 'mrdoob/three.js', 'MIT', '3D-Modelle', '3D models'],
  ['konva', 'Konva', 'konvajs/konva', 'MIT', 'Zeichenfläche und Auswahl', 'Canvas and selection'],
  ['paper', 'Paper.js', 'paperjs/paper.js', 'MIT', 'Formoperationen', 'Shape operations'],
  ['lucide', 'Lucide', 'lucide-icons/lucide', 'ISC / MIT (Feather)', 'Symbole', 'Icons'],
  ['pdfjs-dist', 'PDF.js', 'mozilla/pdf.js', 'Apache-2.0', 'PDF-Import', 'PDF import'],
  ['fflate', 'fflate', '101arrowz/fflate', 'MIT', 'ZIP-Dateien', 'ZIP archives'],
  ['gifenc', 'gifenc', 'mattdesl/gifenc', 'MIT', 'GIF-Export', 'GIF export'],
  ['qrcode-generator', 'QR Code Generator', 'kazuhikoarase/qrcode-generator', 'MIT', 'QR-Codes', 'QR codes'],
]

const link = (path, label) =>
  '<a href="https://github.com/' + path + '" target="_blank" rel="noopener noreferrer">' + label + '</a>'

export function projectCredits(lang, dependencies) {
  function list(embedded) {
    return (
      '<ul class="project-credits">' +
      projects
        .filter((p) => Boolean(p.file) === embedded)
        .map(
          (p) =>
            '<li><strong>' +
            link(p.repo, p.name) +
            '</strong> · ' +
            link(p.repo + '/blob/' + (p.rev || 'main') + '/LICENSE', 'MIT') +
            ' · © 2026 ' +
            p.author +
            '<br>' +
            p[lang] +
            '<small>' +
            p.repo +
            (p.rev ? ' · ' + link(p.repo + '/tree/' + p.rev, p.rev.slice(0, 8)) : '') +
            '</small></li>',
        )
        .join('') +
      '</ul>'
    )
  }
  const en = lang === 'en'
  const heading = (de, english) => '<h2>' + (en ? english : de) + '</h2>'
  const packages = libraries
    .map(([id, name, repo, license, purpose, purposeEn]) => {
      if (!dependencies[id]) throw Error('Missing dependency in credits: ' + id)
      return (
        '<li>' +
        link(repo, name) +
        ' ' +
        dependencies[id] +
        ' · ' +
        (en ? purposeEn : purpose) +
        ' · ' +
        license +
        '</li>'
      )
    })
    .join('')
  return (
    heading('Enthaltener Code und Vorlagen', 'Included software and templates') +
    list(true) +
    heading('Ideen und Gestaltungsvorbilder', 'Ideas and design references') +
    list(false) +
    heading('Bibliotheken und Schriften', 'Libraries and fonts') +
    '<ul>' +
    packages +
    '<li>' +
    link('fontsource/font-files', 'Fontsource') +
    ' · ' +
    (en
      ? '51 font families under OFL-1.1 and Luckiest Guy under Apache-2.0'
      : '51 Schriftfamilien unter OFL-1.1 und Luckiest Guy unter Apache-2.0') +
    '</li></ul>'
  )
}
