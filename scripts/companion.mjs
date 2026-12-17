import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

function vision(mode, data) {
  if (process.platform !== 'darwin')
    throw Error('Für die lokale Bildanalyse ist macOS mit Vision erforderlich.')
  if (typeof data !== 'string' || !/^data:image\/png;base64,[\w+/]+=*$/.test(data))
    throw Error('PNG erforderlich.')
  return new Promise((resolve, reject) => {
    const child = spawn('swift', [fileURLToPath(new URL('./vision.swift', import.meta.url)), mode], {
      timeout: 120000,
      env: { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR },
    })
    const parts = []
    child.stdout.on('data', (b) => parts.push(b))
    child.stderr.on('data', (b) => process.stderr.write(b))
    child.on('error', reject)
    child.stdin.on('error', reject)
    child.on('close', (code) => {
      if (code !== 0)
        return reject(Error('Vision konnte das Bild nicht analysieren. Prüfe macOS, Motiv und Swift.'))
      try {
        resolve(JSON.parse(Buffer.concat(parts)))
      } catch (e) {
        reject(e)
      }
    })
    child.stdin.end(Buffer.from(data.split(',')[1], 'base64'))
  })
}
export async function generate(mode, input, request = fetch, env = process.env) {
  const models = {
    text: env.CDESIGN_TEXT_MODEL || 'gemini-4-hydrogen',
    image: env.CDESIGN_IMAGE_MODEL || 'gemini-nano-banana-3',
    video: env.CDESIGN_VIDEO_MODEL || 'gemini-omni-1.2-flash',
  }
  if (!Object.hasOwn(models, mode) || typeof input !== 'string' || !input.trim() || input.length > 120000)
    throw Error('Ungültiger Auftrag oder zu viel Text.')
  if (!env.GEMINI_API_KEY) throw Error('GEMINI_API_KEY beim Start des lokalen Dienstes setzen.')
  const r = await request('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    redirect: 'error',
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': env.GEMINI_API_KEY,
      'Api-Revision': '2026-05-20',
    },
    body: JSON.stringify({ model: models[mode], input }),
    signal: AbortSignal.timeout(240000),
  })
  if (!r.ok) throw Error('Der KI-Dienst meldet HTTP ' + r.status + '. Prüfe Modell, Guthaben und Zugang.')
  const answer = await r.json()
  const parts = answer.steps?.filter((s) => s.type === 'model_output').flatMap((s) => s.content || []) || []
  if (mode === 'text') {
    const text = parts
      .filter((p) => p.type === 'text')
      .map((p) => p.text)
      .join('')
    if (!text) throw Error('Keine Textantwort erhalten.')
    return { text }
  }
  const item = parts.find((p) => p.type === mode && p.data)
  if (!item || !/^(image\/(png|jpeg|webp)|video\/(mp4|webm))$/.test(item.mime_type))
    throw Error('Kein kompatibles Medium erhalten.')
  return { mime: item.mime_type, data: item.data }
}
export function companion(token, run = generate) {
  return createServer(async (req, res) => {
    const origin = req.headers.origin
    const send = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(obj))
    }
    if (
      !['https://godmodeai2025.github.io', 'http://127.0.0.1:4173', 'http://localhost:4173', 'null'].includes(
        origin,
      ) ||
      req.url !== '/v3'
    )
      return send(403, {})
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CDESIGN')
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Private-Network', 'true')
    if (req.method === 'OPTIONS') return send(200, {})
    if (req.method !== 'POST' || !token || req.headers['x-cdesign'] !== token)
      return send(403, { error: 'Verbindungscode prüfen.' })
    try {
      const parts = []
      let total = 0
      for await (const b of req) {
        total += b.length
        if (total > 30000000) throw Error('Eingabe zu groß.')
        parts.push(b)
      }
      const { mode, input } = JSON.parse(Buffer.concat(parts))
      const result = ['ocr', 'mask'].includes(mode) ? await vision(mode, input) : await run(mode, input)
      send(200, result)
    } catch (e) {
      send(400, { error: e.message })
    }
  })
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const code = randomBytes(16).toString('hex')
  companion(code).listen(4174, '127.0.0.1', () =>
    console.log('CDESIGN · nur lokal · Verbindungscode ' + code + '\nZum Beenden Strg+C drücken.'),
  )
}
