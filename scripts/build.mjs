import { projects, projectCredits } from './credits.mjs'
import { build } from 'esbuild'
import { readFileSync as read, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

const load = (path) => read(path, 'utf8')
const { dependencies } = JSON.parse(load('package.json'))
const licenses = projects.filter((p) => p.file).map((p) =>
  p.name + (p.rev ? ' · ' + p.rev : '') + '\n' + load(p.file),
)
const faces = [],
  fonts = []
for (const [id, version] of Object.entries(dependencies).sort()) {
  const dir = 'node_modules/' + id
  const license = ['LICENSE', 'LICENSE.txt', 'LICENSE.md'].find((f) => existsSync(dir + '/' + f))
  const terms =
    id === 'qrcode-generator'
      ? load('src/canvix/LICENSE').replace('2026 Ashiq Hussain Mir', '2009 Kazuhiko Arase')
      : load(dir + '/' + license)
  licenses.push(id + ' ' + version + '\n' + terms)
  if (!id.startsWith('@fontsource')) continue
  const meta = JSON.parse(load(dir + '/metadata.json'))
  fonts.push(meta.family)
  const variable = id.startsWith('@fontsource-variable')
  const weights = variable ? ['wght'] : [400, 700].filter((n) => meta.weights.includes(n))
  for (const weight of weights) {
    for (const style of ['normal', 'italic']) {
      const path = dir + '/files/' + meta.id + '-latin-' + weight + '-' + style + '.woff2'
      if (style === 'italic' && !existsSync(path)) continue
      const range = variable ? meta.weights.at(0) + ' ' + meta.weights.at(-1) : weight
      faces.push(
        `@font-face{font-family:"${meta.family}";font-weight:${range};font-style:${style};font-display:swap;src:url(data:font/woff2;base64,${read(path).toString('base64')}) format('woff2')}`,
      )
    }
  }
}

const shared = { bundle: true, write: false, minify: true, legalComments: 'inline', target: 'es2022' }
const {
  outputFiles: [js],
} = await build({
  ...shared,
  logOverride: { 'empty-import-meta': 'silent' },
  entryPoints: ['src/start.js'],
  alias: { '@/lib': resolve('src/canvix') },
  define: { __FONTS__: JSON.stringify(fonts.sort()) },
})
const {
  outputFiles: [css],
} = await build({ ...shared, entryPoints: ['src/style.css'] })
const html = load('src/index.html')
  .replace('<!--LEGAL-->', () => load('src/legal.html'))
  .replace('<!--LEGAL-EN-->', () => load('src/legal-en.html'))
  .replace('<!--CREDITS-DE-->', () => projectCredits('de', dependencies))
  .replace('<!--CREDITS-EN-->', () => projectCredits('en', dependencies))
  .replaceAll('{{APP_ICON}}', read('icons/cdesign.svg').toString('base64'))
  .replace('{{SMALL_ICON}}', read('icons/cdesign-32.png').toString('base64'))
  .replace('{{TOUCH_ICON}}', read('apple-touch-icon.png').toString('base64'))
  .replace('/*FONTS*/', () => faces.join('\n'))
  .replace('/*CSS*/', () => css.text)
  .replace('/*APP*/', () => js.text.replace(/<\/script/gi, '<\\/script'))
  .replace(
    '<!--LICENSES-->',
    () =>
      '<pre id="licenses">' +
      licenses.join('\n\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</pre>',
  )
writeFileSync('index.html', html)
console.log(
  'index.html · ' +
    (Buffer.byteLength(html) / 1024 ** 2).toFixed(2) +
    ' MiB · ' +
    fonts.length +
    ' Schriftfamilien',
)
