import type { Account, TodoItem, TodoKind, TodoStatus } from '../types'
import { normalizePlayerTag } from '../data/defaults'

type Item = Record<string, unknown>

export type DetectedTask = {
    key: string
    kind: TodoKind
    title: string
    detail: string
    endsAt: number | null
    done: boolean
    rankedCount?: number
    rankedQuota?: number | null
    rankedPeriod?: string
}
export type DetectionResult = { tasks: DetectedTask[]; failed: Set<TodoKind>; errors: string[] }

const HOUR = 3_600_000

export const URGENT_THRESHOLD_MS: Record<TodoKind, number> = {
    gdc: 12 * HOUR,
    ldc: 12 * HOUR,
    raid: 12 * HOUR,
    ranked: 24 * HOUR,
    custom: 12 * HOUR,
}


const cache = new Map<string, { expires: number; promise: Promise<unknown> }>()

export function clearTaskCache() { cache.clear() }

function getJson(url: string, ttl: number | ((body: unknown) => number) = 45_000): Promise<unknown> {
    const now = Date.now()
    const hit = cache.get(url)
    if (hit && hit.expires > now) return hit.promise
    if (cache.size > 150) {
        for (const [key, value] of cache) if (value.expires <= now) cache.delete(key)
    }
    const entry = { expires: now + 60_000, promise: undefined as unknown as Promise<unknown> }
    entry.promise = fetch(url).then(async response => {
        const body = await response.json().catch(() => ({})) as unknown
        if (!response.ok) {
            const message = body && typeof body === 'object' && typeof (body as Item).error === 'string' ? (body as Item).error as string : `HTTP ${response.status}`
            throw new Error(message)
        }
        entry.expires = Date.now() + (typeof ttl === 'function' ? ttl(body) : ttl)
        return body
    }).catch(error => {
        if (cache.get(url) === entry) cache.delete(url)
        throw error
    })
    cache.set(url, entry)
    return entry.promise
}

const asObject = (value: unknown): Item => value && typeof value === 'object' && !Array.isArray(value) ? value as Item : {}
const asItems = (value: unknown): Item[] => Array.isArray(value) ? value as Item[] : []

function timestamp(value: unknown): number | null {
    if (typeof value !== 'string') return null
    const compact = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/)
    const parsed = Date.parse(compact ? `${compact[1]}-${compact[2]}-${compact[3]}T${compact[4]}:${compact[5]}:${compact[6]}Z` : value)
    return Number.isNaN(parsed) ? null : parsed
}

function findMember(war: Item, playerTag: string): Item | null {
    const target = normalizePlayerTag(playerTag)
    if (!target) return null
    for (const side of [war.clan, war.opponent]) {
        const found = asItems(asObject(side).members).find(member => normalizePlayerTag(String(member.tag ?? '')) === target)
        if (found) return found
    }
    return null
}

const attackCount = (member: Item) => asItems(member.attacks).length

async function detectGdc(account: Account, now: number): Promise<DetectedTask | null> {
    const clanTag = (account.regularClanTag ?? account.profile.clanTag ?? '').trim()
    if (!clanTag) return null
    const war = asObject(await getJson(`/api/clan-activity?tag=${encodeURIComponent(clanTag)}&type=currentwar`))
    if (war.state !== 'inWar') return null
    const endsAt = timestamp(war.endTime)
    const member = findMember(war, account.profile.tag)
    if (!endsAt || endsAt <= now || !member) return null
    const total = typeof war.attacksPerMember === 'number' ? war.attacksPerMember : 2
    const attacks = attackCount(member)
    return { key: `gdc:${endsAt}`, kind: 'gdc', title: 'Guerre de clans', detail: `${attacks}/${total} attaques`, endsAt, done: attacks >= total }
}

async function detectLdc(account: Account, now: number): Promise<DetectedTask | null> {
    const clanTag = (account.leagueClanTag ?? account.profile.clanTag ?? '').trim()
    if (!clanTag) return null
    const group = asObject(await getJson(`/api/clan-activity?tag=${encodeURIComponent(clanTag)}&type=leaguegroup`))
    const roundTags = asItems(group.rounds)
        .map(round => [...new Set((Array.isArray(round.warTags) ? round.warTags : []).filter((value): value is string => typeof value === 'string' && value !== '#0'))])
        .filter(tags => tags.length > 0)
    for (let index = roundTags.length - 1; index >= 0; index--) {
        const results = await Promise.allSettled(roundTags[index].map(warTag => getJson(
            `/api/clan-activity?tag=${encodeURIComponent(warTag)}&type=leaguewar`,
            body => asObject(body).state === 'warEnded' ? 6 * HOUR : 45_000,
        )))
        const wars = results.filter((result): result is PromiseFulfilledResult<unknown> => result.status === 'fulfilled').map(result => asObject(result.value))
        const active = wars.find(war => war.state === 'inWar' && findMember(war, account.profile.tag))
        if (active) {
            const endsAt = timestamp(active.endTime)
            const member = findMember(active, account.profile.tag)
            if (!endsAt || endsAt <= now || !member) return null
            const total = typeof active.attacksPerMember === 'number' ? active.attacksPerMember : 1
            const attacks = attackCount(member)
            return { key: `ldc:${endsAt}`, kind: 'ldc', title: 'Ligue de clans', detail: `${attacks}/${total} attaque${total > 1 ? 's' : ''}`, endsAt, done: attacks >= total }
        }
        if (wars.some(war => war.state === 'warEnded')) break
    }
    return null
}

