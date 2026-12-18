// Fit common document fonts to the offline catalog. No network font loading.
function family(name = '') {
  const clean = String(name)
    .replace(/^[A-Z]{6}\+/, '')
    .replace(/[-, ]?(bold|italic|oblique|regular|medium|semibold|mt)+$/i, '')
    .replace(/[^a-z0-9]/gi, '')
    .toLowerCase()
  return (
    __FONTS__.find((f) => f.replaceAll(' ', '').toLowerCase() === clean) ||
    (/courier|mono|consolas|menlo|typewriter/i.test(name)
      ? 'DM Mono'
      : /times|georgia|cambria|garamond|baskerville|^serif$/i.test(name)
        ? 'Lora'
        : /calibri|aptos/i.test(name)
          ? 'DM Sans'
          : 'Inter')
  )
}
export async function pdfStyles(page, ops, styles) {
  const list = await page.getOperatorList()
  const stack = [],
    tracks = new Map()
  let state = { fill: '#000000', font: '' }
  for (let i = 0; i < list.fnArray.length; i++) {
    const op = list.fnArray[i],
      args = list.argsArray[i]
    if (op === ops.save || op === ops.paintFormXObjectBegin) stack.push({ ...state })
    else if (op === ops.restore || op === ops.paintFormXObjectEnd) state = stack.pop() || state
    else if (op === ops.setFont) state.font = args[0]
    else if (op === ops.setFillRGBColor && /^#[0-9a-f]{6}$/i.test(args[0])) state.fill = args[0]
    else if (op === ops.showText && state.font) {
      let length = 0
      for (const glyph of args[0])
        if (glyph?.unicode) length += glyph.unicode.normalize('NFKC').replace(/\s/g, '').length
      if (!length) continue
      if (!tracks.has(state.font)) tracks.set(state.font, { index: 0, pieces: [] })
      const { pieces } = tracks.get(state.font)
      const last = pieces.at(-1)
      if (last?.fill === state.fill) last.length += length
      else pieces.push({ fill: state.fill, length })
    }
  }
  return (item) => {
    const font = page.commonObjs.has(item.fontName) ? page.commonObjs.get(item.fontName) : null
    const name =
      font?.name ||
      font?.systemFontInfo?.baseFontName ||
      font?.fallbackName ||
      styles[item.fontName]?.fontFamily
    const bold = !!(font?.bold || font?.black || /bold|black|heavy/i.test(name))
    const italic = !!(font?.italic || /italic|oblique/i.test(name))
    const track = tracks.get(item.fontName)
    const fill = track?.pieces[track.index]?.fill || '#000000'
    const res = { fontFamily: family(name), bold, italic, fill }
    if (!track) return res
    const runs = []
    for (let i = 0; i < item.str.length; i++) {
      const part = track.pieces[track.index]
      if (!part) break
      if (part.fill !== fill) {
        const prev = runs.at(-1)
        if (prev?.end === i && prev.fill === part.fill) prev.end++
        else runs.push({ fill: part.fill, bold, italic, start: i, end: i + 1 })
      }
      if (!/\s/.test(item.str[i])) part.length -= item.str[i].normalize('NFKC').length
      if (part.length <= 0) track.index++
    }
    if (runs.length && runs.length <= 100) res.runs = runs
    return res
  }
}

const all = (n, k) => Array.from(n?.getElementsByTagNameNS('*', k) || [])
const first = (n, k) => all(n, k)[0]
const child = (n, k) => Array.from(n?.children || []).find((c) => c.localName === k)
export function placeholder(shape, tree) {
  const ph = first(shape, 'ph')
  if (!ph || !tree) return
  const idx = ph.getAttribute('idx') || '0',
    kind = ph.getAttribute('type') || 'obj'
  const shapes = all(tree, 'sp').filter((s) => first(s, 'ph'))
  return (
    shapes.find((s) => (first(s, 'ph').getAttribute('idx') || '0') === idx) ||
    shapes.find((s) => first(s, 'ph').getAttribute('type') === kind)
  )
}
export function pptText(node, layout, master, color, scale) {
  let text = '',
    base
  const runs = []
  const paras = all(node, 'p')
  for (const [i, p] of paras.entries()) {
    if (i) text += '\n'
    const pPr = child(p, 'pPr')
    const level = 'lvl' + (1 + Number(pPr?.getAttribute('lvl') || 0)) + 'pPr'
    const defaults = [
      child(pPr, 'defRPr'),
      ...[node, layout, master].map((n) => first(first(n, level), 'defRPr') || first(n, 'defRPr')),
    ].filter(Boolean)
    for (const run of p.children) {
      if (run.localName === 'br') {
        text += '\n'
        continue
      }
      const content = first(run, 't')?.textContent
      if (!content) continue
      const specs = [child(run, 'rPr'), ...defaults].filter(Boolean)
      const attr = (k) => specs.find((n) => n.hasAttribute(k))?.getAttribute(k)
      const yes = (k) => ['1', 'true', 'on'].includes(attr(k))
      const face = specs.map((r) => first(r, 'latin')?.getAttribute('typeface')).find(Boolean)
      const style = {
        fontSize: Math.min(4000, Math.max(1, (Number(attr('sz')) || 1800) * 127 * scale)),
        fontFamily: family(face),
        bold: yes('b'),
        italic: yes('i'),
        underline: !['none', undefined].includes(attr('u')),
        strike: ['sngStrike', 'dblStrike'].includes(attr('strike')),
        fill: color(
          specs.find((n) => first(n, 'solidFill')),
          '#161622',
        ),
      }
      base ||= style
      const start = text.length
      text += content
      if (Object.keys(style).some((k) => style[k] !== base[k])) {
        const prev = runs.at(-1)
        if (prev && prev.end === start && Object.keys(style).every((k) => prev[k] === style[k]))
          prev.end = text.length
        else runs.push({ ...style, start, end: text.length })
      }
    }
  }
  const props = first(node, 'pPr')
  const lineHeight = Number(first(first(props, 'lnSpc'), 'spcPct')?.getAttribute('val')) / 100000
  const rtl = ['1', 'true'].includes(props?.getAttribute('rtl'))
  const listStyle = first(node, 'buAutoNum') ? 'number' : first(node, 'buChar') ? 'bullet' : undefined
  const fit = first(node, 'normAutofit')?.hasAttribute('fontScale')
  return {
    text,
    ...base,
    ...(runs.length ? { runs: runs.slice(0, 100) } : {}),
    align:
      { ctr: 'center', r: 'right', just: 'justify', justLow: 'justify' }[props?.getAttribute('algn')] ||
      'left',
    ...(lineHeight >= 0.1 && lineHeight <= 10 ? { lineHeight } : {}),
    ...(rtl ? { direction: 'rtl' } : {}),
    ...(listStyle ? { listStyle } : {}),
    ...(fit ? { autoFit: true, maxLines: Math.min(100, Math.max(1, paras.length)) } : {}),
  }
}
