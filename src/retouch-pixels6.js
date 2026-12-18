import { canvasOf } from './imports.js'

// Coordinates stay in the same working image for every zoom level. A block
// grid anchored at the source origin avoids seams between pixelation strokes.
export function patchBounds({ path, tool, size, pixel }, width, height) {
  let left = width,
    top = height,
    right = 0,
    bottom = 0
  for (let i = 0; i < path.length; i += 2) {
    left = Math.min(left, path[i])
    top = Math.min(top, path[i + 1])
    right = Math.max(right, path[i])
    bottom = Math.max(bottom, path[i + 1])
  }
  const pad = Math.ceil(size / 2) + (tool === 'heal' ? 8 : 1)
  const grid = tool === 'pixel' ? pixel : 1
  const x = Math.max(0, Math.floor((left - pad) / grid) * grid)
  const y = Math.max(0, Math.floor((top - pad) / grid) * grid)
  const w = Math.min(width, Math.ceil((right + pad + 1) / grid) * grid) - x
  const h = Math.min(height, Math.ceil((bottom + pad + 1) / grid) * grid) - y
  return { x, y, w, h }
}

export function paintMask(ctx, { size, path }) {
  ctx.beginPath()
  ctx.arc(path[0] + 0.5, path[1] + 0.5, size / 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.lineWidth = size
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.moveTo(path[0] + 0.5, path[1] + 0.5)
  for (let i = 2; i < path.length; i += 2) ctx.lineTo(path[i] + 0.5, path[i + 1] + 0.5)
  ctx.stroke()
}

// Only unmasked pixels contribute at each coarser scale. Expand the filled
// grid back down, relaxing each level to interpolate across the hole. This
// is a local colour reconstruction, not a way to recover hidden detail.
export function reconstruct(pixels, hole, w, h) {
  if (w * h === 1) throw Error('Lass um die Stelle etwas Hintergrund frei.')
  const sw = Math.ceil(w / 2),
    sh = Math.ceil(h / 2)
  const small = new Uint8ClampedArray(sw * sh * 4)
  const missing = new Uint8Array(sw * sh)
  let holes = 0
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const index = (y / 2) * sw + x / 2
      let r = 0,
        g = 0,
        b = 0,
        a = 0,
        count = 0
      for (let j = y; j < Math.min(y + 2, h); j++) {
        for (let i = x; i < Math.min(x + 2, w); i++) {
          const k = j * w + i
          if (hole[k]) continue
          const alpha = pixels[4 * k + 3]
          r += pixels[4 * k] * alpha
          g += pixels[4 * k + 1] * alpha
          b += pixels[4 * k + 2] * alpha
          a += alpha
          count++
        }
      }
      if (!count) {
        missing[index] = 1
        holes++
      } else if (a) {
        small[index * 4] = r / a
        small[index * 4 + 1] = g / a
        small[index * 4 + 2] = b / a
        small[index * 4 + 3] = a / count
      }
    }
  }
  if (holes) reconstruct(small, missing, sw, sh)
  const dest = new Uint32Array(pixels.buffer, pixels.byteOffset, w * h)
  const source = new Uint32Array(small.buffer)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (hole[y * w + x]) dest[y * w + x] = source[(y >> 1) * sw + (x >> 1)]
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < w * h; i++) {
      const k = pass === 0 ? i : w * h - 1 - i
      if (!hole[k]) continue
      const x = k % w
      const l = (x === 0 ? k : k - 1) * 4
      const r = (x === w - 1 ? k : k + 1) * 4
      const u = (k < w ? k : k - w) * 4
      const d = (k >= w * (h - 1) ? k : k + w) * 4
      const a = pixels[l + 3] + pixels[r + 3] + pixels[u + 3] + pixels[d + 3]
      if (a)
        for (let j = 0; j < 3; j++)
          pixels[k * 4 + j] =
            (pixels[l + j] * pixels[l + 3] +
              pixels[r + j] * pixels[r + 3] +
              pixels[u + j] * pixels[u + 3] +
              pixels[d + j] * pixels[d + 3]) /
            a
      pixels[k * 4 + 3] = a / 4
    }
  }
}

// Average just the blocks touched by the brush. Keep the existing alpha
// channel so painting over a cut-out photo cannot create stray opaque pixels.
function pixelate(data, mask, w, h, step) {
  for (let top = 0; top < h; top += step) {
    for (let left = 0; left < w; left += step) {
      const bottom = Math.min(h, top + step),
        right = Math.min(w, left + step)
      let r = 0,
        g = 0,
        b = 0,
        a = 0
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const i = 4 * (y * w + x)
          const alpha = data[i + 3]
          r += data[i] * alpha
          g += data[i + 1] * alpha
          b += data[i + 2] * alpha
          a += alpha
        }
      }
      if (!a) continue
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const i = 4 * (y * w + x)
          if (!mask[i + 3]) continue
          data[i] = r / a
          data[i + 1] = g / a
          data[i + 2] = b / a
        }
      }
    }
  }
}

export function applyStroke(context, original, stroke) {
  const { x, y, w, h } = patchBounds(stroke, original.width, original.height)
  if (w <= 0 || h <= 0) return
  const patch = canvasOf(w, h)
  const ctx = patch.getContext('2d', { willReadFrequently: true })
  ctx.translate(-x, -y)
  paintMask(ctx, stroke)
  const mask = ctx.getImageData(0, 0, w, h).data
  patch.width = patch.height = 0
  const before = context.getImageData(x, y, w, h)
  if (stroke.tool === 'pixel') {
    pixelate(before.data, mask, w, h, stroke.pixel)
    context.putImageData(before, x, y)
    return
  }
  const pixels = before.data
  if (stroke.tool === 'heal') {
    const hole = new Uint8Array(w * h)
    for (let i = 0; i < hole.length; i++) hole[i] = mask[i * 4 + 3] ? 1 : 0
    reconstruct(pixels, hole, w, h)
  } else {
    const source = original.getContext('2d').getImageData(x, y, w, h).data
    for (let i = 0; i < pixels.length; i += 4)
      if (mask[i + 3]) {
        for (let j = 0; j < 4; j++) pixels[i + j] = source[i + j]
      }
  }
  context.putImageData(before, x, y)
}

export function colorize(ctx, w, h, colors) {
  const image = ctx.getImageData(0, 0, w, h)
  const data = image.data
  const [low, high] = colors.map((s) =>
    s
      .slice(1)
      .match(/../g)
      .map((c) => parseInt(c, 16)),
  )
  for (let i = 0; i < data.length; i += 4) {
    const l = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
    for (let j = 0; j < 3; j++) data[i + j] = low[j] * (1 - l) + high[j] * l
  }
  ctx.putImageData(image, 0, 0)
}

export function sampleTones(original) {
  const tiny = canvasOf(48, 48)
  const ctx = tiny.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(original, 0, 0, 48, 48)
  const data = ctx.getImageData(0, 0, 48, 48).data
  const samples = []
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3] > 64)
      samples.push({
        l: 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2],
        color: '#' + [data[i], data[i + 1], data[i + 2]].map((c) => c.toString(16).padStart(2, '0')).join(''),
      })
  samples.sort((a, b) => a.l - b.l)
  if (!samples.length) return ['#181037', '#ffba8d']
  const dark = samples[Math.floor(samples.length * 0.08)],
    light = samples[Math.floor(samples.length * 0.92)]
  return light.l - dark.l < 35 ? ['#181037', '#ffba8d'] : [dark.color, light.color]
}
