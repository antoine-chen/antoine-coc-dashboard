import type { Account, PlayerItemLevel, TimedBoost, Upgrade, UpgradeCategory } from '../types'
import { normalizePlayerTag } from '../data/defaults'

/**
 * Export / import d'un compte COC Dashboard :
 * niveaux (bâtiments, héros, troupes, sorts, brigades), ouvriers et laboratoire avec leurs minuteurs
 * (dates absolues, donc identiques d'un appareil à l'autre), boosts et apprentis.
 */
export const EXPORT_FORMAT = 'coc-dashboard-account'
export const EXPORT_VERSION = 1
const MAX_SLOTS = 6

export interface AccountExport {
    format: typeof EXPORT_FORMAT
    version: number
    exportedAt: number
    player: { tag: string; name: string; townHallLevel: number | null }
    levels: {
        troops: PlayerItemLevel[]
        heroes: PlayerItemLevel[]
        spells: PlayerItemLevel[]
        squads: PlayerItemLevel[]
        buildings: PlayerItemLevel[]
    }
    settings: {
        workerCount: number
        builderApprenticeLevel: number
        labAssistantLevel: number
        regularClanTag?: string
        leagueClanTag?: string
    }
    workers: (Upgrade | null)[]
    laboratory: Upgrade | null
    boosts: TimedBoost[]
    helpers: {
        apprenticeAssignment: Account['apprenticeAssignment']
        labAssistantAssignment: Account['labAssistantAssignment']
        builderHelperReadyAt?: number
        labHelperReadyAt?: number
    }
}

/* ───────── Export ───────── */

export function buildAccountExport(account: Account, now = Date.now()): AccountExport {
    const profile = account.profile
    return {
        format: EXPORT_FORMAT,
        version: EXPORT_VERSION,
        exportedAt: now,
        player: { tag: normalizePlayerTag(profile.tag), name: profile.name, townHallLevel: profile.townHallLevel },
        levels: {
            troops: profile.troops ?? [],
            heroes: profile.heroes ?? [],
            spells: profile.spells ?? [],
            squads: profile.squads ?? [],
            buildings: profile.buildingLevels ?? [],
        },
        settings: {
            workerCount: account.workerCount,
            builderApprenticeLevel: account.builderApprenticeLevel || 1,
            labAssistantLevel: account.labAssistantLevel || 1,
            regularClanTag: account.regularClanTag,
            leagueClanTag: account.leagueClanTag,
        },
        workers: Array.from({ length: MAX_SLOTS }, (_, index) => account.workers[index] ?? null),
        laboratory: account.laboratory ?? null,
        boosts: account.boosts ?? [],
        helpers: {
            apprenticeAssignment: account.apprenticeAssignment ?? null,
            labAssistantAssignment: account.labAssistantAssignment ?? null,
            builderHelperReadyAt: account.builderHelperReadyAt,
            labHelperReadyAt: account.labHelperReadyAt,
        },
    }
}

export function serializeAccountExport(account: Account): string {
    return JSON.stringify(buildAccountExport(account), null, 2)
}

export function exportFileName(account: Account, now = Date.now()): string {
    return `coc-dashboard-${normalizePlayerTag(account.profile.tag)}-${new Date(now).toISOString().slice(0, 10)}.json`
}

/* ───────── Validation ───────── */

type Obj = Record<string, unknown>
const isObj = (value: unknown): value is Obj => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const num = (value: unknown): number | undefined => typeof value === 'number' && Number.isFinite(value) ? value : undefined
const str = (value: unknown, max = 100): string | undefined => typeof value === 'string' && value.length > 0 && value.length <= max ? value : undefined
const clampInt = (value: unknown, min: number, max: number, fallback: number) => {
    const parsed = num(value)
    return parsed === undefined ? fallback : Math.min(max, Math.max(min, Math.round(parsed)))
}

const CATEGORIES = new Set<string>(['building', 'hero', 'troop', 'spell', 'siege', 'brigade'])
const BOOST_KINDS = new Set<string>(['builder-potion', 'builder-snack', 'builder-helper', 'lab-potion', 'lab-snack', 'lab-helper'])

function sanitizeLevels(value: unknown, label: string): PlayerItemLevel[] {
    if (value === undefined || value === null) return []
    if (!Array.isArray(value)) throw new Error(`La liste « ${label} » est invalide dans le fichier.`)
    const result: PlayerItemLevel[] = []
    for (const item of value.slice(0, 2000)) {
        if (!isObj(item)) continue
        const name = str(item.name)
        const level = num(item.level)
        if (!name || level === undefined || level < 1 || level > 200) continue
        const entry: PlayerItemLevel = { name, level }
        const maxLevel = num(item.maxLevel)
        if (maxLevel !== undefined) entry.maxLevel = maxLevel
        const village = str(item.village, 30)
        if (village) entry.village = village
        const instanceId = str(item.instanceId, 120)
        if (instanceId) entry.instanceId = instanceId
        result.push(entry)
    }
    return result
}

