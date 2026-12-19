import { allowApiRequest, isSameSiteRequest } from '../src/server/push-store.js'

interface VercelRequest {
    query: { tag?: string | string[]; after?: string | string[]; before?: string | string[]; debug?: string | string[] }
    headers?: Record<string, string | string[] | undefined>
}
interface VercelResponse {
    status(code: number): VercelResponse
    json(body: unknown): void
    setHeader(name: string, value: string): void
}

type Item = Record<string, unknown>

const TAG_PATTERN = /^[0289PYLQGRJCUV]{3,15}$/

const first = (value: string | string[] | undefined): string => Array.isArray(value) ? String(value[0] ?? '') : String(value ?? '')
const asObject = (value: unknown): Item => value && typeof value === 'object' && !Array.isArray(value) ? value as Item : {}
const numberOf = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null

function asItems(value: unknown): Item[] {
    const keep = (list: unknown[]) => list.filter(item => item && typeof item === 'object' && !Array.isArray(item)) as Item[]
    if (Array.isArray(value)) return keep(value)
    const object = asObject(value)
    for (const key of ['items', 'history', 'seasons', 'battles', 'data']) {
        const candidate = object[key]
        if (Array.isArray(candidate)) return keep(candidate)
    }
    return []
}

function toTime(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value < 1e11 ? value * 1000 : value
    if (typeof value !== 'string') return null
    const compact = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/)
    const parsed = Date.parse(compact ? `${compact[1]}-${compact[2]}-${compact[3]}T${compact[4]}:${compact[5]}:${compact[6]}Z` : value)
    return Number.isNaN(parsed) ? null : parsed
}

const itemTime = (item: Item) => toTime(
    item.battleTimestamp ?? item.battle_timestamp
    ?? (typeof item.battleTime === 'string' ? item.battleTime : undefined)
    ?? (typeof item.battle_time === 'string' ? item.battle_time : undefined)
    ?? item.time ?? item.timestamp ?? item.date ?? item.createdAt)
const isRankedBattle = (item: Item) => /ranked|legend/i.test(String(item.battleType ?? item.battle_type ?? item.type ?? item.mode ?? ''))
const isAttack = (item: Item) => item.attack !== false && item.isAttack !== false && item.is_attack !== false

function battleKey(item: Item): string {
    const opponent = asObject(item.opponent)
    const tag = String(item.opponentPlayerTag ?? item.opponent_player_tag ?? item.opponentTag ?? item.opponent_tag ?? opponent.tag ?? '')
        .replace(/[^A-Z0-9]/gi, '').toUpperCase()
    const stars = numberOf(item.stars) ?? -1
    const destruction = numberOf(item.destructionPercentage ?? item.destruction_percentage) ?? -1
    const time = itemTime(item)
    // Le timestamp distingue deux attaques du même adversaire avec le même
    // résultat, sans quoi elles seraient fusionnées en une seule entrée.
    if (tag) return `${tag}|${time ?? 'no-time'}|${stars}|${destruction}`
    return `t|${time ?? 'no-time'}|${stars}|${destruction}`
}

const preview = (body: unknown): unknown => JSON.parse(JSON.stringify(body, (_key, value) => Array.isArray(value) ? value.slice(0, 2) : value) ?? 'null')

