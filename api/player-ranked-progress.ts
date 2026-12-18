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

type Item = Record<string, unknown>
type RankedSeason = Item & {
    seasonId?: string | number
    maxBattles?: number
    registeredAttacks?: number
    attacks?: number | unknown[]
    attackWins?: number
    attackLosses?: number
    attackDraws?: number
    mode?: string
}
type RankedBattlelog = Item & {
    maxBattles?: number
    registeredAttacks?: number
    attacks?: unknown[]
}

const TAG_PATTERN = /^[0289PYLQGRJCUV]{3,15}$/
const asObject = (value: unknown): Item => value && typeof value === 'object' && !Array.isArray(value) ? value as Item : {}
const asItems = (value: unknown): Item[] => {
    if (Array.isArray(value)) return value.filter(item => item && typeof item === 'object' && !Array.isArray(item)) as Item[]
    const object = asObject(value)
    for (const key of ['items', 'history', 'seasons', 'data', 'results']) {
        if (Array.isArray(object[key])) return (object[key] as unknown[]).filter(item => item && typeof item === 'object' && !Array.isArray(item)) as Item[]
    }
    return []
}

// Les API peuvent renvoyer les compteurs sous forme de nombres ou de chaînes.
const finiteCount = (value: unknown): number | null => {
    if (typeof value !== 'number' && typeof value !== 'string') return null
    if (String(value).trim() === '') return null
    const parsed = Number(value)
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}
const finitePositive = (value: unknown): number | null => {
    const parsed = finiteCount(value)
    return parsed !== null && parsed > 0 ? parsed : null
}

async function getJson(url: string): Promise<unknown> {
    const response = await fetch(url, { headers: { Accept: 'application/json' } })
    const body = await response.json().catch(() => ({})) as unknown
    if (!response.ok) throw new Error(`ClashKing HTTP ${response.status}`)
    return body
}

function rankedSeasons(body: unknown, requireRankedMode = false): RankedSeason[] {
    return asItems(body)
        .map(item => item as RankedSeason)
        .filter(season => {
            const id = season.seasonId ?? season.season ?? season.leagueSeasonId ?? season.id
            const mode = typeof season.mode === 'string' ? season.mode.toLowerCase() : undefined
            return id !== undefined && id !== null && String(id).trim() !== ''
                && (requireRankedMode ? mode === 'ranked' : mode === undefined || mode === 'ranked')
        })
        .sort((a, b) => {
            const aId = String(a.seasonId ?? a.season ?? a.leagueSeasonId ?? a.id)
            const bId = String(b.seasonId ?? b.season ?? b.leagueSeasonId ?? b.id)
            return bId.localeCompare(aId, undefined, { numeric: true })
        })
}

function seasonIdOf(season: RankedSeason): string {
    return String(season.seasonId ?? season.season ?? season.leagueSeasonId ?? season.id)
}

function countFromSeason(season: RankedSeason): number | null {
    const direct = finiteCount(season.registeredAttacks)
        ?? finiteCount(season.attacks)
        ?? finiteCount(season.attackCount)
        ?? finiteCount(season.attack_count)
        ?? finiteCount(season.totalAttacks)
        ?? finiteCount(season.total_attacks)
    if (direct !== null) return direct

    const parts = [season.attackWins, season.attackLosses, season.attackDraws]
        .map(finiteCount)
        .filter((value): value is number => value !== null)
    return parts.length ? parts.reduce((total, value) => total + value, 0) : null
}


function rankedBattleCount(body: unknown): number {
    const items = asItems(body)
    return items.filter(item => {
        const mode = String(item.battleMode ?? item.mode ?? '').toLowerCase()
        return mode === 'ranked'
    }).length
}

