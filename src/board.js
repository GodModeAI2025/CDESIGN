import Konva from 'konva'
import { beginSelection, enableGestures } from './gestures.js'
import { computeSnap } from './canvix/editor-utils.ts'
import { createStrokeElement } from './canvix/types.ts'
import { paint } from './render.js'
import { clamp, resizeElement, round } from './model.js'

const $ = (q) => document.querySelector(q)
const pad = 36
Konva.pixelRatio = Math.min(devicePixelRatio, 2)
export class Board {
  constructor(history, events) {
    this.history = history
    this.events = events
    this.stage = new Konva.Stage({ container: 'stage', width: 1, height: 1 })
    this.design = new Konva.Layer()
    this.overlay = new Konva.Layer()
    this.stage.add(this.design, this.overlay)
    this.guides = new Konva.Group({ listening: false })
    this.handles = new Konva.Transformer({
      flipEnabled: false,
      rotateAnchorOffset: 24,
      borderStroke: '#6741ed',
      anchorStroke: '#6040df',
      anchorCornerRadius: 4,
      anchorSize: matchMedia('(pointer:coarse)').matches ? 13 : 9,
      ignoreStroke: true,
      rotateAnchorCursor: 'grab',
      padding: 2,
      boundBoxFunc: (prev, next) =>
        (Math.abs(prev.width) > 2 && Math.abs(next.width) < 2) ||
        (Math.abs(prev.height) > 2 && Math.abs(next.height) < 2)
          ? prev
          : next,
    })
    this.grid = new Konva.Group({ listening: false })
    this.overlay.add(this.grid, this.guides, this.handles)
    enableGestures(this)
    this.stage.on('mousedown touchstart', (e) => {
      if (e.evt.button === 2) {
        if (e.target === this.stage) this.events.select(null)
        return
      }
      if (this.brush) return this.beginStroke()
      if (e.target !== this.stage) return
      if (e.type === 'mousedown' && e.evt.button === 0) beginSelection(this, e.evt)
      else this.events.select(null)
    })
    this.stage.on('mousemove touchmove', () => this.moveStroke())
    this.stage.on('mouseup touchend mouseleave touchcancel', () => this.finishStroke())
    this.stage.on('mouseover', (ev) => {
      if (!this.brush) $('#stage').style.cursor = ev.target === this.stage ? 'default' : 'move'
    })
    this.stage.on('mouseout', () => {
      if (!this.brush) $('#stage').style.cursor = 'default'
    })
    this.zoom = null
    new ResizeObserver(() => this.fit()).observe($('#view'))
  }
  fit() {
    const view = $('#view')
    const css = getComputedStyle($('#surface'))
    const w = view.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)
    const h = view.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom)
    const { width, height } = this.history.doc
    this.scale = this.zoom ?? Math.max(0.01, Math.min(w / width, h / height))
    const sw = width * this.scale,
      sh = height * this.scale
    $('#sheet').style.width = sw + 'px'
    $('#sheet').style.height = sh + 'px'
    $('#page-actions').hidden = sw < 210
    $('#page-name').hidden = sw < 90
    this.stage.size({ width: Math.ceil(sw) + pad * 2, height: Math.ceil(sh) + pad * 2 })
    this.design.position({ x: pad, y: pad })
    this.design.scale({ x: this.scale, y: this.scale })
    this.layout()
    this.handles.forceUpdate()
    this.onTeamChange?.()
    $('#percent').textContent = Math.round(this.scale * 100) + ' %'
    const zoomPercent = Math.round(this.scale * 100)
    $('#magnify').min = Math.min(10, zoomPercent)
    $('#magnify').max = Math.max(200, zoomPercent)
    $('#magnify').value = zoomPercent
  }
  layout() {
    this.grid.destroyChildren()
    const { layout: l, width, height } = this.history.doc
    $('#sheet').classList.toggle('has-rulers', !!l?.rulers)
    if (!l) return
    for (const axis of ['x', 'y']) {
      const horizontal = axis === 'x',
        size = horizontal ? width : height,
        other = horizontal ? height : width
      const mark = (n, start, end, color) => {
        const v = pad + n * this.scale
        this.grid.add(
          new Konva.Line({
            stroke: color,
            strokeWidth: 1,
            points: horizontal ? [v, start, v, end] : [start, v, end, v],
          }),
        )
      }
      if (l.grid)
        for (let n = l.spacing; n < size; n += l.spacing) mark(n, pad, pad + other * this.scale, '#563bb837')
      if (l.rulers) {
        const step =
          [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((v) => v * this.scale >= 42) || 5000
        for (let i = 0; (i * step) / 5 <= size; i++) {
          const n = (i * step) / 5,
            v = pad + n * this.scale
          mark(n, pad - (i % 5 ? 4 : 8), pad, '#766f90')
          if (!(i % 5))
            this.grid.add(
              new Konva.Text({
                text: String(n),
                fontSize: 10,
                fill: '#625d75',
                x: horizontal ? v + 2 : pad - 21,
                y: horizontal ? pad - 20 : v - 2,
                rotation: horizontal ? 0 : -90,
              }),
            )
        }
      }
      for (const n of l[axis]) if (n <= size) mark(n, pad - 4, pad + other * this.scale, '#00a4dc')
    }
  }
  magnify(value) {
    const { width, height } = this.history.doc
    // Limit both texture dimension and total pixels on high-DPI displays.
    const max = Math.min(
      8,
      7500 / Math.max(width, height) / Konva.pixelRatio,
      Math.sqrt(10000000 / width / height) / Konva.pixelRatio,
    )
    this.zoom = value === null ? null : clamp(value, 0.01, max)
    this.fit()
    const view = $('#view')
    view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2
    view.scrollTop = (view.scrollHeight - view.clientHeight) / 2
  }
  draw(id) {
    const { doc, page } = this.history
    this.layout()
    this.handles.nodes([])
    this.design.destroyChildren()
    const { content, nodes } = paint(
      doc,
      page,
      Math.min(1.5, Math.max(0.7, this.scale * devicePixelRatio)),
      !this.brush,
    )
    this.design.add(content)
    this.nodes = nodes
    const frozen = new Set(page.elements.filter((e) => e.groupId && e.locked).map((e) => e.groupId))
    for (const e of page.elements) {
      const node = nodes.get(e.id)
      if (!node || e.locked || this.brush) continue
      if (frozen.has(e.groupId)) {
        node.draggable(false)
        node.listening(false)
        continue
      }
      node.on('mousedown touchstart', (ev) => {
        const multi = ev.evt.shiftKey || ev.evt.metaKey || ev.evt.ctrlKey
        if (multi || !this.events.ids().includes(e.id)) this.events.select(e.id, false, multi)
      })
      node.on('dblclick dbltap', () => this.events.edit(e.id))
      node.on('dragstart', () => {
        if (!this.events.ids().includes(e.id)) this.events.select(e.id)
      })
      node.on('dragmove', (ev) => {
        this.guides.destroyChildren()
        if (ev.evt?.altKey || e.rotation !== 0 || this.handles.nodes().length > 1) return
        const rect = (n) => n.getClientRect({ relativeTo: this.design, skipStroke: true })
        const others = [...nodes.values()].filter((n) => n !== node).map(rect)
        const l = doc.layout
        if (l?.snap)
          for (const axis of ['x', 'y']) {
            const values = [...l[axis]]
            if (l.grid) values.push(Math.round(rect(node)[axis] / l.spacing) * l.spacing)
            for (const pos of values)
              others.unshift({
                width: 0,
                height: 0,
                x: axis === 'x' ? pos : -100000,
                y: axis === 'y' ? pos : -100000,
              })
          }
        const { dx, dy, guides } = computeSnap({ ...rect(node), rotation: 0 }, others, doc)
        node.move({ x: dx, y: dy })
        for (const g of guides) {
          const v = pad + this.scale * g.position
          this.guides.add(
            new Konva.Line({
              stroke: '#f02ca6',
              strokeWidth: 1,
              points:
                g.axis === 'x'
                  ? [v, pad, v, pad + doc.height * this.scale]
                  : [pad, v, pad + doc.width * this.scale, v],
            }),
          )
        }
      })
      node.on('dragend transformend', (ev) => {
        this.guides.destroyChildren()
        if (this.pending) return
        this.pending = true
        queueMicrotask(() => {
          this.pending = false
          if (nodes !== this.nodes) return
          const changed = this.handles
            .nodes()
            .map((n) => ({ element: page.elements.find((el) => el.id === n.id()), n }))
          if (
            !changed.length ||
            changed.some(({ element: t, n }) => t.width * n.scaleX() > 50000 || t.height * n.scaleY() > 50000)
          )
            return this.draw(e.id)
          this.history.record()
          for (const { element: t, n } of changed) {
            const sx = n.scaleX(),
              sy = n.scaleY()
            if (ev.type === 'transformend') {
              if (changed.length === 1 && t.type === 'text' && t.autoFit) {
                t.width = Math.max(1, round(t.width * sx))
                t.height = Math.max(1, round(t.height * sy))
              } else resizeElement(t, t.width * sx, t.height * sy)
            }
            t.x = round(n.x() - n.offsetX() * sx)
            t.y = round(n.y() - n.offsetY() * sy)
            t.rotation = round(n.rotation())
          }
          this.events.commit()
        })
      })
    }
    const model = page.elements.find((e) => e.type === 'sculpture' && e.visible)
    $('#stage').dataset.renderer = model
      ? nodes.get(model.id).getChildren()[0].image().dataset.renderer
      : '2D'
    this.select(id)
  }
  select(id) {
    const selected = this.events
      .ids()
      .map((key) => this.nodes?.get(key))
      .filter((n) => n?.draggable())
    const element = this.history.page.elements.find((e) => e.id === id)
    const anchors =
      selected.length === 1 && element?.type === 'line'
        ? element.width
          ? ['middle-left', 'middle-right']
          : ['top-center', 'bottom-center']
        : [
            'top-left',
            'top-center',
            'top-right',
            'middle-right',
            'middle-left',
            'bottom-left',
            'bottom-center',
            'bottom-right',
          ]
    this.handles.enabledAnchors(anchors)
    this.handles.nodes(selected)
    this.onTeamChange?.()
    this.handles.keepRatio(true)
    if (selected.length > 1)
      this.handles.enabledAnchors(['top-left', 'top-right', 'bottom-left', 'bottom-right'])
  }
  setBrush(value) {
    this.brush = value
    $('#stage').style.cursor = value ? 'crosshair' : 'default'
  }
  point() {
    const p = this.design.getRelativePointerPosition()
    return [Math.round(p.x), Math.round(p.y)]
  }
  beginStroke() {
    const points = this.point()
    this.stroke = new Konva.Line({
      points,
      stroke: this.brush.color,
      strokeWidth: this.brush.size,
      lineCap: 'round',
      lineJoin: 'round',
      tension: 0.25,
    })
    this.design.getChildren()[0].add(this.stroke)
  }
  moveStroke() {
    if (!this.stroke) return
    const points = this.stroke.points()
    const [x, y] = this.point()
    if (points.length >= 50000 || Math.hypot(x - points.at(-2), y - points.at(-1)) < 2) return
    this.stroke.points([...points, x, y])
  }
  finishStroke() {
    if (!this.stroke) return
    const points = this.stroke.points()
    this.stroke.destroy()
    this.stroke = null
    if (points.length < 4) points.push(points[0] + 1, points[1] + 1)
    const xs = points.filter((_, i) => !(i % 2)),
      ys = points.filter((_, i) => i % 2)
    const x = Math.min(...xs),
      y = Math.min(...ys)
    this.events.stroke(
      createStrokeElement({
        x,
        y,
        width: Math.max(...xs) - x || 1,
        height: Math.max(...ys) - y || 1,
        stroke: this.brush.color,
        strokeWidth: this.brush.size,
        points: points.map((v, i) => v - (i % 2 ? y : x)),
      }),
    )
  }
}
