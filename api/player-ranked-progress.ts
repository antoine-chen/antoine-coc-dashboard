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

/** Horodatage Supercell compact (20261214T101500.000Z), ISO, ou timestamp Unix (s / ms). */
function toTime(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value < 1e11 ? value * 1000 : value
    if (typeof value !== 'string') return null
    const compact = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/)
    const parsed = Date.parse(compact ? `${compact[1]}-${compact[2]}-${compact[3]}T${compact[4]}:${compact[5]}:${compact[6]}Z` : value)
    return Number.isNaN(parsed) ? null : parsed
}

// battleTime numérique = DURÉE du combat en secondes (ex. 170) : seule la date réelle (battleTimestamp) compte.
const itemTime = (item: Item) => toTime(
    item.battleTimestamp ?? item.battle_timestamp
    ?? (typeof item.battleTime === 'string' ? item.battleTime : undefined)
    ?? (typeof item.battle_time === 'string' ? item.battle_time : undefined)
    ?? item.time ?? item.timestamp ?? item.date ?? item.createdAt)
const isRankedBattle = (item: Item) => /ranked|legend/i.test(String(item.battleType ?? item.battle_type ?? item.type ?? item.mode ?? ''))
const isAttack = (item: Item) => item.attack !== false && item.isAttack !== false && item.is_attack !== false

/** Réduit un JSON volumineux pour le mode debug (2 premiers éléments de chaque tableau). */
const preview = (body: unknown): unknown => JSON.parse(JSON.stringify(body, (_key, value) => Array.isArray(value) ? value.slice(0, 2) : value) ?? 'null')

export default async function handler(req: VercelRequest, res: VercelResponse) {
    res.setHeader('Cache-Control', 'no-store')
    // Debug : uniquement hors production, et autorise l'ouverture directe dans le navigateur (Sec-Fetch-Site: none).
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
    /** Appel qui ne lève jamais : l'échec est noté dans `trace` pour comprendre quelle source a répondu quoi. */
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

    // ── Source 1 : routes ranked ClashKing. L'identifiant de saison vient de ranked/history,
    //    sinon de league/history (la route déjà utilisée par la page Stats).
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
        // Une saison déjà terminée ne doit pas compter comme le tournoi en cours.
        const end = toTime(battlelog.endTime ?? battlelog.end_time ?? battlelog.seasonEnd)
        if (end !== null && end < Date.now()) { trace.push(`ranked/${id}/battlelog: saison terminée, ignorée`); continue }
        const registered = numberOf(battlelog.registeredAttacks) ?? numberOf(battlelog.registered_attacks) ?? numberOf(battlelog.attacks)
        const listed = asItems(battlelog).filter(isAttack).length
        const found = registered ?? (listed > 0 ? listed : null)
        if (found === null) continue
        // Un compteur à 0 est suspect (mauvaise saison, tournoi non démarré) : on passe aux autres sources.
        if (found === 0) { trace.push(`ranked/${id}/battlelog: compteur à 0, non fiable`); continue }
        count = found
        quota = numberOf(battlelog.maxBattles) ?? numberOf(battlelog.max_battles)
        const league = asObject(battlelog.league)
        if (typeof league.name === 'string') leagueName = league.name
        seasonId = id
        source = 'ranked-season-battlelog'
        break
    }

    // ── Source 2 : historique de combats ClashKing depuis le début du cycle.
    if (count === null) {
        const params = after ? `?time[after]=${encodeURIComponent(after)}` : ''
        const items = asItems(await attempt('battlelog/history', `${player}/battlelog/history${params}`))
        const ranked = items.filter(item => isRankedBattle(item) && isAttack(item) && (afterMs === null || (itemTime(item) ?? afterMs) >= afterMs))
        if (ranked.length) { count = ranked.length; source = 'battlelog-history'; estimated = true }
        else if (items.length) trace.push(`battlelog/history: ${items.length} combats mais aucun ranked reconnu`)
    }

    // ── Source 3 : journal de combats officiel Supercell (exige un horodatage pour ne pas compter les semaines passées).
    if (count === null && token) {
        const body = await attempt('official battlelog', `https://cocproxy.royaleapi.dev/v1/players/%23${encodeURIComponent(tag)}/battlelog`, { Authorization: `Bearer ${token}`, Accept: 'application/json' })
        const allItems = asItems(body)
        const items = allItems.filter(item => isRankedBattle(item) && isAttack(item))
        const dated = items.filter(item => itemTime(item) !== null)
        // Résumé du journal : permet de voir si la fenêtre remonte jusqu'au début du cycle.
        const times = dated.map(item => itemTime(item) as number).sort((x, y) => x - y)
        const byType: Record<string, number> = {}
        for (const item of allItems) { const k = `${String(item.battleType ?? '?')}${item.attack === false ? '(défense)' : ''}`; byType[k] = (byType[k] ?? 0) + 1 }
        const summary = {
            total: allItems.length, byType, rankedAttacks: items.length,
            oldest: times.length ? new Date(times[0]).toISOString() : null,
            newest: times.length ? new Date(times[times.length - 1]).toISOString() : null,
            cycleStart: afterMs !== null ? new Date(afterMs).toISOString() : null,
        }
        trace.push(`official battlelog résumé: ${JSON.stringify(summary)}`)
        if (debug) samples['official summary'] = summary
        const recent = afterMs !== null ? dated.filter(item => (itemTime(item) as number) >= afterMs).length : 0
        if (recent > 0) { count = recent; source = 'official-battlelog'; estimated = true }
        else if (dated.length) trace.push('official battlelog: aucun combat ranked depuis le début du cycle, ignoré')
        else if (items.length) trace.push('official battlelog: combats ranked sans horodatage, ignorés pour éviter de compter les semaines passées')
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
        ...(debug ? { samples } : {}),
    })
}