import { allowApiRequest, isSameSiteRequest } from '../src/server/push-store.js'

interface VercelRequest { query: { tag?: string; type?: string }; headers?: Record<string, string | string[] | undefined> }
interface VercelResponse { status(code: number): VercelResponse; json(body: unknown): void; setHeader(name: string, value: string): void }

// Alphabet des TAG Clash of Clans.
const TAG_PATTERN = /^[0289PYLQGRJCUV]{3,15}$/

export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    if (!isSameSiteRequest(req)) return res.status(403).json({ error: 'Origine non autorisée.' })
    const token = process.env.SUPERCELL_API_TOKEN
    if (!token) return res.status(503).json({ error: 'API Supercell non configurée.' })
    const tag = String(req.query.tag ?? '').trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    const type = String(req.query.type ?? '').trim()
    if (!tag) return res.status(400).json({ error: 'TAG manquant.' })
    if (!TAG_PATTERN.test(tag)) return res.status(400).json({ error: 'TAG invalide.' })
    if (type && type !== 'battlelog' && type !== 'leaguehistory') {
        return res.status(400).json({ error: 'Type d’activité invalide.' })
    }
    if (!await allowApiRequest(req, 'player', 60)) return res.status(429).json({ error: 'Trop de requêtes. Réessaie dans une minute.' })
    try {
        // Sans type, on récupère le profil du joueur. Avec un type, son activité.
        const endpoint = type
            ? `/players/%23${encodeURIComponent(tag)}/${type}`
            : `/players/%23${encodeURIComponent(tag)}`
        const response = await fetch(`https://cocproxy.royaleapi.dev/v1${endpoint}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } })
        const body = await response.json().catch(() => ({}))
        if (!response.ok) return res.status(response.status).json({ error: `Impossible de récupérer ${type || 'le joueur'} (HTTP ${response.status}).` })
        return res.status(200).json(body)
    } catch {
        return res.status(502).json({ error: 'Impossible de joindre l’API Supercell.' })
    }
}