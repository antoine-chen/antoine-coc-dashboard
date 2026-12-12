export type GameDataKind = 'troops' | 'spells' | 'heroes' | 'buildings' | 'traps' | 'squads' | 'guardians'
export interface GameDataCost {
    amount?: number | string | null
    resource?: string
}
export interface GameDataRecord {
    level: number
    town_hall?: number | string
    research_time_seconds?: number | null
    upgrade_time_seconds?: number | null
    build_time_seconds?: number | null
    cost?: number | string | GameDataCost | null
    upgrade_cost?: number | string | GameDataCost | null
    research_cost?: number | string | GameDataCost | null
    build_cost?: number | string | GameDataCost | null
    cost_resource?: string
    resource_type?: string
}
export interface GameDataEntry {
    name: string
    facts?: Record<string, string>
    tables?: { records?: GameDataRecord[] }[]
}
export interface GameDataFile { game_build?: string; entries: GameDataEntry[] }
export interface UpgradeGameInfo { level: number; maxLevel: number; durationSeconds: number | null; townHallRequired?: number; cost?: number | string; costResource?: string }

const cache = new Map<GameDataKind, Promise<GameDataFile>>()
export function loadGameData(kind: GameDataKind): Promise<GameDataFile> {
    const cached = cache.get(kind)
    if (cached) return cached
    const request = fetch(`/api/game-data?type=${kind}`).then(async response => {
        if (!response.ok) throw new Error('Données de progression indisponibles')
        return response.json() as Promise<GameDataFile>
    }).catch(error => { cache.delete(kind); throw error })
    cache.set(kind, request)
    return request
}

export function hasGameDataEntry(file: GameDataFile | undefined, englishName: string): boolean {
    return Boolean(file?.entries.some(item => sameGameName(item.name, englishName)))
}

export function findUpgradeGameInfo(file: GameDataFile | undefined, englishName: string, currentLevel: number): UpgradeGameInfo | null {
    if (!file || currentLevel < 1) return null
    const entry = file.entries.find(item => sameGameName(item.name, englishName))
    if (!entry) return null
    const records = (entry.tables ?? []).flatMap(table => table.records ?? []).filter(record => Number.isFinite(record.level))
    const levels = [...new Map(records.map(record => [record.level, record])).values()].sort((a, b) => a.level - b.level)
    if (!levels.length) return null
    const next = levels.find(record => record.level === currentLevel + 1)
    const maxLevel = Math.max(...levels.map(record => record.level))
    if (!next) return { level: currentLevel, maxLevel, durationSeconds: null }
    const rawTime = next.research_time_seconds ?? next.upgrade_time_seconds ?? next.build_time_seconds ?? null
    const rawTownHall = typeof next.town_hall === 'number' ? next.town_hall : Number(String(next.town_hall ?? '').replace(/\D/g, '')) || undefined
    const rawCost = next.upgrade_cost ?? next.research_cost ?? next.build_cost ?? next.cost ?? undefined
    const costAmount: number | string | undefined =
        rawCost !== null && typeof rawCost === 'object'
            ? (rawCost.amount ?? undefined)
            : (rawCost ?? undefined)
    const costResource =
        rawCost !== null && typeof rawCost === 'object'
            ? rawCost.resource ?? next.cost_resource ?? next.resource_type
            : next.cost_resource ?? next.resource_type
    return { level: currentLevel, maxLevel, durationSeconds: typeof rawTime === 'number' && rawTime > 0 ? rawTime : null, townHallRequired: rawTownHall, cost: costAmount, costResource }
}

function sameGameName(left: string, right: string) {
    const normalize = (value: string) => fold(value).replace(/spell$/, '')
    return normalize(left) === normalize(right)
}

function fold(value: string) {
    return value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
}
