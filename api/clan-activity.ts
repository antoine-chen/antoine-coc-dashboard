interface VercelRequest { query: { tag?: string; type?: string } }
interface VercelResponse { status(code: number): VercelResponse; json(body: unknown): void; setHeader(name: string, value: string): void }
export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    const token = process.env.SUPERCELL_API_TOKEN
    if (!token) return res.status(503).json({ error: 'API Supercell non configurée.' })
    const tag = String(req.query.tag ?? '').trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    const type = String(req.query.type ?? '')
    if (!tag) return res.status(400).json({ error: 'TAG manquant.' })
    const paths: Record<string, string> = {
        warlog: `/clans/%23${encodeURIComponent(tag)}/warlog`,
        leaguegroup: `/clans/%23${encodeURIComponent(tag)}/currentwar/leaguegroup`,
        currentwar: `/clans/%23${encodeURIComponent(tag)}/currentwar`,
        leaguewar: `/clanwarleagues/wars/%23${encodeURIComponent(tag)}`,
        capitalraids: `/clans/%23${encodeURIComponent(tag)}/capitalraidseasons?limit=1`,
    }
    if (!paths[type]) return res.status(400).json({ error: 'Type d’activité invalide.' })
    try {
        const response = await fetch(`https://cocproxy.royaleapi.dev/v1${paths[type]}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } })
        const body = await response.json().catch(() => ({}))
        if (!response.ok) return res.status(response.status).json({ error: response.status === 403 ? 'Le journal de guerre du clan est privé ou inaccessible.' : `Impossible de récupérer ${type} (HTTP ${response.status}).` })
        return res.status(200).json(body)
    } catch {
        return res.status(502).json({ error: 'Impossible de joindre l’API Supercell.' })
    }
}
