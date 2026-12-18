import { normalizePlayerTag } from '../data/defaults'

type Item = Record<string, unknown>
export type RankMove = 'up' | 'down' | 'stay' | null

export type RankedSeason = {
    seasonId: string
    label: string
    tierId: number | null
    tierName: string
    iconUrl: string | null
    placement: number | null
    trophies: number | null
    attackWins: number | null
    attackLosses: number | null
    attackDraws: number | null
    /** Attaques effectuées : toujours calculées à partir des données reçues, jamais écrites en dur. */
    attacks: number | null
    move: RankMove
}

export type RankedSummary = { seasons: RankedSeason[]; ups: number; downs: number; stays: number }
type RankedResponse = { official: Item[]; items: Item[]; tiers: Item[] }

type ParsedSeason = Omit<RankedSeason, 'attacks' | 'move'> & {
    /** Total d'attaques fourni tel quel par la source, s'il existe. */
    attacksReported: number | null
    explicit: RankMove
}

function num(item: Item, keys: string[]): number | null {
    for (const key of keys) {
        const value = item[key]
        if (typeof value === 'number' && Number.isFinite(value)) return value
        if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value)
    }
    return null
}

function text(item: Item, keys: string[]): string | null {
    for (const key of keys) {
        const value = item[key]
        if (typeof value === 'string' && value.trim()) return value.trim()
        if (typeof value === 'number' && Number.isFinite(value)) return String(value)
    }
    return null
}

function asItem(value: unknown): Item | null {
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Item : null
}

const toItems = (value: unknown): Item[] =>
    (Array.isArray(value) ? value : []).map(asItem).filter((item): item is Item => item !== null)

/** Un identifiant AAAAMM (ex. 202612 ou 2026-12). */
const DATE_ID = /^(20\d{2})[-/]?(0[1-9]|1[0-2])$/

const formatDate = (date: Date) => date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Paris' })

/** Timestamp Unix en secondes (10 chiffres) ou en millisecondes (13 chiffres). */
function timestampOf(id: string): number | null {
    if (!/^\d+$/.test(id)) return null
    const value = Number(id)
    if (value >= 1e9 && value < 1e11) return value * 1000
    if (value >= 1e12 && value < 1e14) return value
    return null
}

/** Date de la saison au format 01/10/2026. */
function seasonLabel(id: string): string {
    const stamp = timestampOf(id)
    if (stamp !== null) return formatDate(new Date(stamp))
    const match = id.match(DATE_ID)
    if (match) return formatDate(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1, 12)))
    return `Saison ${id}`
}

/** Clé de tri chronologique : valeur numérique de l'identifiant (timestamp ou AAAAMM). */
function sortKey(id: string): number {
    if (/^\d+$/.test(id)) return Number(id)
    const match = id.match(DATE_ID)
    return match ? Number(match[1]) * 100 + Number(match[2]) : 0
}

/** Clé de déduplication : « 2025-10 » et « 202510 » désignent la même saison. */
const dedupeKey = (id: string) => id.replace(/\D/g, '') || id

/** Si l'API fournit déjà le résultat de la saison, on l'utilise. Sinon il est déduit de la ligue. */
function explicitMove(item: Item): RankMove {
    const flag = text(item, ['movement', 'promotion', 'result', 'leagueChange', 'change'])
    if (!flag) return null
    if (/^(promot|up|mont)/i.test(flag)) return 'up'
    if (/^(demot|down|desc|relega)/i.test(flag)) return 'down'
    if (/^(stay|same|maint|remain|hold)/i.test(flag)) return 'stay'
    return null
}

/**
 * Nombre d'attaques effectuées sur la saison, calculé uniquement à partir des données reçues :
 * victoires + défaites + égalités, ou le total fourni par la source s'il est plus grand.
 * Aucune valeur par défaut : si la source ne donne rien, on renvoie null (affiché « — »).
 */
function attacksDone(season: Pick<ParsedSeason, 'attackWins' | 'attackLosses' | 'attackDraws' | 'attacksReported'>): number | null {
    const parts = [season.attackWins, season.attackLosses, season.attackDraws]
    const known = parts.filter((value): value is number => value !== null)
    const sum = known.length ? known.reduce((total, value) => total + value, 0) : null
    if (sum === null) return season.attacksReported
    return season.attacksReported === null ? sum : Math.max(sum, season.attacksReported)
}

/** Complète les champs manquants d'une saison avec ceux d'une autre source (la source de base reste prioritaire). */
function fillMissing(base: ParsedSeason, extra: ParsedSeason): ParsedSeason {
    return {
        ...base,
        tierId: base.tierId ?? extra.tierId,
        iconUrl: base.iconUrl ?? extra.iconUrl,
        placement: base.placement ?? extra.placement,
        trophies: base.trophies ?? extra.trophies,
        attackWins: base.attackWins ?? extra.attackWins,
        attackLosses: base.attackLosses ?? extra.attackLosses,
        attackDraws: base.attackDraws ?? extra.attackDraws,
        attacksReported: base.attacksReported ?? extra.attacksReported,
        explicit: base.explicit ?? extra.explicit,
    }
}

