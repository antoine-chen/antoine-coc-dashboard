import { allowApiRequest, isSameSiteRequest } from '../src/server/push-store.js'

interface VercelRequest {
    query: { tag?: string; after?: string }
    headers?: Record<string, string | string[] | undefined>
}
interface VercelResponse {
    status(code: number): VercelResponse
    json(body: unknown): void
    setHeader(name: string, value: string): void
}

const TAG_PATTERN = /^[0289PYLQGRJCUV]{3,15}$/

export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    if (!isSameSiteRequest(req)) return res.status(403).json({ error: 'Origine non autorisée.' })
    const tag = String(req.query.tag ?? '').trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    if (!tag) return res.status(400).json({ error: 'TAG joueur manquant.' })
    if (!TAG_PATTERN.test(tag)) return res.status(400).json({ error: 'TAG joueur invalide.' })
    const after = String(req.query.after ?? '')
    if (after && Number.isNaN(Date.parse(after))) return res.status(400).json({ error: 'Date invalide.' })
    if (!await allowApiRequest(req, 'battle-history', 60)) return res.status(429).json({ error: 'Trop de requêtes. Réessaie dans une minute.' })

    const url = new URL(`https://api.clashk.ing/v2/player/${encodeURIComponent(`#${tag}`)}/battlelog/history`)
    if (after) url.searchParams.set('time[after]', new Date(after).toISOString())

    try {
        const response = await fetch(url.toString(), { headers: { Accept: 'application/json' } })
        const body = await response.json().catch(() => ({}))
        if (!response.ok) return res.status(502).json({ error: `Historique de combats indisponible (HTTP ${response.status}).` })
        return res.status(200).json(body)
    } catch {
        return res.status(502).json({ error: 'Impossible de joindre le service d’historique de combats.' })
    }
}