// Use the same advances as Konva.Text. Measure after each text, box or font change.
// The project's fontSize and each run's fontSize always remain the authored maxima.
let context
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null
function browserMeasure(text, style) {
  context ||= document.createElement('canvas').getContext('2d')
  context.font = style.fontStyle + ' normal ' + style.fontSize + 'px "' + style.fontFamily + '"'
  return context.measureText(text).width
}

export function formattedText(e) {
  return (
    e.type === 'text' && !e.curve && (e.autoFit || e.runs?.length || (e.listStyle && e.listStyle !== 'none'))
  )
}

// Offsets stay in the original UTF-16 string, even when uppercasing changes length.
function breaks(text) {
  const values = [0]
  if (segmenter) {
    for (const { index, segment } of segmenter.segment(text)) values.push(index + segment.length)
  } else {
    for (const char of text) values.push(values.at(-1) + char.length)
  }
  return values
}

function paragraphs(e) {
  const out = []
  let index = 0,
    number = 0
  for (const text of e.text.split('\n')) {
    if (text.trim()) number++
    const marker = !text.trim()
      ? ''
      : e.listStyle === 'number'
        ? number + '.'
        : e.listStyle === 'bullet'
          ? '•'
          : ''
    out.push({ text, marker, index, stops: breaks(text) })
    index += text.length + 1
  }
  return out
}

function ranges(e) {
  const runs = e.runs || []
  const edges = [...new Set([0, ...runs.flatMap((r) => [r.start, r.end]), e.text.length])].sort(
    (a, b) => a - b,
  )
  return edges.slice(1).map((end, i) => {
    const start = edges[i]
    return { start, end, style: runs.findLast((r) => start >= r.start && start < r.end) || e }
  })
}

export function textLayout(e, measure = browserMeasure) {
  const blocks = paragraphs(e)
  const spans = ranges(e)
  const limit = e.maxLines ?? 1
  // Hard line breaks are authored content. Never discard an item to meet a limit.
  const allowed = Math.max(limit, blocks.length)
  const max = e.fontSize
  const space = e.letterSpacing || 0
  const count = blocks.reduce((n, p) => n + Number(!!p.marker), 0)
  function compose(size, checkOnly = false) {
    const scale = size / max
    const styles = new Map()
    function styleOf(r) {
      if (!styles.has(r))
        styles.set(r, {
          fontSize: (r.fontSize || max) * scale,
          fontStyle: [r.bold ? 'bold' : '', r.italic ? 'italic' : ''].join(' ').trim() || 'normal',
          fontFamily: r.fontFamily || e.fontFamily,
          fill: r.fill,
          letterSpacing: space * scale,
          textDecoration: [
            (r.underline ?? e.underline) ? 'underline' : '',
            (r.strike ?? e.strike) ? 'line-through' : '',
          ]
            .join(' ')
            .trim(),
        })
      return styles.get(r)
    }
    const base = styleOf(e)
    function width(text, style) {
      const n = style.letterSpacing ? breaks(text).length - 1 : 0
      return Math.max(0, measure(text, style) + n * style.letterSpacing)
    }
    let indent = 0
    if (count) {
      const widest = e.listStyle === 'number' ? String(count) + '.' : '•'
      indent = width(widest, base) + size * 0.42
    }
    const available = Math.max(0, e.width - indent)
    const rows = []
    let height = 0,
      overflow = false
    for (const { text, marker, index, stops } of blocks) {
      let lo = 0
      // Ignore indentation before a list item, leaving the original offsets intact.
      if (marker) while (lo < stops.length - 1 && /\s/.test(text[stops[lo]])) lo++
      const paragraphStart = lo
      do {
        const first = lo === paragraphStart
        const start = index + stops[lo]
        function line(end) {
          const parts = []
          let advance = 0,
            largest = 0
          for (const span of spans) {
            if (span.start >= end) break
            if (span.end <= start) continue
            const slice = e.text.slice(Math.max(start, span.start), Math.min(end, span.end))
            const word = e.uppercase ? slice.toUpperCase() : slice
            const style = styleOf(span.style)
            parts.push({ x: advance, text: word, style, base: span.style === e })
            advance += width(word, style)
            largest = Math.max(largest, style.fontSize)
          }
          return { parts, advance, largest }
        }
        // Exponential search bounds the work for long pasted strings in narrow boxes.
        let end = lo,
          step = 1
        const last = stops.length - 1
        while (end < last) {
          const probe = Math.min(last, lo + step)
          if (line(index + stops[probe]).advance > available) break
          end = probe
          step *= 2
        }
        if (end < last) {
          let high = Math.min(last, lo + step)
          while (high - end > 1) {
            const mid = Math.floor((high + end) / 2)
            if (line(index + stops[mid]).advance <= available) end = mid
            else high = mid
          }
          if (end === lo) end++
          // Prefer whole words. Within one long word, split at a grapheme boundary.
          if (end < last && !/\s/.test(text[stops[end]])) {
            for (let i = end; i > lo; i--) {
              if (/[\s-]/.test(text[stops[i] - 1])) {
                end = i
                break
              }
            }
          }
        }
        const raw = text.slice(stops[lo], stops[end]).trimEnd()
        const { parts, advance, largest } = line(start + raw.length)
        const bullet = first ? marker : ''
        const rowSize = Math.max(largest || size, bullet ? size : 0)
        const align = e.align === 'center' ? 0.5 : e.align === 'right' ? 1 : 0
        const dx = indent + Math.max(0, available - advance) * align
        for (const part of parts) {
          part.x += dx
          part.y = height + (rowSize - part.style.fontSize) * 0.87
        }
        if (bullet)
          parts.unshift({
            text: bullet,
            style: base,
            base: true,
            x: dx - width(bullet, base) - size * 0.42,
            y: height + (rowSize - size) * 0.87,
          })
        rows.push({ parts, marker: bullet, start, end: start + raw.length, width: advance + indent })
        height += rowSize * e.lineHeight
        if (advance + indent > e.width + 0.01 || height > e.height + 0.01 || rows.length > allowed)
          overflow = true
        if (checkOnly && overflow) return null
        lo = end
        while (lo < last && /\s/.test(text[stops[lo]])) lo++
      } while (lo < stops.length - 1)
    }
    return {
      fontSize: size,
      rows,
      height,
      overflow: e.autoFit && overflow,
      extraBreaks: e.autoFit && blocks.length > limit,
    }
  }
  if (!e.autoFit) return compose(max)
  const full = compose(max, true)
  if (full) return full
  let low = 10,
    high = Math.ceil(max * 10)
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2)
    if (compose(mid / 10, true)) low = mid
    else high = mid
  }
  return compose(low / 10)
}
