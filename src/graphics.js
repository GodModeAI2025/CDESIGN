import Konva from 'konva'
import { maskPolygon } from './canvix/shapes.ts'
import { tableGeometry } from './canvix/v06-geometry.ts'
import { chartPrimitives } from './canvix/chart-geometry.ts'
import { imageHasFilters, renderFilteredCanvas } from './canvix/image-filters.ts'

// Flood from the perimeter against its dominant corner colour. Isolated
// regions of the same colour inside the subject stay intact.
export function removeMatte(data, w, h, tolerance) {
  const queue = new Uint32Array(w * h),
    seen = new Uint8Array(w * h)
  let read = 0,
    write = 0
  const rgb = (i) => [data[4 * i], data[4 * i + 1], data[4 * i + 2]]
  const corners = [0, w - 1, w * (h - 1), w * h - 1].map(rgb)
  const bg = [0, 1, 2].map((c) => corners.map((p) => p[c]).sort((a, b) => a - b)[1])
  function visit(i) {
    if (seen[i]) return
    seen[i] = 1
    const p = 4 * i
    const dist = Math.hypot(data[p] - bg[0], data[p + 1] - bg[1], data[p + 2] - bg[2])
    const fade = (dist - 2.5 * tolerance) / 16
    if (data[p + 3] && fade >= 1) return
    data[p + 3] *= Math.max(0, fade)
    queue[write++] = i
  }
  for (let x = 0; x < w; x++) {
    visit(x)
    visit(w * (h - 1) + x)
  }
  for (let y = 0; y < h; y++) {
    visit(w * y)
    visit(w * y + w - 1)
  }
  while (read < write) {
    const i = queue[read++]
    if (i >= w) visit(i - w)
    if (i < w * (h - 1)) visit(i + w)
    if (i % w) visit(i - 1)
    if (i % w < w - 1) visit(i + 1)
  }
}
export function photo(e, src, resolution) {
  const { width: w, height: h } = e
  const factor = Math.min(resolution, 3072 / Math.max(1, w, h))
  const modified = e.frame || e.cutout || e.cropZoom > 1 || (e.mask && e.mask !== 'none')
  if (!modified)
    return imageHasFilters(e)
      ? renderFilteredCanvas(e, src, Math.max(1, w * factor), Math.max(1, h * factor))
      : src
  const c = document.createElement('canvas')
  const W = (c.width = Math.max(1, Math.round(w * factor))),
    H = (c.height = Math.max(1, Math.round(h * factor)))
  const ctx = c.getContext('2d')
  const ratio = Math.max(W / src.width, H / src.height) * (e.cropZoom || 1)
  const sw = W / ratio,
    sh = H / ratio
  ctx.drawImage(
    src,
    ((src.width - sw) * (e.cropX ?? 50)) / 100,
    ((src.height - sh) * (e.cropY ?? 50)) / 100,
    sw,
    sh,
    0,
    0,
    W,
    H,
  )
  if (e.cutout) {
    const data = ctx.getImageData(0, 0, W, H)
    removeMatte(data.data, W, H, e.cutout)
    ctx.putImageData(data, 0, 0)
  }
  if (e.mask && e.mask !== 'none') {
    ctx.globalCompositeOperation = 'destination-in'
    ctx.beginPath()
    for (const [x, y] of maskPolygon(e.mask)) ctx.lineTo((x * W) / 100, (y * H) / 100)
    ctx.closePath()
    ctx.fill()
  }
  return imageHasFilters(e) ? renderFilteredCanvas(e, c, W, H) : c
}
export function dataGraphic(e) {
  const g = new Konva.Group({ clipX: 0, clipY: 0, clipWidth: e.width, clipHeight: e.height })
  if (e.type === 'table') {
    const { colX, colW, rowH } = tableGeometry(e)
    e.cells.forEach((cell, i) => {
      const col = i % e.cols,
        row = Math.floor(i / e.cols),
        x = colX[col],
        y = row * rowH,
        width = colW[col]
      g.add(
        new Konva.Rect({
          x,
          y,
          width,
          height: rowH,
          fill: cell.fill || (row === 0 ? e.headerFill : e.fill),
          stroke: e.borderColor,
          strokeWidth: e.borderWidth,
        }),
      )
      g.add(
        new Konva.Text({
          x,
          y,
          width,
          height: rowH,
          text: cell.text,
          padding: Math.min(width * 0.05, rowH * 0.1),
          fontSize: e.fontSize,
          fontFamily: e.fontFamily,
          fontStyle: (cell.bold ?? row === 0) ? 'bold' : 'normal',
          verticalAlign: 'middle',
          fill: row ? e.textColor : e.headerTextColor,
          ellipsis: true,
        }),
      )
    })
  } else {
    if (e.kind === 'progress') {
      if (e.fill !== 'transparent')
        g.add(new Konva.Rect({ width: e.width, height: e.height, cornerRadius: 12, fill: e.fill }))
      const row = e.height / e.labels.length
      e.labels.forEach((v, i) => {
        const n = e.series[0].values[i]
        g.add(
          new Konva.Text({
            x: 4,
            y: row * i,
            text: v + ' · ' + n + ' %',
            fontSize: Math.min(row * 0.4, e.fontSize),
            fontFamily: e.fontFamily,
            fill: e.textColor,
          }),
        )
        for (const [w, fill] of [
          [1, '#eae8f0'],
          [n / 100, e.series[0].color],
        ])
          g.add(
            new Konva.Rect({
              x: 4,
              y: row * (i + 0.48),
              width: (e.width - 8) * w,
              height: row * 0.3,
              fill,
              cornerRadius: row * 0.09,
            }),
          )
      })
      return g
    }
    const chart =
      e.kind === 'scatter'
        ? {
            ...e,
            series: e.series.map((s) => ({
              ...s,
              values: s.values.flatMap((v, i) => [Number(e.labels[i].replace(',', '.')) || 0, v]),
            })),
          }
        : e.kind === 'pie'
          ? { ...e, kind: 'donut', hole: 0 }
          : e.kind === 'area'
            ? { ...e, kind: 'line' }
            : e
    let slice = 0
    const primitives = chartPrimitives(chart)
    for (const p of primitives) {
      if (e.kind === 'pie' && p.kind === 'text' && !p.text.endsWith('%')) continue
      if (['pie', 'donut'].includes(e.kind) && p.kind === 'arc') {
        const palette = [e.series[0].color, '#139d91', '#f27a52', '#e4b539', '#477beb', '#d44586']
        p.fill = palette[slice++ % palette.length]
        if (e.kind === 'pie') p.rIn = 0
      }
      if (e.kind === 'area' && p.kind === 'polyline') {
        const a = p.points
        const base =
          primitives.find((x) => x.kind === 'line' && x.width === 1.5 && x.y1 === x.y2)?.y1 ??
          e.height - e.fontSize * 2
        g.add(
          new Konva.Line({
            points: [a[0], base, ...a, a.at(-2), base],
            fill: p.stroke,
            opacity: 0.32,
            closed: true,
          }),
        )
      }
      const { x, y, w, h, fill, stroke, strokeWidth } = p
      switch (p.kind) {
        case 'rect':
          g.add(new Konva.Rect({ x, y, width: w, height: h, cornerRadius: p.r, fill, stroke, strokeWidth }))
          break
        case 'circle':
          g.add(new Konva.Circle({ x: p.cx, y: p.cy, radius: p.r, fill, stroke, strokeWidth }))
          break
        case 'line':
        case 'polyline':
          g.add(
            new Konva.Line({
              points: p.points || [p.x1, p.y1, p.x2, p.y2],
              stroke,
              strokeWidth: p.width,
              dash: p.dash,
            }),
          )
          break
        case 'arc':
          g.add(
            new Konva.Arc({
              x: p.cx,
              y: p.cy,
              innerRadius: p.rIn,
              outerRadius: p.rOut,
              angle: ((p.a1 - p.a0) * 180) / Math.PI,
              rotation: (p.a0 * 180) / Math.PI,
              fill,
            }),
          )
          break
        case 'text': {
          const t = new Konva.Text({
            x,
            y: y - p.size * 0.82,
            text: p.text,
            fontFamily: p.family,
            fontSize: p.size,
            fontStyle: p.bold ? 'bold' : 'normal',
            fill,
          })
          t.offsetX(t.width() * (p.anchor === 'end' ? 1 : p.anchor === 'middle' ? 0.5 : 0))
          g.add(t)
        }
      }
    }
  }
  return g
}