async function detectRaid(account: Account, now: number): Promise<DetectedTask | null> {
    const clanTag = (account.regularClanTag ?? account.profile.clanTag ?? '').trim()
    if (!clanTag) return null
    const body = asObject(await getJson(`/api/clan-activity?tag=${encodeURIComponent(clanTag)}&type=capitalraids`, 120_000))
    const season = asItems(body.items)[0]
    if (!season || season.state !== 'ongoing') return null
    const start = timestamp(season.startTime)
    const end = timestamp(season.endTime)
    if (!start || !end || now < start || now > end) return null
    const member = asItems(season.members).find(item => normalizePlayerTag(String(item.tag ?? '')) === normalizePlayerTag(account.profile.tag))
    if (!member) return { key: `raid:${end}`, kind: 'raid', title: 'Raids de clan', detail: 'Raid en cours', endsAt: end, done: false }
    const attacks = typeof member.attacks === 'number' ? member.attacks : 0
    const total = (typeof member.attackLimit === 'number' ? member.attackLimit : 0) + (typeof member.bonusAttackLimit === 'number' ? member.bonusAttackLimit : 0)
    return { key: `raid:${end}`, kind: 'raid', title: 'Raids de clan', detail: total > 0 ? `${attacks}/${total} attaques` : 'Raid en cours', endsAt: end, done: total > 0 && attacks >= total }
}

/** Le tournoi Ranked hebdomadaire reste attaquable jusqu’au dimanche soir.
 * On utilise le fuseau local du joueur (pas une heure UTC fixe), afin que le
 * compte à rebours corresponde à la date affichée dans le dashboard.
 */
function nextRankedCycleEnd(now: number): number {
    const end = new Date(now)
    const daysUntilSunday = (7 - end.getDay()) % 7
    end.setDate(end.getDate() + daysUntilSunday)
    end.setHours(23, 59, 59, 999)
    if (end.getTime() <= now) {
        end.setDate(end.getDate() + 7)
    }
    return end.getTime()
}

/** Quota officiel du tournoi Ranked selon le palier affiché sur le profil.
 * Les quotas Legend sont spécifiques : III = 24/semaine, II = 30/semaine,
 * I = 56 sur le tournoi de quatre semaines (8 par jour).
 */
export function rankedQuotaForLeague(league: string): number | null {
    const normalized = league.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const tier = (name: string) => new RegExp(`\\b${name}\\s*\\(?\\s*(\\d{1,2})\\s*\\)?`, 'i').exec(normalized)?.[1]
    const legend = /\blegend\b|\blegende\b/.test(normalized)
    if (legend) {
        if (/\biii\b|\b3\b/.test(normalized)) return 24
        if (/\bii\b|\b2\b/.test(normalized)) return 30
        if (/\bi\b|\b1\b/.test(normalized)) return 56
        return null
    }

    const level = Number(
        tier('skeleton') ?? tier('barbarian') ?? tier('archer') ?? tier('wizard') ??
        tier('valkyrie') ?? tier('witch') ?? tier('golem') ?? tier('p\\.?e\\.?k\\.?k\\.?a') ??
        tier('titan') ?? tier('dragon') ?? tier('electro'),
    )
    if (!Number.isFinite(level) || level < 1 || level > 33) return null
    if (level <= 6) return 6
    if (level <= 12) return 8
    if (level <= 18) return 10
    if (level <= 27) return 12
    if (level <= 30) return 14
    return 18
}

async function detectRanked(account: Account, now: number): Promise<DetectedTask | null> {
    const league = account.profile.rankedLeague
    if (!league || (account.profile.townHallLevel ?? 0) < 7) return null

    const endsAt = nextRankedCycleEnd(now)
    let rankedCount: number | undefined
    let apiQuota: number | null = null
    let rankedPeriod: string | undefined
    try {
        const body = asObject(await getJson(
            `/api/player-ranked-progress?tag=${encodeURIComponent(normalizePlayerTag(account.profile.tag))}`,
            45_000,
        ))
        if (body.available === true && typeof body.count === 'number' && Number.isFinite(body.count)) {
            rankedCount = Math.max(0, body.count)
        }
        if (typeof body.quota === 'number' && Number.isFinite(body.quota) && body.quota > 0) {
            apiQuota = body.quota
        }
        if (body.period === 'rolling-30-days') rankedPeriod = '30 derniers jours'
    } catch {
        rankedCount = undefined
    }
    // Le palier du profil fait foi : certains historiques tiers ne renvoient pas maxBattles.
    // Le quota API reste un secours pour les futurs paliers inconnus.
    const rankedQuota = rankedQuotaForLeague(league) ?? apiQuota
    return {
        key: `ranked:v8:${endsAt}`, kind: 'ranked', title: 'Ranked', detail: league,
        // activity-summary est un total glissant sur 30 jours : il ne permet pas
        // de confirmer que le quota du tournoi courant est atteint.
        endsAt, done: !rankedPeriod && rankedCount !== undefined && rankedQuota !== null && rankedCount >= rankedQuota,
        rankedCount, rankedQuota, rankedPeriod,
    }
}