function sanitizeUpgrade(value: unknown, label: string): Upgrade | null {
    if (value === undefined || value === null) return null
    if (!isObj(value)) throw new Error(`${label} : amélioration invalide dans le fichier.`)
    const id = str(value.id, 128)
    const name = str(value.name)
    const category = typeof value.category === 'string' && CATEGORIES.has(value.category) ? value.category as UpgradeCategory : undefined
    const durationMinutes = num(value.durationMinutes)
    const startedAt = num(value.startedAt)
    const endsAt = num(value.endsAt)
    if (!id || !name || !category || durationMinutes === undefined || startedAt === undefined || endsAt === undefined || endsAt < startedAt) {
        throw new Error(`${label} : amélioration invalide dans le fichier.`)
    }
    const upgrade: Upgrade = { id, name, category, durationMinutes, startedAt, endsAt, status: 'active', manualDuration: value.manualDuration === true }
    const levelFrom = num(value.levelFrom)
    if (levelFrom !== undefined) upgrade.levelFrom = levelFrom
    const levelTo = num(value.levelTo)
    if (levelTo !== undefined) upgrade.levelTo = levelTo
    const playerItemId = str(value.playerItemId, 120)
    if (playerItemId) upgrade.playerItemId = playerItemId
    return upgrade
}

function sanitizeBoosts(value: unknown): TimedBoost[] {
    if (value === undefined || value === null) return []
    if (!Array.isArray(value) || value.length > 500) throw new Error('La liste des boosts est invalide dans le fichier.')
    return value.map(item => {
        if (!isObj(item)) throw new Error('Boost invalide dans le fichier.')
        const id = str(item.id, 128)
        const name = str(item.name)
        const startedAt = num(item.startedAt)
        const endsAt = num(item.endsAt)
        if (!id || !name || typeof item.kind !== 'string' || !BOOST_KINDS.has(item.kind) || startedAt === undefined || endsAt === undefined) {
            throw new Error('Boost invalide dans le fichier.')
        }
        const boost: TimedBoost = { id, name, kind: item.kind as TimedBoost['kind'], startedAt, endsAt }
        if (item.group === 'worker' || item.group === 'lab') boost.group = item.group
        const multiplier = num(item.multiplier)
        if (multiplier !== undefined && multiplier >= 1 && multiplier <= 100) boost.multiplier = multiplier
        return boost
    })
}

const timing = (value: Obj) => ({
    nextWorkAt: num(value.nextWorkAt),
    activeUntil: num(value.activeUntil),
    assignedAt: num(value.assignedAt),
    previousEndsAt: num(value.previousEndsAt),
})

function sanitizeApprentice(value: unknown): Account['apprenticeAssignment'] {
    if (!isObj(value)) return null
    const slot = num(value.slot)
    if (slot === undefined || !Number.isInteger(slot) || slot < 0 || slot >= MAX_SLOTS) return null
    return { slot, untilFinished: value.untilFinished === true, ...timing(value) }
}

function sanitizeLabAssistant(value: unknown): Account['labAssistantAssignment'] {
    if (!isObj(value)) return null
    return { untilFinished: value.untilFinished === true, ...timing(value) }
}

/**
 * Lit un export de compte et vérifie qu'il appartient bien au compte visé.
 * Lève une erreur lisible au moindre doute : rien n'est modifié tant que l'export n'est pas valide.
 */
