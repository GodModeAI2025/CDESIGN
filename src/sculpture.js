import {
  Curve,
  Vector3,
  Matrix4,
  TubeGeometry,
  SphereGeometry,
  TorusGeometry,
  BufferAttribute,
  Mesh,
  Scene,
  OrthographicCamera,
  ShaderMaterial,
  WebGLRenderer,
  Euler,
  DoubleSide,
} from 'three'

export const forms = {
  knot: 'Knoten',
  twist: 'Schleife',
  ring: 'Ring',
  bloom: 'Blüte',
  orb: 'Kugel',
  coil: 'Spirale',
}
export const palettes = {
  Prisma: ['#1425b5', '#393cff', '#8825f6', '#e337cd', '#ff4160', '#ff7927'],
  Lagune: ['#091865', '#004ce0', '#009beb', '#00dfce', '#b4ff81'],
  Lava: ['#6d0f88', '#ff133d', '#ff5e1b', '#ffcf17', '#fff5a9'],
  Chrom: ['#2d3349', '#8992a6', '#eef7ff', '#b3caff', '#ced5ed'],
  Bonbon: ['#fe5043', '#ff7e9b', '#ffb8ed', '#cf93ff', '#9688fa'],
  Moos: ['#09312d', '#156d40', '#7fc03c', '#defb39', '#f8f4be'],
}

const tau = 2 * Math.PI
class Loop extends Curve {
  constructor(kind) {
    super()
    this.kind = kind
  }
  getPoint(t, v = new Vector3()) {
    const u = t * tau,
      c = Math.cos,
      s = Math.sin
    if (this.kind === 'twist') return v.set(1.32 * c(u), 0.76 * s(2 * u), 0.58 * s(u))
    if (this.kind === 'coil') return v.set(2.5 * t - 1.25, 0.75 * c(3.5 * u), 0.75 * s(3.5 * u))
    if (this.kind === 'bloom') {
      const r = 1 + 0.29 * c(6 * u)
      return v.set(r * c(u), r * s(u), 0.36 * s(6 * u))
    }
    const r = 1 + 0.48 * c(3 * u)
    return v.set(r * c(2 * u), r * s(2 * u), 0.62 * s(3 * u))
  }
}

function geometry(kind, detail) {
  if (kind === 'orb') return new SphereGeometry(1, detail * 2, detail)
  if (kind === 'ring') return new TorusGeometry(1, 0.49, detail, detail * 3)
  const radius = { knot: 0.405, twist: 0.44, bloom: 0.32, coil: 0.33 }[kind]
  return new TubeGeometry(new Loop(kind), detail * 6, radius, detail, kind !== 'coil')
}

const clamp = (x) => Math.max(0, Math.min(1, x))
const ramp = (colors) =>
  colors.map((hex) =>
    hex
      .slice(1)
      .match(/../g)
      .map((s) => parseInt(s, 16) / 255),
  )

// Bake studio lighting into the mesh for identical colours in both renderers.
// The ribbed finish modulates highlights along each ring of the sweep.
function prepare({ kind, tilt, turn, roll, palette, finish }, width, height) {
  const mesh = geometry(kind, width < 380 ? 28 : 64)
  mesh.applyMatrix4(
    new Matrix4().makeRotationFromEuler(new Euler(...[tilt, turn, roll].map((a) => (a * tau) / 360))),
  )
  mesh.center()
  mesh.computeBoundingBox()
  const { position: p, normal: n, uv } = mesh.attributes
  const dims = mesh.boundingBox.getSize(new Vector3())
  const scale = 1.96 / Math.max(dims.x, (dims.y * width) / height)
  const colors = ramp(palettes[palette])
  const data = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    p.setXYZ(i, x * scale, (y * scale * width) / height, z * scale)
    const a = n.getX(i),
      b = n.getY(i),
      c = n.getZ(i)
    const depth = clamp(0.5 + z / dims.z)
    const facing = clamp(c)
    const hue = clamp(
      0.49 + (0.84 * x) / dims.x + (0.36 * y) / dims.y + 0.13 * a - 0.072 * b + 0.12 * Math.sin(z * 3),
    )
    const t = hue * (colors.length - 1)
    const j = Math.min(colors.length - 2, Math.floor(t)),
      f = t - j
    const light = clamp(-a * 0.48 + b * 0.73 + c * 0.47)
    const rim = Math.pow(1 - facing, 3)
    const spec =
      Math.pow(clamp(-a * 0.32 + b * 0.53 + c * 0.785), 18) +
      0.75 * Math.pow(clamp(a * 0.65 + b * 0.53 + c * 0.545), 38)
    const satin = finish === 'Satin'
    const shine = (satin ? 0.12 : 0.49) * spec + rim * 0.28 + 0.095 * light ** 2
    const ao = 0.54 + 0.53 * depth
    const k = finish === 'Rillen' ? (kind === 'orb' ? uv.getY(i) : uv.getX(i)) : -1
    const diffuse = (0.62 + 0.49 * light + 0.11 * facing) * ao
    for (let d = 0; d < 3; d++) {
      const channel = colors[j][d] * (1 - f) + colors[j + 1][d] * f
      data[3 * i + d] = channel * diffuse + shine * ao + (d === 2 ? 0.14 * (1 - light) : 0)
    }
    uv.setXY(i, k, clamp((0.55 + 0.45 * b) * ao))
  }
  mesh.setAttribute('tint', new BufferAttribute(data, 3))
  return mesh
}

