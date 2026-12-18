import { allowApiRequest, isSameSiteRequest } from '../src/server/push-store.js'

interface VercelRequest {
    query: { tag?: string | string[]; after?: string | string[]; before?: string | string[] }
    headers?: Record<string, string | string[] | undefined>
}
interface VercelResponse {
    status(code: number): VercelResponse
    json(body: unknown): void
    setHeader(name: string, value: string): void
}

type Item = Record<string, unknown>

const TAG_PATTERN = /^[0289PYLQGRJCUV]{3,15}$/

function first(value: string | string[] | undefined): string {
    return Array.isArray(value) ? String(value[0] ?? '') : String(value ?? '')
}

function asObject(value: unknown): Item {
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Item : {}
}

function asItems(value: unknown): Item[] {
    if (Array.isArray(value)) return value.filter(item => item && typeof item === 'object' && !Array.isArray(item)) as Item[]
    const object = asObject(value)
    for (const key of ['items', 'history', 'seasons']) {
        const candidate = object[key]
        if (Array.isArray(candidate)) return candidate.filter(item => item && typeof item === 'object' && !Array.isArray(item)) as Item[]
    }
    return []
}

async function getJson(url: string): Promise<unknown> {
    const response = await fetch(url, { headers: { Accept: 'application/json' } })
    const body = await response.json().catch(() => ({})) as unknown
    if (!response.ok) throw new Error(`ClashKing HTTP ${response.status}: ${JSON.stringify(body).slice(0, 300)}`)
    return body
}

/**
 * Progression du tournoi Ranked courant via les routes dédiées ClashKing.
 * ranked/history identifie le tournoi le plus récent ; son battlelog fournit
 * registeredAttacks et maxBattles, sans déduire le compteur d'un historique générique.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    if (!isSameSiteRequest(req)) return res.status(403).json({ error: 'Origine non autorisée.' })

    const tag = first(req.query.tag).trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    if (!tag) return res.status(400).json({ error: 'TAG joueur manquant.' })
    if (!TAG_PATTERN.test(tag)) return res.status(400).json({ error: 'TAG joueur invalide.' })

    if (!await allowApiRequest(req, 'ranked-progress', 60)) {
        return res.status(429).json({ error: 'Trop de requêtes. Réessaie dans une minute.' })
    }

    try {
        const player = `https://api.clashk.ing/v2/player/${encodeURIComponent(`#${tag}`)}`
        const historyBody = await getJson(`${player}/ranked/history`)
        const history = asItems(historyBody)

        if (!history.length) {
            return res.status(200).json({
                available: false,
                count: null,
                quota: null,
                leagueName: null,
                reason: 'no-ranked-season',
                sources: { rankedHistory: true, rankedSeasons: 0 },
            })
        }

        // ClashKing renvoie l'historique du plus récent au plus ancien.
        // On choisit le premier tournoi possédant un seasonId valide.
        const season = history.find(item => typeof item.seasonId === 'string' || typeof item.seasonId === 'number')
        if (!season) {
            return res.status(200).json({
                available: false,
                count: null,
                quota: null,
                leagueName: null,
                reason: 'ranked-season-id-missing',
                sources: { rankedHistory: true, rankedSeasons: history.length },
            })
        }

        const seasonId = String(season.seasonId)
        const battlelog = asObject(await getJson(`${player}/ranked/${encodeURIComponent(seasonId)}/battlelog`))
        const countValue = battlelog.registeredAttacks
        const quotaValue = battlelog.maxBattles
        const count = typeof countValue === 'number' && Number.isFinite(countValue) ? countValue : null
        const quota = typeof quotaValue === 'number' && Number.isFinite(quotaValue) ? quotaValue : null
        const league = asObject(battlelog.league)
        const historyLeague = asObject(season.league)
        const leagueName = typeof league.name === 'string'
            ? league.name
            : typeof historyLeague.name === 'string' ? historyLeague.name : null

        return res.status(200).json({
            available: count !== null,
            count,
            quota,
            leagueName,
            seasonId,
            reason: count === null ? 'registered-attacks-missing' : null,
            source: 'ranked-season-battlelog',
            sources: {
                rankedHistory: true,
                rankedBattlelog: true,
                registeredAttacks: count,
                maxBattles: quota,
            },
        })
    } catch (error) {
        return res.status(502).json({
            available: false,
            count: null,
            quota: null,
            leagueName: null,
            reason: 'ranked-api-unavailable',
            error: error instanceof Error ? error.message : 'ClashKing indisponible',
        })
    }
}
