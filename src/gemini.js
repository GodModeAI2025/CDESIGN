export const defaultModels = Object.freeze({
  text: 'gemini-4-hydrogen',
  image: 'gemini-nano-banana-3',
  video: 'gemini-omni-1.2-flash',
})

export async function requestGemini({
  mode,
  input,
  key,
  models,
  signal,
  request = fetch,
  viaServer = false,
}) {
  if (
    !Object.hasOwn(defaultModels, mode) ||
    typeof input !== 'string' ||
    !input.trim() ||
    input.length > 120000
  )
    throw Error('Ungültiger Auftrag oder zu viel Text.')
  if (!key) throw Error('Gemini-Schlüssel fehlt.')
  const timeout = AbortSignal.timeout(240000)
  const headers = { 'Content-Type': 'application/json', 'x-goog-api-key': key }
  // Google's browser preflight only accepts the standard headers used above.
  if (viaServer) headers['Api-Revision'] = '2026-05-20'
  let r
  try {
    r = await request('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'strict-origin',
      headers,
      body: JSON.stringify({ model: models[mode], input, store: false }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch {
    throw Error(
      signal?.aborted
        ? 'Abgebrochen.'
        : 'Google ist nicht erreichbar. Prüfe deine Verbindung und versuche es erneut.',
    )
  }
  if (r.status === 401 || r.status === 403)
    throw Error('Google hat den Zugriff abgelehnt. Prüfe den API-Schlüssel und die Projektberechtigungen.')
  if (r.status === 429)
    throw Error('Das Gemini-Limit ist erreicht. Prüfe das Kontingent in Google AI Studio.')
  if (!r.ok)
    throw Error(
      'Gemini meldet HTTP ' + r.status + '. Prüfe Schlüssel, Modell und Projekt in Google AI Studio.',
    )
  const answer = await r.json().catch(() => {
    throw Error('Die Antwort von Google konnte nicht gelesen werden.')
  })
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

export function parseGeminiJSON(text) {
  return JSON.parse(
    text
      .trim()
      .replace(/^\x60{3}(?:json)?\s*/, '')
      .replace(/\s*\x60{3}$/, ''),
  )
}
