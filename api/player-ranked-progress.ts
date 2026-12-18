import { allowApiRequest, isSameSiteRequest } from '../src/server/push-store.js'

interface VercelRequest {
    query: {
        tag?: string | string[]
        after?: string | string[]
        before?: string | string[]
    }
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
    for (const key of ['items', 'battles', 'history']) {
        const candidate = object[key]
        if (Array.isArray(candidate)) {
            return candidate.filter(item => item && typeof item === 'object' && !Array.isArray(item)) as Item[]
        }
    }
    for (const key of ['data', 'result']) {
        const nested = object[key]
        if (nested && nested !== value) {
            const items = asItems(nested)
            if (items.length) return items
        }
    }
    return []
}

function parseBattleTime(value: unknown): number | null {
    if (typeof value !== 'string') return null
    const compact = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/)
    const parsed = Date.parse(compact
        ? `${compact[1]}-${compact[2]}-${compact[3]}T${compact[4]}:${compact[5]}:${compact[6]}Z`
        : value)
    return Number.isFinite(parsed) ? parsed : null
}

async function getJson(url: string): Promise<unknown> {
    const response = await fetch(url, { headers: { Accept: 'application/json' } })
    const body = await response.json().catch(() => ({})) as unknown
    if (!response.ok) throw new Error(`ClashKing HTTP ${response.status}`)
    return body
}

/**
 * Compte uniquement les combats Ranked observés pendant le tournoi hebdomadaire
 * transmis par le navigateur. Les historiques de saisons ne contiennent pas
 * nécessairement le tournoi actuellement ouvert.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    if (!isSameSiteRequest(req)) return res.status(403).json({ error: 'Origine non autorisée.' })

    const tag = first(req.query.tag).trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    if (!tag) return res.status(400).json({ error: 'TAG joueur manquant.' })
    if (!TAG_PATTERN.test(tag)) return res.status(400).json({ error: 'TAG joueur invalide.' })

    const after = first(req.query.after).trim()
    const before = first(req.query.before).trim()
    const afterMs = Date.parse(after)
    const beforeMs = Date.parse(before)
    if (!after || !before || !Number.isFinite(afterMs) || !Number.isFinite(beforeMs) || afterMs >= beforeMs) {
        return res.status(400).json({ error: 'Période Ranked invalide.' })
    }

    if (!await allowApiRequest(req, 'ranked-progress', 60)) {
        return res.status(429).json({ error: 'Trop de requêtes. Réessaie dans une minute.' })
    }

    try {
        const player = `https://api.clashk.ing/v2/player/${encodeURIComponent(`#${tag}`)}`
        const params = new URLSearchParams()
        params.set('time[after]', after)
        params.set('time[before]', before)
        const body = await getJson(`${player}/battlelog/history?${params.toString()}`)
        const battles = asItems(body)
        const rankedAttacks = battles.filter(battle => {
            const mode = String(battle.battleMode ?? '').trim().toLowerCase()
            if (mode !== 'ranked') return false
            const battleAt = parseBattleTime(battle.battleTime)
            // Le filtre côté API fait foi si une ancienne ligne ne contient pas battleTime.
            return battleAt === null || (battleAt >= afterMs && battleAt <= beforeMs)
        })

        res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=30')
        return res.status(200).json({
            available: true,
            count: rankedAttacks.length,
            quota: null,
            period: 'current-week',
            source: 'battlelog-history',
            sources: {
                battlelog: true,
                totalBattles: battles.length,
                rankedBattles: rankedAttacks.length,
            },
        })
    } catch (error) {
        res.setHeader('Cache-Control', 'no-store')
        return res.status(502).json({
            available: false,
            count: null,
            quota: null,
            reason: 'ranked-battlelog-unavailable',
            error: error instanceof Error ? error.message : 'ClashKing indisponible',
        })
    }
}
