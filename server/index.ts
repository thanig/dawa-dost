// Production server for Docker: serves the built app (dist/) and the /api functions on one port.
// Built with `npm run build:server` into dist-server/index.js; started with `npm start`.
// Needs no keys or .env: every provider falls back to mock mode (see api/_lib/env.ts).
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { providerConfig } from '../api/_lib/env'
import * as config from '../api/config'
import * as llm from '../api/llm'
import * as sms from '../api/sms'
import * as transcribe from '../api/transcribe'
import * as warmup from '../api/warmup'
import { API_NAME, runApi, sendJson } from './adapter'

const API: Record<string, Record<string, unknown>> = { config, llm, sms, transcribe, warmup }
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist')
const PORT = Number(process.env.PORT) || 3000

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}

async function serveFile(res: ServerResponse, file: string, head: boolean): Promise<boolean> {
  const info = await stat(file).catch(() => null)
  if (!info?.isFile()) return false
  res.statusCode = 200
  res.setHeader('content-type', TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream')
  res.setHeader('content-length', info.size)
  // Vite fingerprints everything in /assets, so it can be cached forever; HTML must always revalidate.
  res.setHeader('cache-control', file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache')
  if (head) res.end()
  else createReadStream(file).pipe(res)
  return true
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost')

  if (pathname.startsWith('/api/')) {
    const name = pathname.slice('/api/'.length)
    const mod = API_NAME.test(name) ? API[name] : undefined
    if (!mod) return sendJson(res, 404, { error: 'not found' })
    return runApi(mod, name, req, res)
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'method not allowed' })
  const head = req.method === 'HEAD'
  let rel: string
  try {
    rel = decodeURIComponent(pathname)
  } catch {
    return sendJson(res, 400, { error: 'bad path' })
  }
  const file = path.join(DIST, path.normalize(rel))
  // Static file if it exists inside dist/; any other path is an app route (/demo, ...) -> index.html,
  // the same rewrite vercel.json applies.
  if (file.startsWith(DIST + path.sep) && (await serveFile(res, file, head))) return
  // A missing file (/assets/x.js) is a real 404; only extension-less paths are app routes.
  if (path.extname(rel)) return sendJson(res, 404, { error: 'not found' })
  if (!(await serveFile(res, path.join(DIST, 'index.html'), head))) sendJson(res, 500, { error: 'app not built' })
}

const server = createServer((req, res) => {
  handle(req, res).catch((e) => {
    console.error('[server]', req.method, req.url, e instanceof Error ? e.stack : e)
    if (!res.headersSent) sendJson(res, 500, { error: 'server error' })
  })
})

server.listen(PORT, '0.0.0.0', () => {
  const p = providerConfig()
  console.log(`DawaDost running on http://localhost:${PORT}  (providers: stt=${p.stt}, llm=${p.llm}, sms=${p.sms})`)
})

// `docker compose down` sends SIGTERM: stop accepting connections and exit promptly.
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)))
}
