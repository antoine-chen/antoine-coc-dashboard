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
type RankedSeason = Item & {
    seasonId?: string | number
    season?: string | number
    id?: string | number
    maxBattles?: number | string
    registeredAttacks?: number | string
    attackWins?: number | string
    attackLosses?: number | string
    attackDraws?: number | string
    mode?: string
}

const TAG_PATTERN = /^[0289PYLQGRJCUV]{3,15}$/
const asObject = (value: unknown): Item =>
    value && typeof value === 'object' && !Array.isArray(value) ? value as Item : {}

function asItems(value: unknown): Item[] {
    if (Array.isArray(value)) return value.filter(item => item && typeof item === 'object' && !Array.isArray(item)) as Item[]
    const object = asObject(value)
    for (const key of ['items', 'history', 'seasons', 'results']) {
        const candidate = object[key]
        if (Array.isArray(candidate)) {
            return candidate.filter(item => item && typeof item === 'object' && !Array.isArray(item)) as Item[]
        }
    }
    // Certaines réponses API sont enveloppées dans data/result.
    for (const key of ['data', 'result']) {
        const nested = object[key]
        if (nested && nested !== value) {
            const items = asItems(nested)
            if (items.length) return items
        }
    }
    return []
}

function count(value: unknown): number | null {
    if (typeof value !== 'number' && typeof value !== 'string') return null
    if (String(value).trim() === '') return null
    const parsed = Number(value)
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null
}

function seasonIdOf(season: RankedSeason): string | null {
    const value = season.seasonId ?? season.season ?? season.id
    return value === undefined || value === null || String(value).trim() === '' ? null : String(value)
}

function sortSeasons(seasons: RankedSeason[]): RankedSeason[] {
    return [...seasons].sort((a, b) =>
        String(seasonIdOf(b) ?? '').localeCompare(String(seasonIdOf(a) ?? ''), undefined, { numeric: true }),
    )
}

function readHistory(body: unknown, dedicated: boolean): RankedSeason[] {
    return asItems(body).map(item => item as RankedSeason).filter(season => {
        if (!seasonIdOf(season)) return false
        // /ranked/history ne mélange que Ranked ; /league/history contient plusieurs modes.
        return dedicated || String(season.mode ?? '').toLowerCase() === 'ranked'
    })
}

function countFromHistory(season: RankedSeason): number | null {
    const explicit = count(season.registeredAttacks)
    if (explicit !== null) return explicit

    const wins = count(season.attackWins)
    const losses = count(season.attackLosses)
    const draws = count(season.attackDraws)
    if (wins === null && losses === null && draws === null) return null
    return (wins ?? 0) + (losses ?? 0) + (draws ?? 0)
}

async function getJson(url: string): Promise<unknown> {
    const response = await fetch(url, { headers: { Accept: 'application/json' } })
    const body = await response.json().catch(() => ({})) as unknown
    if (!response.ok) throw new Error(`ClashKing HTTP ${response.status}`)
    return body
}

function nestedObject(value: unknown): Item {
    const object = asObject(value)
    return asObject(object.data ?? object.result ?? object)
}

function countFromActivitySummary(body: unknown): number | null {
    // ClashKing documents rankedAttacks as the number of Ranked attacks observed
    // during its rolling 30-day activity window (not farming or Legend attacks).
    const summary = nestedObject(body)
    return count(summary.rankedAttacks)
}

