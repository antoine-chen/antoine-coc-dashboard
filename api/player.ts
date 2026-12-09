interface VercelRequest { query: { tag?: string } }
interface VercelResponse {
    status(code: number): VercelResponse
    json(body: unknown): void
    setHeader(name: string, value: string): void
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    const token = process.env.SUPERCELL_API_TOKEN
    if (!token) {
        return res.status(503).json({ error: 'API Supercell non configurée. Ajoute SUPERCELL_API_TOKEN dans les variables d’environnement Vercel.' })
    }
    const tag = String(req.query.tag ?? '').trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    if (!tag) return res.status(400).json({ error: 'TAG manquant.' })
    try {
        const response = await fetch(`https://cocproxy.royaleapi.dev/v1/players/%23${encodeURIComponent(tag)}`, {
            headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        })
        const body = await response.json().catch(() => ({})) as { reason?: string; message?: string }
        if (!response.ok) {
            const message = response.status === 404 ? 'Joueur introuvable. Vérifie le TAG.'
                : response.status === 403 ? 'Accès Supercell refusé. Vérifie la clé API et les IP autorisées.'
                    : body.message ?? body.reason ?? `Erreur Supercell (${response.status}).`
            return res.status(response.status).json({ error: message })
        }
        return res.status(200).json(body)
    } catch {
        return res.status(502).json({ error: 'Impossible de joindre l’API Supercell.' })
    }
}
