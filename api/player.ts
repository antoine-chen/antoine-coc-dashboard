interface VercelRequest { query: { tag?: string; type?: string } }
interface VercelResponse { status(code: number): VercelResponse; json(body: unknown): void; setHeader(name: string, value: string): void }
export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    const token = process.env.SUPERCELL_API_TOKEN
    if (!token) return res.status(503).json({ error: 'API Supercell non configurée.' })
    const tag = String(req.query.tag ?? '').trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    const type = String(req.query.type ?? '').trim()
    if (!tag) return res.status(400).json({ error: 'TAG manquant.' })
    if (type && type !== 'battlelog' && type !== 'leaguehistory') {
        return res.status(400).json({ error: 'Type d’activité invalide.' })
    }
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