export async function detectAccountTasks(account: Account, now = Date.now()): Promise<DetectionResult> {
    const jobs: { kind: TodoKind; label: string; silent?: boolean; run: () => Promise<DetectedTask | null> }[] = [
        { kind: 'gdc', label: 'GDC', run: () => detectGdc(account, now) },
        { kind: 'ldc', label: 'LDC', silent: true, run: () => detectLdc(account, now) },
        { kind: 'raid', label: 'Raids', run: () => detectRaid(account, now) },
        { kind: 'ranked', label: 'Ranked', run: () => detectRanked(account, now) },
    ]
    const settled = await Promise.allSettled(jobs.map(job => job.run()))
    const tasks: DetectedTask[] = []
    const failed = new Set<TodoKind>()
    const errors: string[] = []
    settled.forEach((result, index) => {
        const job = jobs[index]
        if (result.status === 'fulfilled') { if (result.value) tasks.push(result.value); return }
        failed.add(job.kind)
        if (!job.silent) errors.push(`${job.label} indisponible pour le moment.`)
    })
    return { tasks, failed, errors }
}

function mergeAuto(previous: TodoItem | undefined, task: DetectedTask): TodoItem {
    let done = task.done
    let detail = task.detail
    let known = true
    if (task.kind === 'ranked') {
        if (task.rankedCount === undefined) {
            known = false
            detail += ' · progression indisponible'
        } else {
            const made = task.rankedCount
            if (task.rankedPeriod) {
                done = false
                detail += ` · ${made} attaques (${task.rankedPeriod})`
                if (task.rankedQuota !== null && task.rankedQuota !== undefined) {
                    detail += ` · objectif ${task.rankedQuota}`
                }
            } else if (task.rankedQuota !== null && task.rankedQuota !== undefined) {
                done = made >= task.rankedQuota
                detail += ` · ${made}/${task.rankedQuota} attaques`
            } else {
                done = false
                detail += ` · ${made} attaque${made > 1 ? 's' : ''}`
            }
        }
    }
    let status: TodoStatus = previous?.status ?? 'todo'
    let locked = previous?.locked
    if (known) {
        if (done) { status = 'done'; locked = false }
        else if (status === 'done' && !locked) status = 'todo'
    }
    return {
        id: previous?.id ?? crypto.randomUUID(),
        kind: task.kind, title: task.title, detail, status, locked, auto: true, key: task.key,
        endsAt: task.endsAt, createdAt: previous?.createdAt ?? Date.now(),
    }
}

export function endOfToday(now: number): number {
    const date = new Date(now)
    date.setHours(24, 0, 0, 0)
    return date.getTime()
}

export function reconcileTodos(current: TodoItem[], detected: DetectedTask[], failed: Set<TodoKind>, now: number): TodoItem[] {
    const byKey = new Map(detected.map(task => [task.key, task]))
    const used = new Set<string>()
    const next: TodoItem[] = []
    for (const item of current) {
        if (!item.auto || !item.key) {
            if (item.repeat === 'daily' && item.endsAt && item.endsAt <= now) {
                next.push({ ...item, status: 'todo', locked: false, endsAt: endOfToday(now) })
            } else next.push(item)
            continue
        }
        if (item.endsAt && item.endsAt <= now) continue
        const task = byKey.get(item.key)
        if (task) { used.add(item.key); next.push(mergeAuto(item, task)); continue }
        if (failed.has(item.kind)) next.push(item)
    }
    for (const task of detected) {
        if (!used.has(task.key)) next.push(mergeAuto(undefined, task))
    }
    return next
}

export function effectiveStatus(item: TodoItem, now: number): TodoStatus {
    if (item.status === 'done' || item.status === 'urgent') return item.status
    if (item.locked || item.repeat === 'daily') return item.status
    if (item.endsAt && item.endsAt - now <= URGENT_THRESHOLD_MS[item.kind]) return 'urgent'
    return 'todo'
}

export function createCustomTodo(title: string, endsAt: number | null, repeat?: 'daily'): TodoItem {
    const now = Date.now()
    return {
        id: crypto.randomUUID(), kind: 'custom', title, status: 'todo', auto: false,
        endsAt: repeat === 'daily' ? endOfToday(now) : endsAt,
        detail: repeat === 'daily' ? 'Tous les jours' : undefined,
        repeat, createdAt: now,
    }
}

export function swapTodos(list: TodoItem[], idA: string, idB: string): TodoItem[] {
    const first = list.findIndex(item => item.id === idA)
    const second = list.findIndex(item => item.id === idB)
    if (first < 0 || second < 0 || first === second) return list
    const next = [...list]
    const held = next[first]
    next[first] = next[second]
    next[second] = held
    return next
}