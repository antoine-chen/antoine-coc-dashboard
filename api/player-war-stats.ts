interface VercelRequest {
    query: { tag?: string; type?: string }
}
interface VercelResponse {
    status(code: number): VercelResponse
    json(body: unknown): void
    setHeader(name: string, value: string): void
}

/**
 * Statistiques de guerre individuelles sur les six derniers mois.
 * Les données sont fournies par ClashKing, qui archive les guerres observées
 * en interrogeant l'API officielle Clash of Clans.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    const tag = String(req.query.tag ?? '').trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    const type = String(req.query.type ?? '')

    if (!tag) return res.status(400).json({ error: 'TAG joueur manquant.' })
    if (type !== 'random' && type !== 'cwl') {
        return res.status(400).json({ error: 'Type de guerre invalide.' })
    }

    const afterDate = new Date()
    afterDate.setMonth(afterDate.getMonth() - 6)
    const after = afterDate.toISOString()
    const url = new URL(`https://api.clashk.ing/v2/player/${encodeURIComponent(`#${tag}`)}/war/stats`)
    url.searchParams.set('type', type)
    url.searchParams.set('time[after]', after)
    url.searchParams.set('limit', '1000')

    try {
        const response = await fetch(url.toString(), {
            headers: { Accept: 'application/json' },
        })
        const body = await response.json().catch(() => ({}))
        if (!response.ok) {
            return res.status(502).json({
                error: `Le service de statistiques de guerre est indisponible (HTTP ${response.status}).`,
            })
        }
        return res.status(200).json(body)
    } catch {
        return res.status(502).json({ error: 'Impossible de joindre le service de statistiques de guerre.' })
    }
}
