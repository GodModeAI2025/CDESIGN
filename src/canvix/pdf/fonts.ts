// CDESIGN edition of the Canvix font resolver. No network or local font probing.
import archive from '../../print-fonts.json'
export type Std14Base = 'Helvetica' | 'Times' | 'Courier'
export interface FontFaceRequest {
  family: string
  bold: boolean
  italic: boolean
}

export type ResolvedPdfFont =
  | { kind: 'ttf'; family: string; bold: boolean; italic: boolean; bytes: Uint8Array }
  | { kind: 'std14'; family: string; bold: boolean; italic: boolean; base: Std14Base }

export interface FontLadderIo {
  /** resolve a family+weight+style to a gstatic TTF url */
  lookupUrl?: (family: string, weight: number, italic: boolean) => Promise<string | null>
  /** download bytes for a url */
  fetchBytes?: (url: string) => Promise<Uint8Array | null>
}

export const faceKey = (r: { family: string; bold: boolean; italic: boolean }): string =>
  `${r.family}|${r.bold ? 'b' : ''}${r.italic ? 'i' : ''}`

const sessionCache = new Map<string, Promise<ResolvedPdfFont | null>>()

export async function resolveFontFace(
  req: FontFaceRequest,
  _io: FontLadderIo = {},
): Promise<ResolvedPdfFont> {
  const key = faceKey(req)
  if (!sessionCache.has(key))
    sessionCache.set(
      key,
      (async () => {
        const data =
          archive[key] ?? archive[req.family + '|' + (req.bold ? 'b' : '')] ?? archive[req.family + '|']
        if (data && typeof DecompressionStream !== 'undefined') {
          const gzip = Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
          const stream = new Blob([gzip]).stream().pipeThrough(new DecompressionStream('gzip'))
          return { kind: 'ttf', ...req, bytes: new Uint8Array(await new Response(stream).arrayBuffer()) }
        }
        return { kind: 'std14', ...req, base: 'Helvetica' }
      })(),
    )
  return (await sessionCache.get(key))!
}

/** Resolve every face a set of pages' text needs (deduped). */
export async function resolveFontFaces(
  requests: FontFaceRequest[],
  io: FontLadderIo = {},
): Promise<Map<string, ResolvedPdfFont>> {
  const unique = new Map<string, FontFaceRequest>()
  for (const r of requests) unique.set(faceKey(r), r)
  const out = new Map<string, ResolvedPdfFont>()
  for (const r of unique.values()) {
    out.set(faceKey(r), await resolveFontFace(r, io))
  }
  return out
}

/** Test hook — clear the session cache. */
export function clearFontSessionCache(): void {
  sessionCache.clear()
}
