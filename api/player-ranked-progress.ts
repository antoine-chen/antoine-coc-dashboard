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

type Item = Record<string, unknown>
type RankedSeason = { seasonId?: string | number; maxBattles?: number }
type RankedBattlelog = {
    maxBattles?: number
    registeredAttacks?: number
    attacks?: unknown[]
}

const TAG_PATTERN = /^[0289PYLQGRJCUV]{3,15}$/
const asObject = (value: unknown): Item => value && typeof value === 'object' && !Array.isArray(value) ? value as Item : {}
const asItems = (value: unknown): Item[] => Array.isArray(value) ? value as Item[] : []

async function getJson(url: string): Promise<unknown> {
    const response = await fetch(url, { headers: { Accept: 'application/json' } })
    const body = await response.json().catch(() => ({})) as unknown
    if (!response.ok) throw new Error(`ClashKing HTTP ${response.status}`)
    return body
}

/** Retourne les attaques réellement enregistrées dans le tournoi Ranked en cours. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    if (!isSameSiteRequest(req)) return res.status(403).json({ error: 'Origine non autorisée.' })

    const tag = String(req.query.tag ?? '').trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    if (!tag) return res.status(400).json({ error: 'TAG joueur manquant.' })
    if (!TAG_PATTERN.test(tag)) return res.status(400).json({ error: 'TAG joueur invalide.' })
    if (!await allowApiRequest(req, 'ranked-progress', 60)) return res.status(429).json({ error: 'Trop de requêtes. Réessaie dans une minute.' })

    const player = `https://api.clashk.ing/v2/player/${encodeURIComponent(`#${tag}`)}`
    try {
        const history = asObject(await getJson(`${player}/ranked/history`))
        const seasons = asItems(history.items) as RankedSeason[]
        const sorted = seasons
            .filter(season => season.seasonId !== undefined && season.seasonId !== null)
            .sort((a, b) => String(b.seasonId).localeCompare(String(a.seasonId), undefined, { numeric: true }))

        // Le premier tournoi retourné est le plus récent. Les valeurs registeredAttacks
        // et maxBattles sont les compteurs officiels du tournoi, pas une estimation par ligue.
        for (const season of sorted.slice(0, 3)) {
            const battlelog = asObject(await getJson(`${player}/ranked/${encodeURIComponent(String(season.seasonId))}/battlelog`)) as RankedBattlelog
            const registered = typeof battlelog.registeredAttacks === 'number' && Number.isFinite(battlelog.registeredAttacks)
                ? battlelog.registeredAttacks : null
            const attacks = Array.isArray(battlelog.attacks) ? battlelog.attacks.length : null
            const count = registered ?? attacks
            const quota = typeof battlelog.maxBattles === 'number' && battlelog.maxBattles > 0
                ? battlelog.maxBattles
                : typeof season.maxBattles === 'number' && season.maxBattles > 0 ? season.maxBattles : null
            if (count !== null) {
                res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60')
                return res.status(200).json({ available: true, seasonId: season.seasonId, count: Math.max(0, count), quota })
            }
        }

        // Repli sur l'historique de combats, filtré par mode Ranked. Il permet au
        // compteur de rester utilisable si l'historique des tournois n'est pas encore indexé.
        const after = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
        const historyUrl = new URL(`${player}/battlelog/history`)
        historyUrl.searchParams.set('time[after]', after)
        const battleHistory = asObject(await getJson(historyUrl.toString()))
        const entries = asItems(battleHistory.items)
        const ranked = entries.filter(entry => /ranked/i.test(String(entry.battleMode ?? '')))
        if (ranked.length > 0) {
            res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60')
            return res.status(200).json({ available: true, count: ranked.length, quota: null, source: 'battle-history' })
        }

        // Aucun tournoi et aucune attaque observée : ce n'est pas une erreur API.
        return res.status(200).json({ available: false, count: null, quota: null })
    } catch {
        return res.status(502).json({ error: 'Progression Ranked indisponible pour le moment.' })
    }
}
