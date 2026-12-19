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

const numberOf = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null

/**
 * Repli : compte les attaques Ranked de l'historique de combats depuis le début du cycle.
 * La structure exacte dépend de la source ; on ne retient que les combats identifiés « ranked »
 * dont le joueur est l'attaquant. Résultat marqué `estimated` côté réponse.
 */
async function countFromBattleHistory(player: string, after: string): Promise<number | null> {
    const url = new URL(`${player}/battlelog/history`)
    if (after) url.searchParams.set('time[after]', after)
    const items = asItems(await getJson(url.toString()))
    if (!items.length) return null
    const ranked = items.filter(item => {
        const kind = String(item.battleType ?? item.type ?? item.mode ?? '')
        return /ranked/i.test(kind) && item.attack !== false
    })
    return ranked.length
}

/**
 * Progression du tournoi Ranked courant via les routes dédiées ClashKing.
 * ranked/history identifie le tournoi le plus récent ; son battlelog fournit
 * registeredAttacks et maxBattles. Si cette route échoue ou ne donne pas de compteur,
 * on se replie sur l'historique de combats (estimation).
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

    const afterRaw = first(req.query.after)
    const after = afterRaw && !Number.isNaN(Date.parse(afterRaw)) ? new Date(afterRaw).toISOString() : ''
    const player = `https://api.clashk.ing/v2/player/${encodeURIComponent(`#${tag}`)}`

    let count: number | null = null
    let quota: number | null = null
    let leagueName: string | null = null
    let seasonId: string | null = null
    let source: string | null = null
    let reason: string | null = null
    let estimated = false

    try {
        const history = asItems(await getJson(`${player}/ranked/history`))
        // ClashKing renvoie l'historique du plus récent au plus ancien.
        const season = history.find(item => typeof item.seasonId === 'string' || typeof item.seasonId === 'number')
        if (!history.length) reason = 'no-ranked-season'
        else if (!season) reason = 'ranked-season-id-missing'
        else {
            seasonId = String(season.seasonId)
            const historyLeague = asObject(season.league)
            if (typeof historyLeague.name === 'string') leagueName = historyLeague.name
            const battlelog = asObject(await getJson(`${player}/ranked/${encodeURIComponent(seasonId)}/battlelog`))
            count = numberOf(battlelog.registeredAttacks)
            quota = numberOf(battlelog.maxBattles)
            const league = asObject(battlelog.league)
            if (typeof league.name === 'string') leagueName = league.name
            if (count !== null) source = 'ranked-season-battlelog'
            else reason = 'registered-attacks-missing'
        }
    } catch {
        reason = 'ranked-api-unavailable'
    }

    if (count === null) {
        try {
            const fallback = await countFromBattleHistory(player, after)
            if (fallback !== null) {
                count = fallback
                source = 'battlelog-history'
                estimated = true
                reason = null
            }
        } catch { /* on garde la raison de l'échec principal */ }
    }

    return res.status(200).json({
        available: count !== null,
        count,
        quota,
        leagueName,
        seasonId,
        estimated,
        source,
        reason: count === null ? (reason ?? 'ranked-api-unavailable') : null,
    })
}