export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    const debug = first(req.query.debug) === '1' && process.env.NODE_ENV !== 'production'
    if (!debug && !isSameSiteRequest(req)) return res.status(403).json({ error: 'Origine non autorisée.' })

    const tag = first(req.query.tag).trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
    if (!tag) return res.status(400).json({ error: 'TAG joueur manquant.' })
    if (!TAG_PATTERN.test(tag)) return res.status(400).json({ error: 'TAG joueur invalide.' })

    if (!await allowApiRequest(req, 'ranked-progress', 60)) {
        return res.status(429).json({ error: 'Trop de requêtes. Réessaie dans une minute.' })
    }

    const afterRaw = first(req.query.after)
    const after = afterRaw && !Number.isNaN(Date.parse(afterRaw)) ? new Date(afterRaw).toISOString() : ''
    const afterMs = after ? Date.parse(after) : null
    const player = `https://api.clashk.ing/v2/player/${encodeURIComponent(`#${tag}`)}`
    const token = process.env.SUPERCELL_API_TOKEN

    const trace: string[] = []
    const samples: Record<string, unknown> = {}

    async function getJson(url: string, headers: Record<string, string> = { Accept: 'application/json' }): Promise<unknown> {
        const response = await fetch(url, { headers })
        const body = await response.json().catch(() => ({})) as unknown
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return body
    }
    async function attempt(label: string, url: string, headers?: Record<string, string>): Promise<unknown | null> {
        try {
            const body = await getJson(url, headers)
            trace.push(`${label}: ok`)
            if (debug) samples[label] = preview(body)
            return body
        } catch (error) {
            trace.push(`${label}: ${error instanceof Error ? error.message : 'erreur'}`)
            return null
        }
    }

    let count: number | null = null
    let quota: number | null = null
    let leagueName: string | null = null
    let seasonId: string | null = null
    let source: string | null = null
    let estimated = false
    let battleKeys: string[] = []

    const seasonIds: string[] = []
    const addSeasons = (items: Item[], onlyRecent = false) => {
        for (const item of items.slice(0, 3)) {
            const id = item.seasonId ?? item.leagueSeasonId ?? item.season ?? item.id
            if (onlyRecent) {
                const seasonDate = toTime(typeof id === 'string' && /^\d{4}-\d{2}$/.test(id) ? `${id}-01` : id)
                if (seasonDate === null || Date.now() - seasonDate > 45 * 24 * 3600_000) continue
            }
            if ((typeof id === 'string' || typeof id === 'number') && !seasonIds.includes(String(id))) seasonIds.push(String(id))
            const league = asObject(item.league ?? item.leagueTier)
            if (!leagueName && typeof league.name === 'string') leagueName = league.name
        }
    }
    addSeasons(asItems(await attempt('ranked/history', `${player}/ranked/history`)))
    if (!seasonIds.length) addSeasons(asItems(await attempt('league/history', `${player}/league/history`)), true)

    for (const id of seasonIds) {
        const battlelog = asObject(await attempt(`ranked/${id}/battlelog`, `${player}/ranked/${encodeURIComponent(id)}/battlelog`))
        if (!Object.keys(battlelog).length) continue
        const end = toTime(battlelog.endTime ?? battlelog.end_time ?? battlelog.seasonEnd)
        if (end !== null && end < Date.now()) { trace.push(`ranked/${id}/battlelog: saison terminée, ignorée`); continue }
        const registered = numberOf(battlelog.registeredAttacks) ?? numberOf(battlelog.registered_attacks) ?? numberOf(battlelog.attacks)
        const listed = asItems(battlelog).filter(isAttack).length
        const found = registered ?? (listed > 0 ? listed : null)
        if (found === null) continue
        if (found === 0) { trace.push(`ranked/${id}/battlelog: compteur à 0, non fiable`); continue }
        count = found
        quota = numberOf(battlelog.maxBattles) ?? numberOf(battlelog.max_battles)
        const league = asObject(battlelog.league)
        if (typeof league.name === 'string') leagueName = league.name
        seasonId = id
        source = 'ranked-season-battlelog'
        break
    }

    if (count === null) {
        const merged = new Map<string, Item>()
        const inCycle = (item: Item, requireDate: boolean) => {
            const time = itemTime(item)
            if (time === null) return !requireDate
            return afterMs === null || time >= afterMs
        }

        const params = after ? `?time[after]=${encodeURIComponent(after)}` : ''
        const history = asItems(await attempt('battlelog/history', `${player}/battlelog/history${params}`))
        const historyRanked = history.filter(item => isRankedBattle(item) && isAttack(item) && inCycle(item, false))
        for (const item of historyRanked) merged.set(battleKey(item), item)
        trace.push(`battlelog/history: ${historyRanked.length} attaque(s) ranked`)

        if (token) {
            const body = await attempt('official battlelog', `https://cocproxy.royaleapi.dev/v1/players/%23${encodeURIComponent(tag)}/battlelog`, { Authorization: `Bearer ${token}`, Accept: 'application/json' })
            const official = asItems(body).filter(item => isRankedBattle(item) && isAttack(item) && itemTime(item) !== null && inCycle(item, true))
            for (const item of official) if (!merged.has(battleKey(item))) merged.set(battleKey(item), item)
            trace.push(`official battlelog: ${official.length} attaque(s) ranked dans le cycle`)
        }

        if (merged.size > 0) {
            count = merged.size
            source = 'battlelog-merged'
            estimated = true
            battleKeys = []
            merged.forEach((_value, key) => {
                battleKeys.push(key)
            })
        }
    }

    console.info('[ranked-progress]', tag, JSON.stringify({ count, quota, source, trace }))

    return res.status(200).json({
        available: count !== null,
        count,
        quota,
        leagueName,
        seasonId,
        estimated,
        source,
        reason: count === null ? (seasonIds.length ? 'registered-attacks-missing' : 'no-ranked-season') : null,
        trace,
        battles: battleKeys,
        ...(debug ? { samples } : {}),
    })
}
