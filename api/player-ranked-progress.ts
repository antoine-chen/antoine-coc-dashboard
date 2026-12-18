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
type RankedSeason = {
    seasonId?: string | number
    maxBattles?: number
    attackWins?: number
    attackLosses?: number
    mode?: string
}
type RankedBattlelog = {
    maxBattles?: number
    registeredAttacks?: number
    attacks?: unknown[]
}

const TAG_PATTERN = /^[0289PYLQGRJCUV]{3,15}$/
const asObject = (value: unknown): Item => value && typeof value === 'object' && !Array.isArray(value) ? value as Item : {}
const asItems = (value: unknown): Item[] => Array.isArray(value) ? value as Item[] : []
const finitePositive = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
const finiteCount = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null

async function getJson(url: string): Promise<unknown> {
    const response = await fetch(url, { headers: { Accept: 'application/json' } })
    const body = await response.json().catch(() => ({})) as unknown
    if (!response.ok) throw new Error(`ClashKing HTTP ${response.status}`)
    return body
}

function rankedSeasons(body: unknown, requireRankedMode = false): RankedSeason[] {
    const object = asObject(body)
    const items = Array.isArray(body) ? body as Item[] : asItems(object.items ?? object.history ?? object.seasons)
    return items
        .map(item => item as RankedSeason)
        .filter(season => season.seasonId !== undefined && season.seasonId !== null
            && (requireRankedMode ? season.mode === 'ranked' : season.mode === undefined || season.mode === 'ranked'))
        .sort((a, b) => String(b.seasonId).localeCompare(String(a.seasonId), undefined, { numeric: true }))
}

/** Retourne les compteurs réellement enregistrés pour le tournoi Ranked le plus récent. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    if (!isSameSiteRequest(req)) return res.status(403).json({ error: 'Origine non autorisée.' })

    const tag = String(req.query.tag ?? '').trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    if (!tag) return res.status(400).json({ error: 'TAG joueur manquant.' })
    if (!TAG_PATTERN.test(tag)) return res.status(400).json({ error: 'TAG joueur invalide.' })
    if (!await allowApiRequest(req, 'ranked-progress', 60)) return res.status(429).json({ error: 'Trop de requêtes. Réessaie dans une minute.' })

    const player = `https://api.clashk.ing/v2/player/${encodeURIComponent(`#${tag}`)}`
    try {
        // L'endpoint dédié évite de mélanger les saisons Ranked et les saisons Légende.
        let seasons: RankedSeason[] = []
        try {
            seasons = rankedSeasons(await getJson(`${player}/ranked/history`))
        } catch {
            seasons = []
        }
        if (seasons.length === 0) {
            // Repli sur l'ancien historique mixte, en filtrant explicitement le mode Ranked.
            const mixed = await getJson(`${player}/league/history`)
            seasons = rankedSeasons(mixed, true)
        }

        for (const season of seasons.slice(0, 3)) {
            const seasonId = String(season.seasonId)
            let battlelog: RankedBattlelog | null = null
            try {
                battlelog = asObject(await getJson(`${player}/ranked/${encodeURIComponent(seasonId)}/battlelog`)) as RankedBattlelog
            } catch {
                // Les compteurs agrégés de l'historique restent utilisables si le journal détaillé manque.
            }

            const registered = finiteCount(battlelog?.registeredAttacks)
            const attacksLength = Array.isArray(battlelog?.attacks) ? battlelog.attacks.length : null
            const aggregated = finiteCount(season.attackWins) !== null && finiteCount(season.attackLosses) !== null
                ? (finiteCount(season.attackWins) as number) + (finiteCount(season.attackLosses) as number)
                : null
            const count = registered ?? attacksLength ?? aggregated
            const quota = finitePositive(battlelog?.maxBattles) ?? finitePositive(season.maxBattles)

            if (count !== null) {
                res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60')
                return res.status(200).json({ available: true, seasonId, count, quota, source: registered !== null ? 'registeredAttacks' : attacksLength !== null ? 'battlelog' : 'season-history' })
            }
        }

        // Aucun compteur fiable : ne pas substituer un total glissant de 7 jours,
        // qui pourrait mélanger deux tournois hebdomadaires.
        return res.status(200).json({ available: false, count: null, quota: null })
    } catch {
        return res.status(502).json({ error: 'Progression Ranked indisponible pour le moment.' })
    }
}
