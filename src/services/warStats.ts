import { normalizePlayerTag } from '../data/defaults'

export type Item = Record<string, unknown>
export type WarKind = 'random' | 'cwl'
export type WarStats = { played: number; wins: number; draws: number; defeats: number; attacks: number; triples: number; wars: Item[] }
export type WarResult = 'win' | 'draw' | 'loss' | null

export function timestamp(value: unknown): number | null {
    if (typeof value !== 'string') return null
    const compact = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/)
    const parsed = Date.parse(compact ? `${compact[1]}-${compact[2]}-${compact[3]}T${compact[4]}:${compact[5]}:${compact[6]}Z` : value)
    return Number.isNaN(parsed) ? null : parsed
}

export function warResult(war: Item): WarResult {
    const clan = war.clan as Item | undefined
    const opponent = war.opponent as Item | undefined
    const mine = typeof clan?.stars === 'number' ? clan.stars : null
    const theirs = typeof opponent?.stars === 'number' ? opponent.stars : null
    if (mine === null || theirs === null) return null
    return mine > theirs ? 'win' : mine === theirs ? 'draw' : 'loss'
}

export function summarizeWars(items: Item[]): WarStats {
    const result: WarStats = { played: 0, wins: 0, draws: 0, defeats: 0, attacks: 0, triples: 0, wars: [] }
    for (const war of items) {
        const attacks = Array.isArray(war.attacks) ? war.attacks as Item[] : []
        // L'endpoint ClashKing est filtré par joueur : une entrée = une guerre de ce joueur.
        if (attacks.length === 0) continue
        result.played += 1
        const outcome = warResult(war)
        if (outcome === 'win') result.wins += 1
        else if (outcome === 'draw') result.draws += 1
        result.wars.push(war)
        for (const attack of attacks) {
            result.attacks += 1
            if (attack.stars === 3) result.triples += 1
        }
    }
    result.defeats = Math.max(0, result.played - result.wins - result.draws)
    result.wars.sort((a, b) => (timestamp(b.endTime) ?? 0) - (timestamp(a.endTime) ?? 0))
    return result
}

export function percentage(value: number, total: number): string {
    return total > 0 ? `${Math.round(value / total * 100)} %` : '—'
}

const cache = new Map<string, { expires: number; promise: Promise<Item[]> }>()

/** Guerres des 6 derniers mois d'un joueur (cache de 5 minutes, partagé entre les recherches). */
export function fetchPlayerWars(tag: string, type: WarKind): Promise<Item[]> {
    const key = `${normalizePlayerTag(tag)}:${type}`
    const hit = cache.get(key)
    if (hit && hit.expires > Date.now()) return hit.promise
    const entry = {
        expires: Date.now() + 5 * 60_000,
        promise: fetch(`/api/player-war-stats?tag=${encodeURIComponent(normalizePlayerTag(tag))}&type=${type}`).then(async response => {
            const body = await response.json().catch(() => ({})) as { items?: Item[]; error?: string }
            if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`)
            return Array.isArray(body.items) ? body.items : []
        }),
    }
    entry.promise.catch(() => { if (cache.get(key) === entry) cache.delete(key) })
    cache.set(key, entry)
    return entry.promise
}