let renderer
function webgl() {
  if (renderer !== undefined) return renderer
  const canvas = document.createElement('canvas')
  try {
    const context = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    })
    renderer = context ? new WebGLRenderer({ canvas, context, alpha: true, antialias: true }) : null
  } catch {
    renderer = null
  }
  return renderer
}

const material = new ShaderMaterial({
  side: DoubleSide,
  vertexShader: `
    attribute vec3 tint;
    varying vec3 pigment;
    varying vec2 ridge;
    void main() {
      pigment=tint;
      ridge=uv;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader: `
    varying vec3 pigment;
    varying vec2 ridge;
    void main() {
      float phase=ridge.x*904.77868;
      float amp=ridge.x<0.?0.:1.-smoothstep(2.,6.,fwidth(phase));
      float rib=0.5+0.5*sin(phase);
      vec3 color=pigment*(1.-amp*.23*pow(1.-rib,3.))+amp*.21*pow(rib,4.)*ridge.y;
      gl_FragColor=vec4(color,1.);
    }`,
})
const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
camera.position.z = 6

// Orthographic triangle rasterizer for machines without a WebGL2 context.
function software(mesh, ctx, w, h) {
  const { position, tint, uv } = mesh.attributes
  const indices = mesh.index.array,
    xyz = position.array,
    rgb = tint.array
  const image = ctx.createImageData(w, h),
    depth = new Float32Array(w * h).fill(-Infinity)
  for (let i = 0; i < xyz.length; i += 3) {
    xyz[i] = ((xyz[i] + 1) * w) / 2
    xyz[i + 1] = ((1 - xyz[i + 1]) * h) / 2
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3,
      b = indices[i + 1] * 3,
      c = indices[i + 2] * 3
    const x0 = xyz[a],
      x1 = xyz[b],
      x2 = xyz[c],
      y0 = xyz[a + 1],
      y1 = xyz[b + 1],
      y2 = xyz[c + 1]
    const det = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
    if (!det) continue
    for (let y = Math.ceil(Math.min(y0, y1, y2)); y <= Math.max(y0, y1, y2); y++) {
      for (let x = Math.ceil(Math.min(x0, x1, x2)); x <= Math.max(x0, x1, x2); x++) {
        const s = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / det
        const t = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / det
        const u = 1 - s - t,
          idx = y * w + x
        if (s < 0 || t < 0 || u < 0) continue
        const z = s * xyz[a + 2] + t * xyz[b + 2] + u * xyz[c + 2]
        if (z <= depth[idx]) continue
        depth[idx] = z
        const k = s * uv.getX(a / 3) + t * uv.getX(b / 3) + u * uv.getX(c / 3)
        const rib = 0.5 + 0.5 * Math.sin(k * 904.77868)
        const amount = k < 0 ? 0 : Math.min(1, w / 900)
        const gain = 1 - amount * 0.23 * (1 - rib) ** 3
        const shine = amount * 0.21 * rib ** 4 * uv.getY(a / 3)
        for (let d = 0; d < 3; d++)
          image.data[4 * idx + d] =
            255 * (gain * (s * rgb[a + d] + t * rgb[b + d] + u * rgb[c + d]) + shine)
        image.data[4 * idx + 3] = 255
      }
    }
  }
  ctx.putImageData(image, 0, 0)
}

const cache = new Map()
export function sculpture(el, pixelRatio = 1) {
  const { kind, tilt, turn, roll, finish, palette } = el
  const ratio = Math.min(pixelRatio, 3072 / Math.max(el.width, el.height))
  const w = Math.max(2, Math.ceil(el.width * ratio)),
    h = Math.max(2, Math.ceil(el.height * ratio))
  const key = [kind, tilt, turn, roll, finish, palette, w, h].join(':')
  if (cache.has(key)) {
    const hit = cache.get(key)
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const output = document.createElement('canvas')
  output.width = w
  output.height = h
  const ctx = output.getContext('2d')
  const mesh = prepare(el, w, h)
  const gl = webgl()
  if (gl && !gl.getContext().isContextLost()) {
    const scene = new Scene()
    scene.add(new Mesh(mesh, material))
    gl.setSize(w, h, false)
    gl.render(scene, camera)
    ctx.drawImage(gl.domElement, 0, 0)
    output.dataset.renderer = 'WebGL2'
  } else {
    software(mesh, ctx, w, h)
    output.dataset.renderer = 'CPU'
  }
  mesh.dispose()
  cache.set(key, output)
  let pixels = 0
  for (const [id, canvas] of [...cache].reverse()) {
    pixels += canvas.width * canvas.height
    if (pixels > 12e6 || (cache.size > 24 && id === cache.keys().next().value)) cache.delete(id)
  }
  return output
}
