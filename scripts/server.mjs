import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

export const makeServer = () =>
  createServer(async (req, res) => {
    const path = req.url.split('?')[0]
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    } else if (!['/', '/index.html'].includes(path)) {
      res.writeHead(404).end()
    } else {
      try {
        const file = await readFile(new URL('../index.html', import.meta.url))
        res
          .writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Content-Length': file.length,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "frame-ancestors 'none'",
          })
          .end(req.method === 'HEAD' ? undefined : file)
      } catch {
        res.writeHead(503).end('Bitte zuerst npm run build ausführen.')
      }
    }
  })

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = makeServer()
  server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () =>
    console.log('CDESIGN läuft auf http://127.0.0.1:' + server.address().port),
  )
}
