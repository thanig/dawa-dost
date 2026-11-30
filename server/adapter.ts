// Bridge between Node's http server and the Vercel-style handlers in /api (Fetch Request -> Response).
// Used by the Vite dev server (vite.config.ts) and the production server (server/index.ts).
import type { IncomingMessage, ServerResponse } from 'node:http'

type Handler = (request: Request) => Response | Promise<Response>

/** Vercel caps request bodies at 4.5 MB; enforce the same limit everywhere. */
export const MAX_BODY = 4_500_000

/** Only plain lowercase names map to /api/<name>.ts — no paths, no dots. */
export const API_NAME = /^[a-z]+$/

export const sendJson = (res: ServerResponse, status: number, data: unknown): void => {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify(data))
}

/** Run the handler for this request's method from an /api module (exports GET, POST, ...). */
export async function runApi(mod: Record<string, unknown>, name: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const method = req.method ?? 'GET'
  const handler = mod[method]
  if (typeof handler !== 'function') return sendJson(res, 405, { error: 'method not allowed' })

  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > MAX_BODY) return sendJson(res, 413, { error: 'payload too large' })
    chunks.push(chunk as Buffer)
  }

  const headers = new Headers()
  for (const [k, v] of Object.entries(req.headers)) {
    if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v)
  }
  const request = new Request(`http://localhost/api/${name}`, {
    method,
    headers,
    body: method === 'GET' || method === 'HEAD' || !chunks.length ? undefined : Buffer.concat(chunks),
  })
  const response = await (handler as Handler)(request)
  res.statusCode = response.status
  response.headers.forEach((v, k) => res.setHeader(k, v))
  res.end(Buffer.from(await response.arrayBuffer()))
}
