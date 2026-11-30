import { defineConfig } from 'vitest/config'
import { loadEnv, type Plugin, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { API_NAME, runApi } from './server/adapter'

/**
 * Dev only: serve the Vercel functions in /api from `npm run dev`, so real providers can be tried
 * locally with a .env file (server-side env is never exposed to the client bundle).
 * Production (Docker) serves the same handlers from server/index.ts.
 */
function devApi(): Plugin {
  return {
    name: 'dawadost-dev-api',
    apply: 'serve',
    configureServer(server: ViteDevServer) {
      Object.assign(process.env, loadEnv('development', process.cwd(), ''))
      server.middlewares.use('/api', async (req: IncomingMessage, res: ServerResponse, next) => {
        const name = (req.url ?? '').split('?')[0]!.replace(/^\/+/, '')
        if (!API_NAME.test(name)) return next()
        try {
          const mod = (await server.ssrLoadModule(`/api/${name}.ts`)) as Record<string, unknown>
          await runApi(mod, name, req, res)
        } catch (e) {
          server.config.logger.error(`[dev-api] ${name}: ${e instanceof Error ? e.stack : e}`)
          res.statusCode = 500
          res.end(JSON.stringify({ error: 'dev api error' }))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), devApi()],
  test: { environment: 'node', include: ['src/**/*.test.ts', 'shared/**/*.test.ts', 'test/**/*.test.ts'] },
})
