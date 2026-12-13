import { allowApiRequest, isSameSiteRequest } from '../src/server/push-store.js'

interface VercelRequest { query: { tag?: string; type?: string }; headers?: Record<string, string | string[] | undefined> }
interface VercelResponse { status(code: number): VercelResponse; json(body: unknown): void; setHeader(name: string, value: string): void }

const TAG_PATTERN = /^[0289PYLQGRJCUV]{3,15}$/

export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    if (!isSameSiteRequest(req)) return res.status(403).json({ error: 'Origine non autorisée.' })
    const token = process.env.SUPERCELL_API_TOKEN
    if (!token) return res.status(503).json({ error: 'API Supercell non configurée.' })
    const tag = String(req.query.tag ?? '').trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    const type = String(req.query.type ?? '')
    if (!tag) return res.status(400).json({ error: 'TAG manquant.' })
    if (!TAG_PATTERN.test(tag)) return res.status(400).json({ error: 'TAG invalide.' })
    const paths: Record<string, string> = {
        warlog: `/clans/%23${encodeURIComponent(tag)}/warlog`,
        leaguegroup: `/clans/%23${encodeURIComponent(tag)}/currentwar/leaguegroup`,
        currentwar: `/clans/%23${encodeURIComponent(tag)}/currentwar`,
        leaguewar: `/clanwarleagues/wars/%23${encodeURIComponent(tag)}`,
        capitalraids: `/clans/%23${encodeURIComponent(tag)}/capitalraidseasons?limit=1`,
    }

    // hasOwnProperty : évite que type=constructor / __proto__ passe le test.
    if (!Object.prototype.hasOwnProperty.call(paths, type)) return res.status(400).json({ error: 'Type d’activité invalide.' })
    // Limite large : le panneau de guerre enchaîne plusieurs appels (une guerre de ligue par clan et par manche).
    if (!await allowApiRequest(req, 'clan', 240)) return res.status(429).json({ error: 'Trop de requêtes. Réessaie dans une minute.' })
    try {
        const response = await fetch(`https://cocproxy.royaleapi.dev/v1${paths[type]}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } })
        const body = await response.json().catch(() => ({}))
        if (!response.ok) return res.status(response.status).json({ error: response.status === 403 ? 'Le journal de guerre du clan est privé ou inaccessible.' : `Impossible de récupérer ${type} (HTTP ${response.status}).` })
        return res.status(200).json(body)
    } catch {
        return res.status(502).json({ error: 'Impossible de joindre l’API Supercell.' })
    }
}