export function parseAccountExport(text: string, expectedTag: string): AccountExport {
    let raw: unknown
    try { raw = JSON.parse(text) } catch { throw new Error('JSON invalide : vérifie que tu as copié tout le contenu du fichier.') }
    if (!isObj(raw) || raw.format !== EXPORT_FORMAT) {
        throw new Error('Ce fichier n’est pas un export de compte COC Dashboard. Pour l’export du jeu Clash of Clans, utilise « Village du jeu ».')
    }
    const version = num(raw.version)
    if (version === undefined || version < 1 || version > EXPORT_VERSION) {
        throw new Error('Version d’export non reconnue : mets l’application à jour sur cet appareil.')
    }

    const player = isObj(raw.player) ? raw.player : {}
    const tag = typeof player.tag === 'string' ? normalizePlayerTag(player.tag) : ''
    if (!tag) throw new Error('TAG du joueur introuvable dans cet export. Import bloqué pour éviter de modifier le mauvais compte.')
    const expected = normalizePlayerTag(expectedTag)
    if (tag !== expected) throw new Error(`Cet export appartient au joueur #${tag}, pas au compte #${expected}. Aucun changement effectué.`)

    const levels = isObj(raw.levels) ? raw.levels : {}
    const settings = isObj(raw.settings) ? raw.settings : {}
    const helpers = isObj(raw.helpers) ? raw.helpers : {}

    if (raw.workers !== undefined && (!Array.isArray(raw.workers) || raw.workers.length > 12)) throw new Error('La liste des ouvriers est invalide dans le fichier.')
    const sourceWorkers: unknown[] = Array.isArray(raw.workers) ? raw.workers : []
    const workers = Array.from({ length: MAX_SLOTS }, (_, index) => sanitizeUpgrade(sourceWorkers[index], `Ouvrier ${index + 1}`))
    const laboratory = sanitizeUpgrade(raw.laboratory, 'Laboratoire')

    // Une affectation d'apprenti n'a de sens que si l'amélioration visée existe.
    let apprenticeAssignment = sanitizeApprentice(helpers.apprenticeAssignment)
    if (apprenticeAssignment && !workers[apprenticeAssignment.slot]) apprenticeAssignment = null
    let labAssistantAssignment = sanitizeLabAssistant(helpers.labAssistantAssignment)
    if (labAssistantAssignment && !laboratory) labAssistantAssignment = null

    return {
        format: EXPORT_FORMAT,
        version,
        exportedAt: num(raw.exportedAt) ?? Date.now(),
        player: {
            tag,
            name: str(player.name) ?? 'Joueur',
            townHallLevel: num(player.townHallLevel) ?? null,
        },
        levels: {
            troops: sanitizeLevels(levels.troops, 'troupes'),
            heroes: sanitizeLevels(levels.heroes, 'héros'),
            spells: sanitizeLevels(levels.spells, 'sorts'),
            squads: sanitizeLevels(levels.squads, 'brigades'),
            buildings: sanitizeLevels(levels.buildings, 'bâtiments'),
        },
        settings: {
            workerCount: clampInt(settings.workerCount, 2, MAX_SLOTS, MAX_SLOTS),
            builderApprenticeLevel: clampInt(settings.builderApprenticeLevel, 1, 8, 1),
            labAssistantLevel: clampInt(settings.labAssistantLevel, 1, 12, 1),
            regularClanTag: typeof settings.regularClanTag === 'string' ? settings.regularClanTag.trim().slice(0, 20) : undefined,
            leagueClanTag: typeof settings.leagueClanTag === 'string' ? settings.leagueClanTag.trim().slice(0, 20) : undefined,
        },
        workers,
        laboratory,
        boosts: sanitizeBoosts(raw.boosts),
        helpers: {
            apprenticeAssignment,
            labAssistantAssignment,
            builderHelperReadyAt: num(helpers.builderHelperReadyAt),
            labHelperReadyAt: num(helpers.labHelperReadyAt),
        },
    }
}

/* ───────── Application ───────── */

/** Remplace les données du compte par celles de l'export (le profil Supercell reste synchronisé à part). */
export function applyAccountExport(account: Account, data: AccountExport): Account {
    const profile = { ...account.profile }
    if (data.levels.troops.length) profile.troops = data.levels.troops
    if (data.levels.heroes.length) profile.heroes = data.levels.heroes
    if (data.levels.spells.length) profile.spells = data.levels.spells
    if (data.levels.squads.length) profile.squads = data.levels.squads
    if (data.levels.buildings.length) profile.buildingLevels = data.levels.buildings

    return {
        ...account,
        profile,
        workerCount: data.settings.workerCount,
        builderApprenticeLevel: data.settings.builderApprenticeLevel,
        labAssistantLevel: data.settings.labAssistantLevel,
        ...(data.settings.regularClanTag !== undefined ? { regularClanTag: data.settings.regularClanTag } : {}),
        ...(data.settings.leagueClanTag !== undefined ? { leagueClanTag: data.settings.leagueClanTag } : {}),
        workers: Array.from({ length: MAX_SLOTS }, (_, index) => data.workers[index] ?? null),
        laboratory: data.laboratory,
        boosts: data.boosts,
        apprenticeAssignment: data.helpers.apprenticeAssignment ?? null,
        labAssistantAssignment: data.helpers.labAssistantAssignment ?? null,
        builderHelperReadyAt: data.helpers.builderHelperReadyAt,
        labHelperReadyAt: data.helpers.labHelperReadyAt,
        helperReadyAt: undefined,
    }
}