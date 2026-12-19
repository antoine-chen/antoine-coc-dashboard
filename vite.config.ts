import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

/** Expose les fonctions /api/*.ts de Vercel pendant `npm run dev`, sans exposer la clé au navigateur. */
function localApi() {
    return {
        name: 'coc-local-api',
        configureServer(server: any) {
            server.middlewares.use(async (req: any, res: any, next: () => void) => {
                if (!req.url?.startsWith('/api/')) return next()
                const pathname = new URL(req.url, 'http://localhost').pathname
                const route = pathname.replace(/^\/api\//, '')
                const modules: Record<string, string> = {
                    player: '/api/player.ts',
                    'game-data': '/api/game-data.ts',
                    'clan-activity': '/api/clan-activity.ts',
                    'player-war-stats': '/api/player-war-stats.ts',
                    'player-ranked-history': '/api/player-ranked-history.ts',
                    'player-ranked-progress': '/api/player-ranked-progress.ts',
                    'player-battle-history': '/api/player-battle-history.ts',
                }
                const modulePath = modules[route]
                if (!modulePath) return next()
                try {
                    const loaded = await server.ssrLoadModule(modulePath)
                    const query = Object.fromEntries(new URL(req.url, 'http://localhost').searchParams.entries())
                    const headers: Record<string, string> = {}
                    const response = {
                        statusCode: 200,
                        status(code: number) { this.statusCode = code; return this },
                        setHeader(name: string, value: string) { headers[name] = value },
                        json(body: unknown) {
                            res.statusCode = this.statusCode
                            for (const [name, value] of Object.entries(headers)) res.setHeader(name, value)
                            res.setHeader('Content-Type', 'application/json; charset=utf-8')
                            res.end(JSON.stringify(body))
                        },
                    }
                    await loaded.default({ query, headers: req.headers }, response)
                } catch (error) {
                    server.ssrFixStacktrace(error as Error)
                    res.statusCode = 500
                    res.setHeader('Content-Type', 'application/json; charset=utf-8')
                    res.end(JSON.stringify({ error: 'Erreur de l’API locale. Vérifie la configuration du projet.' }))
                }
            })
        },
    }
}

export default defineConfig(({ mode }) => {
    // Charge .env.local / .env en environnement serveur uniquement.
    Object.assign(process.env, loadEnv(mode, process.cwd(), ''))
    // Lit la version directement dans package.json : fonctionne avec ou sans « npm run ».
    const { version } = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf-8')) as { version: string }
    return {
        plugins: [react(), localApi()],
        define: { __APP_VERSION__: JSON.stringify(version) },
    }
})