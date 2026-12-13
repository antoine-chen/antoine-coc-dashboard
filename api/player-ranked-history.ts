import { allowApiRequest, isSameSiteRequest } from '../src/server/push-store.js'

interface VercelRequest {
    query: { tag?: string }
    headers?: Record<string, string | string[] | undefined>
}
interface VercelResponse {
    status(code: number): VercelResponse
    json(body: unknown): void
    setHeader(name: string, value: string): void
}

const TAG_PATTERN = /^[0289PYLQGRJCUV]{3,15}$/

function toList(body: unknown): unknown[] {
    const raw = body as { items?: unknown; history?: unknown; seasons?: unknown } | null
    if (Array.isArray(body)) return body
    if (Array.isArray(raw?.items)) return raw.items
    if (Array.isArray(raw?.history)) return raw.history
    if (Array.isArray(raw?.seasons)) return raw.seasons
    return []
}

/**
 * Historique des saisons Ranked d'un joueur.
 * - Source principale : API officielle Supercell (/players/{tag}/leaguehistory), toujours à jour.
 * - Complément : ClashKing (/v2/player/{tag}/league/history), pour les saisons anciennes absentes de l'officiel.
 * - Noms et icônes des ligues : /leaguetiers (API officielle), en meilleur effort.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    if (!isSameSiteRequest(req)) return res.status(403).json({ error: 'Origine non autorisée.' })
    const tag = String(req.query.tag ?? '').trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    if (!tag) return res.status(400).json({ error: 'TAG joueur manquant.' })
    if (!TAG_PATTERN.test(tag)) return res.status(400).json({ error: 'TAG joueur invalide.' })
    if (!await allowApiRequest(req, 'ranked-history', 30)) return res.status(429).json({ error: 'Trop de requêtes. Réessaie dans une minute.' })

    const token = process.env.SUPERCELL_API_TOKEN
    const supercell = (path: string) => {
        if (!token) return Promise.reject(new Error('no token'))
        return fetch(`https://cocproxy.royaleapi.dev/v1${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } }).then(async response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            return await response.json() as unknown
        })
    }

    try {
        const [official, clashking, tiers] = await Promise.allSettled([
            supercell(`/players/%23${encodeURIComponent(tag)}/leaguehistory`),
            fetch(`https://api.clashk.ing/v2/player/${encodeURIComponent(`#${tag}`)}/league/history`, { headers: { Accept: 'application/json' } }).then(async response => {
                if (!response.ok) throw new Error(`HTTP ${response.status}`)
                return await response.json() as unknown
            }),
            supercell('/leaguetiers'),
        ])

        if (official.status === 'rejected' && clashking.status === 'rejected') {
            return res.status(502).json({ error: 'Le service d’historique Ranked est indisponible.' })
        }

        res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600')
        return res.status(200).json({
            official: official.status === 'fulfilled' ? toList(official.value) : [],
            items: clashking.status === 'fulfilled' ? toList(clashking.value) : [],
            tiers: tiers.status === 'fulfilled' ? toList(tiers.value) : [],
        })
    } catch {
        return res.status(502).json({ error: 'Impossible de joindre le service d’historique Ranked.' })
    }
}