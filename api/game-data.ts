interface VercelRequest { query: { type?: string } }
interface VercelResponse { status(code: number): VercelResponse; json(body: unknown): void; setHeader(name: string, value: string): void }

const ALLOWED = new Set(['troops', 'spells', 'heroes', 'buildings', 'traps', 'squads', 'guardians'])

/** Proxy en lecture seule vers les données statiques du jeu. Aucun TAG ni secret joueur n'est transmis. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
    const type = String(req.query.type ?? '').toLowerCase()
    if (!ALLOWED.has(type)) return res.status(400).json({ error: 'Type de données invalide.' })
    res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400')
    try {
        const upstream = await fetch(`https://raw.githubusercontent.com/GoblinsFarm/clash-of-clans-data/main/data/${type}.json`, {
            headers: { Accept: 'application/json' },
        })
        if (!upstream.ok) return res.status(502).json({ error: 'Données du jeu temporairement indisponibles.' })
        const data = await upstream.json()
        if (!data || !Array.isArray((data as { entries?: unknown }).entries)) return res.status(502).json({ error: 'Format des données du jeu invalide.' })
        return res.status(200).json(data)
    } catch {
        return res.status(502).json({ error: 'Impossible de récupérer les données statiques du jeu.' })
    }
}
