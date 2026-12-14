import type { Account, TodoItem, TodoKind, TodoStatus } from '../types'
import { normalizePlayerTag } from '../data/defaults'
import { fold } from '../utils/Fold'

type Item = Record<string, unknown>

export type DetectedTask = {
    key: string
    kind: TodoKind
    title: string
    detail: string
    endsAt: number | null
    done: boolean
    /** Ranked uniquement : attaques ranked trouvées dans le journal de combat, et quota de la ligue (null = inconnu). */
    rankedCount?: number
    rankedQuota?: number | null
}
export type DetectionResult = { tasks: DetectedTask[]; failed: Set<TodoKind>; errors: string[] }

const HOUR = 3_600_000

/** Une tâche passe en « urgent » quand il reste moins que ce délai. */
export const URGENT_THRESHOLD_MS: Record<TodoKind, number> = {
    gdc: 12 * HOUR,
    ldc: 12 * HOUR,
    raid: 12 * HOUR,
    ranked: 24 * HOUR,
    custom: 12 * HOUR,
}

/**
 * Fin du cycle ranked, en UTC (weekday : 0 = dimanche, 1 = lundi…).
 * Supercell ne fournit pas cet horaire via l'API : à ajuster ici si le minuteur du jeu diffère.
 */
export const RANKED_CYCLE = { weekday: 1, hourUtc: 5 }

/* ───────── Réseau (cache court partagé) ───────── */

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

/* ───────── Détection ───────── */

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
    // On part de la manche la plus récente et on remonte jusqu'à trouver la guerre en cours du joueur.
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

/** Quota d'attaques ranked par cycle (valeurs connues ; null = ligue non répertoriée, aucune détection automatique de fin). */
function rankedRules(league: string): { quota: number | null; daily: boolean } {
    const key = fold(league)
    if (/legend(i{3}|3)/.test(key)) return { quota: 24, daily: false }
    if (/legend(i{2}|2)/.test(key)) return { quota: 30, daily: false }
    if (/legend/.test(key)) return { quota: 8, daily: true }
    if (/skeleton/.test(key)) return { quota: 6, daily: false }
    if (/barbarian/.test(key)) return { quota: 8, daily: false }
    return { quota: null, daily: false }
}

function nextCycleEnd(now: number, daily: boolean): number {
    const date = new Date(now)
    let candidate = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), RANKED_CYCLE.hourUtc)
    for (let index = 0; index < 9; index++) {
        if (candidate > now && (daily || new Date(candidate).getUTCDay() === RANKED_CYCLE.weekday)) return candidate
        candidate += 24 * HOUR
    }
    return candidate
}

async function detectRanked(account: Account, now: number): Promise<DetectedTask | null> {
    const league = account.profile.rankedLeague
    if (!league || (account.profile.townHallLevel ?? 0) < 7) return null
    const rules = rankedRules(league)
    const endsAt = nextCycleEnd(now, rules.daily)
    let rankedCount: number | undefined
    try {
        const log = await getJson(`/api/player?tag=${encodeURIComponent(`#${normalizePlayerTag(account.profile.tag)}`)}&type=battlelog`, 60_000)
        const entries = Array.isArray(log) ? log as Item[] : asItems(asObject(log).items)
        rankedCount = entries.filter(entry => /ranked/i.test(String(entry.battleType ?? '')) && entry.attack === true).length
    } catch {
        rankedCount = undefined
    }
    return {
        key: `ranked:${endsAt}`, kind: 'ranked', title: 'Ranked', detail: `${league} · ${rules.daily ? 'cycle quotidien' : 'cycle hebdomadaire'}`,
        endsAt, done: false, rankedCount, rankedQuota: rules.quota,
    }
}

/** Regarde ce qui existe réellement sur le compte (GDC, LDC, raids, ranked) et renvoie les tâches correspondantes. */
export async function detectAccountTasks(account: Account, now = Date.now()): Promise<DetectionResult> {
    const jobs: { kind: TodoKind; label: string; silent?: boolean; run: () => Promise<DetectedTask | null> }[] = [
        { kind: 'gdc', label: 'GDC', run: () => detectGdc(account, now) },
        // Hors saison, le groupe de ligue renvoie une erreur : ce n'est pas une vraie panne.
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

/* ───────── Fusion avec la liste enregistrée ───────── */

function mergeAuto(previous: TodoItem | undefined, task: DetectedTask): TodoItem {
    let done = task.done
    let detail = task.detail
    let baseline = previous?.baseline
    let known = true
    if (task.kind === 'ranked') {
        if (task.rankedCount === undefined) known = false
        else {
            baseline = baseline ?? task.rankedCount
            const made = Math.max(0, task.rankedCount - baseline)
            if (task.rankedQuota != null) {
                done = made >= task.rankedQuota
                detail += ` · ${Math.min(made, task.rankedQuota)}/${task.rankedQuota} attaques`
            } else {
                done = false
                detail += ` · ${made} attaque${made > 1 ? 's' : ''} détectée${made > 1 ? 's' : ''}`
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
        endsAt: task.endsAt, baseline, createdAt: previous?.createdAt ?? Date.now(),
    }
}

/**
 * Met à jour la liste : crée les tâches détectées, met à jour les existantes (fin, progression, terminé),
 * retire les tâches automatiques dont l'échéance est passée. Les tâches manuelles ne sont jamais touchées.
 */
export function reconcileTodos(current: TodoItem[], detected: DetectedTask[], failed: Set<TodoKind>, now: number): TodoItem[] {
    const byKey = new Map(detected.map(task => [task.key, task]))
    const used = new Set<string>()
    const next: TodoItem[] = []
    for (const item of current) {
        if (!item.auto || !item.key) { next.push(item); continue }
        if (item.endsAt && item.endsAt <= now) continue
        const task = byKey.get(item.key)
        if (task) { used.add(item.key); next.push(mergeAuto(item, task)); continue }
        // Source momentanément injoignable : on garde la tâche telle quelle.
        if (failed.has(item.kind)) next.push(item)
    }
    for (const task of detected) {
        if (!used.has(task.key)) next.push(mergeAuto(undefined, task))
    }
    return next
}

/* ───────── Statut affiché et manipulation ───────── */

/** Statut réellement affiché : « urgent » automatique quand il reste peu de temps (sauf choix manuel de l'utilisateur). */
export function effectiveStatus(item: TodoItem, now: number): TodoStatus {
    if (item.status === 'done' || item.status === 'urgent') return item.status
    if (item.locked) return item.status
    if (item.endsAt && item.endsAt - now <= URGENT_THRESHOLD_MS[item.kind]) return 'urgent'
    return 'todo'
}

export function createCustomTodo(title: string, endsAt: number | null): TodoItem {
    return { id: crypto.randomUUID(), kind: 'custom', title, status: 'todo', auto: false, endsAt, createdAt: Date.now() }
}

/** Échange la place de deux tâches. */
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