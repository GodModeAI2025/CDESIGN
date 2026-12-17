import Konva from 'konva'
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
    this.overlay.add(this.guides, this.handles)
    this.stage.on('mousedown touchstart', (e) => {
      if (this.brush) return this.beginStroke()
      if (e.target === this.stage) this.events.select(null)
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
    this.handles.forceUpdate()
    $('#percent').textContent = Math.round(this.scale * 100) + ' %'
    $('#magnify').value = Math.round(this.scale * 100)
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
    for (const e of page.elements) {
      const node = nodes.get(e.id)
      if (!node || e.locked || this.brush) continue
      node.on('mousedown touchstart', () => this.events.select(e.id))
      node.on('dblclick dbltap', () => this.events.edit(e.id))
      node.on('dragstart', () => this.events.select(e.id))
      node.on('dragmove', (ev) => {
        this.guides.destroyChildren()
        if (ev.evt?.altKey || e.rotation !== 0) return
        const rect = (n) => n.getClientRect({ relativeTo: this.design, skipStroke: true })
        const others = [...nodes.values()].filter((n) => n !== node).map(rect)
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
        const sx = node.scaleX(),
          sy = node.scaleY()
        const width = round(e.width * sx),
          height = round(e.height * sy)
        if (width > 50000 || height > 50000) {
          this.draw(e.id)
          return
        }
        this.history.record()
        if (ev.type === 'transformend') resizeElement(e, width, height)
        e.x = round(node.x() - node.offsetX() * sx)
        e.y = round(node.y() - node.offsetY() * sy)
        e.rotation = round(node.rotation())
        this.events.commit()
      })
    }
    const model = page.elements.find((e) => e.type === 'sculpture' && e.visible)
    $('#stage').dataset.renderer = model
      ? nodes.get(model.id).getChildren()[0].image().dataset.renderer
      : '2D'
    this.select(id)
  }
  select(id) {
    const node = this.nodes?.get(id)
    const element = this.history.page.elements.find((e) => e.id === id)
    const anchors =
      element?.type === 'line'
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
    this.handles.nodes(node && node.draggable() ? [node] : [])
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