/** Compteur du tournoi Ranked le plus récent, sans quota codé en dur par ligue. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    if (!isSameSiteRequest(req)) return res.status(403).json({ error: 'Origine non autorisée.' })

    const tag = String(req.query.tag ?? '').trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    if (!tag) return res.status(400).json({ error: 'TAG joueur manquant.' })
    if (!TAG_PATTERN.test(tag)) return res.status(400).json({ error: 'TAG joueur invalide.' })
    const after = String(req.query.after ?? '').trim()
    if (!after || Number.isNaN(Date.parse(after))) return res.status(400).json({ error: 'Début du tournoi Ranked invalide.' })
    if (!await allowApiRequest(req, 'ranked-progress', 60)) return res.status(429).json({ error: 'Trop de requêtes. Réessaie dans une minute.' })

    const player = `https://api.clashk.ing/v2/player/${encodeURIComponent(`#${tag}`)}`
    try {
        // On interroge les deux historiques : suivant le joueur/la version de l'API,
        // le endpoint dédié peut être vide alors que l'historique mixte contient le tournoi.
        const [dedicatedResult, mixedResult] = await Promise.allSettled([
            getJson(`${player}/ranked/history`),
            getJson(`${player}/league/history`),
        ])
        const dedicated = dedicatedResult.status === 'fulfilled' ? rankedSeasons(dedicatedResult.value) : []
        const mixed = mixedResult.status === 'fulfilled' ? rankedSeasons(mixedResult.value, true) : []

        // Le endpoint dédié est prioritaire. L'historique mixte ne complète que les saisons absentes.
        const bySeason = new Map<string, RankedSeason>()
        for (const season of [...mixed, ...dedicated]) {
            const id = seasonIdOf(season)
            const previous = bySeason.get(id)
            bySeason.set(id, previous ? { ...season, ...previous } : season)
        }
        const seasons = Array.from(bySeason.values()).sort((a, b) =>
            seasonIdOf(b).localeCompare(seasonIdOf(a), undefined, { numeric: true }),
        )

        // Source de secours exacte pour le tournoi actif : historique global filtré
        // depuis le début du cycle local transmis par le client. On ne compte que Ranked.
        try {
            const historyUrl = new URL(`${player}/battlelog/history`)
            historyUrl.searchParams.set('time[after]', new Date(after).toISOString())
            const historyBody = await getJson(historyUrl.toString())
            const historyItems = asItems(historyBody)
            const rankedCount = rankedBattleCount(historyBody)
            const latestQuota = seasons.length ? finitePositive(seasons[0].maxBattles) : null
            res.setHeader('Cache-Control', 'public, s-maxage=20, stale-while-revalidate=40')
            return res.status(200).json({
                available: true,
                count: rankedCount,
                quota: latestQuota,
                source: 'current-cycle-battle-history',
                observedBattles: historyItems.length,
            })
        } catch {
            // Le endpoint saisonnier reste le dernier recours si l'historique global échoue.
        }

        for (const season of seasons.slice(0, 5)) {
            const seasonId = seasonIdOf(season)
            let battlelog: RankedBattlelog | null = null
            try {
                const raw = await getJson(`${player}/ranked/${encodeURIComponent(seasonId)}/battlelog`)
                // Tolère aussi une enveloppe { data: {...} } si le fournisseur la renvoie.
                const object = asObject(raw)
                battlelog = asObject(object.data && typeof object.data === 'object' ? object.data : raw) as RankedBattlelog
            } catch {
                // L'historique contient souvent déjà le total des attaques effectuées.
            }

            const registered = finiteCount(battlelog?.registeredAttacks)
            const attacksLength = Array.isArray(battlelog?.attacks) ? battlelog.attacks.length : null
            const historyCount = countFromSeason(season)
            const count = registered ?? attacksLength ?? historyCount
            const quota = finitePositive(battlelog?.maxBattles) ?? finitePositive(season.maxBattles)

            if (count !== null) {
                res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60')
                return res.status(200).json({
                    available: true,
                    seasonId,
                    count,
                    quota,
                    source: registered !== null ? 'registeredAttacks' : attacksLength !== null ? 'battlelog' : 'season-history',
                })
            }
        }

        // Aucun total fiable : on le signale explicitement plutôt que d'inventer un quota.
        res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30')
        return res.status(200).json({
            available: false,
            count: null,
            quota: null,
            reason: seasons.length ? 'no-attack-counter' : 'no-ranked-season',
            sources: {
                rankedHistory: dedicatedResult.status === 'fulfilled',
                leagueHistory: mixedResult.status === 'fulfilled',
            },
        })
    } catch {
        return res.status(502).json({ error: 'Progression Ranked indisponible pour le moment.' })
    }
}