/** Progression du tournoi Ranked courant via les compteurs saisonniers ClashKing. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    if (!isSameSiteRequest(req)) return res.status(403).json({ error: 'Origine non autorisée.' })

    const tag = String(req.query.tag ?? '').trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    if (!tag) return res.status(400).json({ error: 'TAG joueur manquant.' })
    if (!TAG_PATTERN.test(tag)) return res.status(400).json({ error: 'TAG joueur invalide.' })
    if (!await allowApiRequest(req, 'ranked-progress', 60)) {
        return res.status(429).json({ error: 'Trop de requêtes. Réessaie dans une minute.' })
    }

    const player = `https://api.clashk.ing/v2/player/${encodeURIComponent(`#${tag}`)}`
    try {
        // Ne pas utiliser /battlelog/history ici : il mélange Ranked, farming et parfois
        // d'autres modes, et son filtre temporel ne représente pas forcément la saison Ranked.
        const [dedicatedResult, mixedResult] = await Promise.allSettled([
            getJson(`${player}/ranked/history`),
            getJson(`${player}/league/history`),
        ])

        const dedicated = dedicatedResult.status === 'fulfilled'
            ? readHistory(dedicatedResult.value, true)
            : []
        const mixed = mixedResult.status === 'fulfilled'
            ? readHistory(mixedResult.value, false)
            : []

        // La source dédiée est prioritaire. La source mixte ne sert que de secours.
        const seasonsById = new Map<string, RankedSeason>()
        for (const season of mixed) {
            const id = seasonIdOf(season)
            if (id) seasonsById.set(id, season)
        }
        for (const season of dedicated) {
            const id = seasonIdOf(season)
            if (id) seasonsById.set(id, { ...seasonsById.get(id), ...season })
        }
        const collectedSeasons: RankedSeason[] = []
        seasonsById.forEach(season => collectedSeasons.push(season))
        const seasons = sortSeasons(collectedSeasons)

        // On vérifie le battlelog détaillé de la saison la plus récente :
        // registeredAttacks est le compteur officiel ClashKing, maxBattles son quota.
        for (const season of seasons.slice(0, 3)) {
            const seasonId = seasonIdOf(season)
            if (!seasonId) continue

            let detail: Item = {}
            try {
                const raw = asObject(await getJson(
                    `${player}/ranked/${encodeURIComponent(seasonId)}/battlelog`,
                ))
                detail = nestedObject(raw)
            } catch {
                // Les compteurs de l'historique restent utilisables si le détail n'est pas conservé.
            }

            const registered = count(detail.registeredAttacks)
            const quota = count(detail.maxBattles) ?? count(season.maxBattles)
            const historyCount = countFromHistory(season)
            const attackArray = Array.isArray(detail.attacks) ? detail.attacks : null
            const attackCount = registered ?? (attackArray ? attackArray.length : historyCount)

            if (attackCount !== null) {
                res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60')
                return res.status(200).json({
                    available: true,
                    seasonId,
                    count: attackCount,
                    quota,
                    source: registered !== null ? 'registeredAttacks'
                        : attackArray !== null ? 'attacks.length' : 'ranked-history',
                })
            }
        }

        // /ranked/history ne renvoie pas toujours le tournoi actuellement ouvert
        // (il peut ne contenir que les tournois déjà archivés). En secours, ClashKing
        // expose rankedAttacks dans activity-summary : compteur Ranked observé sur
        // les 30 derniers jours. On l'identifie explicitement pour ne pas le présenter
        // comme un compteur saisonnier exact.
        try {
            const activity = await getJson(`${player}/activity-summary`)
            const recentRankedCount = countFromActivitySummary(activity)
            if (recentRankedCount !== null) {
                res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60')
                return res.status(200).json({
                    available: true,
                    seasonId: null,
                    count: recentRankedCount,
                    quota: null,
                    source: 'activity-summary',
                    period: 'rolling-30-days',
                })
            }
        } catch {
            // Les sources détaillées et le résumé sont indisponibles/incomplets.
        }

        res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30')
        return res.status(200).json({
            available: false,
            count: null,
            quota: null,
            reason: seasons.length ? 'missing-attack-count' : 'no-ranked-season',
            sources: {
                rankedHistory: dedicatedResult.status === 'fulfilled',
                leagueHistory: mixedResult.status === 'fulfilled',
                activitySummary: false,
            },
        })
    } catch {
        return res.status(502).json({ error: 'Progression Ranked indisponible pour le moment.' })
    }
}