const cache = new Map<string, { expires: number; promise: Promise<RankedResponse> }>()

/** Historique Ranked d'un joueur (cache de 5 minutes, partagé entre les recherches). */
export function fetchRankedHistory(tag: string): Promise<RankedResponse> {
    const normalized = normalizePlayerTag(tag)
    const hit = cache.get(normalized)
    if (hit && hit.expires > Date.now()) return hit.promise
    const entry = {
        expires: Date.now() + 5 * 60_000,
        promise: fetch(`/api/player-ranked-history?tag=${encodeURIComponent(normalized)}`).then(async response => {
            const body = await response.json().catch(() => ({})) as { official?: unknown[]; items?: unknown[]; tiers?: unknown[]; error?: string }
            if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`)
            return { official: toItems(body.official), items: toItems(body.items), tiers: toItems(body.tiers) }
        }),
    }
    entry.promise.catch(() => { if (cache.get(normalized) === entry) cache.delete(normalized) })
    cache.set(normalized, entry)
    return entry.promise
}

export function buildRankedHistory(response: RankedResponse): RankedSummary {
    const tiers = new Map<number, { name: string; icon: string | null }>()
    for (const tier of response.tiers) {
        const id = num(tier, ['id'])
        if (id === null) continue
        const icons = asItem(tier.iconUrls)
        tiers.set(id, {
            name: text(tier, ['name']) ?? `Ligue ${id}`,
            icon: text(icons ?? {}, ['small', 'medium', 'large']),
        })
    }

    const parse = (item: Item): ParsedSeason => {
        const nestedTier = asItem(item.leagueTier) ?? asItem(item.league) ?? {}
        const tierId = num(item, ['leagueTierId', 'tierId']) ?? num(nestedTier, ['id'])
        const known = tierId !== null ? tiers.get(tierId) : undefined
        const nestedIcons = asItem(nestedTier.iconUrls)
        const seasonId = text(item, ['leagueSeasonId', 'seasonId', 'season', 'id']) ?? '?'
        return {
            seasonId,
            label: seasonLabel(seasonId),
            tierId,
            tierName: text(nestedTier, ['name']) ?? known?.name ?? (tierId !== null ? `Ligue #${tierId}` : 'Ligue inconnue'),
            iconUrl: text(nestedIcons ?? {}, ['small', 'medium', 'large']) ?? known?.icon ?? null,
            placement: num(item, ['placement', 'rank', 'position']),
            trophies: num(item, ['leagueTrophies', 'trophies']),
            attackWins: num(item, ['attackWins', 'attack_wins']),
            attackLosses: num(item, ['attackLosses', 'attack_losses']),
            attackDraws: num(item, ['attackDraws', 'attack_draws']),
            attacksReported: num(item, ['attacks', 'attackCount', 'attack_count', 'totalAttacks', 'total_attacks', 'battles', 'battleCount']),
            explicit: explicitMove(item),
        }
    }

    // Diagnostic : liste les champs réellement reçus pour la saison la plus récente de chaque source.
    const sample = response.official[0] ?? response.items[0]
    if (sample) console.info('[ranked] champs reçus :', Object.keys(sample).join(', '))

    // L'API officielle est prioritaire ; ClashKing ajoute les saisons absentes ET complète les champs manquants des autres.
    const merged = new Map<string, ParsedSeason>()
    for (const item of response.official) {
        const season = parse(item)
        merged.set(dedupeKey(season.seasonId), season)
    }
    let fromClashKing = 0
    for (const item of response.items) {
        const season = parse(item)
        const key = dedupeKey(season.seasonId)
        const existing = merged.get(key)
        if (existing) {
            merged.set(key, fillMissing(existing, season))
            continue
        }
        merged.set(key, season)
        fromClashKing += 1
    }
    console.info(`[ranked] saisons : ${response.official.length} officielles, ${fromClashKing} ajoutées depuis ClashKing`)

    // Plus récent d'abord.
    const ordered = [...merged.values()].sort((a, b) => sortKey(b.seasonId) - sortKey(a.seasonId))
    const seasons: RankedSeason[] = ordered.map(({ explicit: _explicit, attacksReported: _reported, ...season }, index) => ({
        ...season,
        attacks: attacksDone(ordered[index]),
        move: null,
    }))

    let ups = 0
    let downs = 0
    let stays = 0
    seasons.forEach((season, index) => {
        const older = seasons[index + 1]
        let move: RankMove = ordered[index].explicit
        if (!move && older && season.tierId !== null && older.tierId !== null) {
            move = season.tierId > older.tierId ? 'up' : season.tierId < older.tierId ? 'down' : 'stay'
        }
        season.move = move
        if (move === 'up') ups += 1
        else if (move === 'down') downs += 1
        else if (move === 'stay') stays += 1
    })

    return { seasons, ups, downs, stays }
}