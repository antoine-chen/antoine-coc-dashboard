import type { VercelRequest, VercelResponse } from '@vercel/node'

export type PushSettings = { enabled: boolean; beforeEnabled: boolean; beforeMinutes: number; endEnabled: boolean; remindersEnabled: boolean; reminderCount: number; reminderIntervalMinutes: number; finalEnabled: boolean; finalMinutes: number }
export type PushUpgrade = { id: string; name: string; endsAt: number; level?: string }
export type PushAccount = { id: string; name: string; tag?: string; enabled: boolean; settings: PushSettings; upgrades: PushUpgrade[] }
export type PushJob = { accountId: string; accountName: string; accountTag?: string; upgradeId: string; upgradeName: string; upgradeLevel?: string; endsAt?: number; type: 'before'|'end'|'reminder'|'final'; dueAt: number; sent: boolean; reminderIndex?: number; reminderTotal?: number }
export type PushInstallation = { installationId: string; subscription: Record<string, unknown>; jobs: Record<string, PushJob>; updatedAt: number }

const PREFIX = 'coc-dashboard:push:v2:'
export const INSTALLATION_ID_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i

export function json(res: VercelResponse, status: number, body: unknown) { res.status(status); res.setHeader('Cache-Control', 'no-store'); res.json(body) }
export async function redis(command: (string|number)[]): Promise<any> {
    // L'intégration Upstash de Vercel crée KV_REST_API_*, une base Upstash créée à la main utilise UPSTASH_REDIS_REST_*.
    const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
    const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
    if (!url || !token) throw new Error('Configuration Upstash manquante : définis UPSTASH_REDIS_REST_URL et UPSTASH_REDIS_REST_TOKEN (ou KV_REST_API_URL et KV_REST_API_TOKEN) dans Vercel, puis redéploie.')
    let response: Response
    try {
        response = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(command) })
    } catch {
        throw new Error('Upstash injoignable : vérifie l’URL de la base (UPSTASH_REDIS_REST_URL).')
    }
    if (!response.ok) {
        const detail = await response.json().catch(() => null) as { error?: string } | null
        throw new Error(`Erreur Upstash HTTP ${response.status}${detail?.error ? ` : ${String(detail.error).slice(0, 120)}` : ''}${response.status === 401 || response.status === 403 ? ' (token invalide ou en lecture seule)' : ''}`)
    }
    const result = await response.json() as { result: any; error?: string }
    if (result && result.error) throw new Error(`Erreur Redis : ${String(result.error).slice(0, 120)}`)
    return result.result
}

export async function loadInstallation(installationId: string): Promise<PushInstallation | null> {
    const raw = await redis(['GET', `${PREFIX}${installationId}`])
    if (!raw) return null
    try { return JSON.parse(raw) as PushInstallation } catch { return null }
}
const INSTALLATION_TTL_SECONDS = 60 * 24 * 60 * 60

export async function saveInstallation(data: PushInstallation): Promise<void> {
    // Expiration automatique : une installation abandonnée finit par disparaître de la base.
    await redis(['SET', `${PREFIX}${data.installationId}`, JSON.stringify(data), 'EX', INSTALLATION_TTL_SECONDS])
}
export async function loadInstallations(): Promise<PushInstallation[]> {
    let cursor = '0'
    const keys: string[] = []
    do {
        const result = await redis(['SCAN', cursor, 'MATCH', `${PREFIX}*`, 'COUNT', '100']) as [string, string[]]
        cursor = String(result?.[0] ?? '0')
        keys.push(...(result?.[1] ?? []))
    } while (cursor !== '0')
    const installations: PushInstallation[] = []
    const unique = [...new Set(keys)]
    // MGET par paquets : beaucoup moins d'allers-retours réseau qu'un GET par clé.
    for (let i = 0; i < unique.length; i += 100) {
        const values = await redis(['MGET', ...unique.slice(i, i + 100)]) as (string | null)[]
        for (const raw of values ?? []) {
            if (!raw) continue
            try { installations.push(JSON.parse(raw) as PushInstallation) } catch { /* ignore corrupted record */ }
        }
    }
    return installations
}
export async function deleteInstallation(installationId: string): Promise<void> {
    await redis(['DEL', `${PREFIX}${installationId}`])
}

export function buildJobs(accounts: PushAccount[], previous: Record<string, PushJob>): Record<string, PushJob> {
    const jobs: Record<string, PushJob> = {}
    const now = Date.now()
    for (const account of accounts) {
        if (!account.enabled || !account.settings?.enabled) continue
        for (const upgrade of account.upgrades ?? []) {
            if (!upgrade.id || !Number.isFinite(upgrade.endsAt) || upgrade.endsAt <= now - 24*60*60*1000) continue
            const reminderTotal = account.settings.remindersEnabled ? Math.max(0, Math.min(3, Math.floor(account.settings.reminderCount || 0))) : 0
            const add = (type: PushJob['type'], dueAt: number, reminderIndex?: number) => {
                const id = `${account.id}:${upgrade.id}:${type}:${reminderIndex ?? 0}`
                const known = previous[id]
                // Une tâche déjà connue (même échéance) est conservée même si elle est passée :
                // le cron ne l'a peut-être pas encore envoyée. Sinon une resynchronisation
                // pendant la minute précédant l'envoi la supprimait.
                if (type !== 'end' && dueAt <= now && known?.dueAt !== dueAt) return
                jobs[id] = {
                    accountId: account.id, accountName: account.name, accountTag: account.tag,
                    upgradeId: upgrade.id, upgradeName: upgrade.name, upgradeLevel: upgrade.level, endsAt: upgrade.endsAt,
                    type, dueAt, sent: known?.dueAt === dueAt ? known.sent : false, reminderIndex, reminderTotal,
                }
            }
            if (account.settings.beforeEnabled) add('before', upgrade.endsAt - Math.max(1, Math.min(1440, account.settings.beforeMinutes || 15)) * 60000)
            if (account.settings.endEnabled) add('end', upgrade.endsAt)
            if (account.settings.remindersEnabled) {
                const interval = Math.max(1, Math.min(1440, account.settings.reminderIntervalMinutes || 5)) * 60000
                for (let i=1; i<=reminderTotal; i++) add('reminder', upgrade.endsAt + interval*i, i)
            }
            if (account.settings.finalEnabled) add('final', upgrade.endsAt + Math.max(1, Math.min(300, account.settings.finalMinutes || 120)) * 60000)
        }
    }
    return jobs
}

export function method(req: VercelRequest, res: VercelResponse, allowed: string): boolean {
    if (req.method !== allowed) { json(res, 405, { error: 'Method not allowed' }); return false }
    return true
}

// Browser-origin guard: useful against cross-site form/fetch abuse, but not a replacement for authentication.
export function hasTrustedOrigin(req: VercelRequest): boolean {
    const origin = req.headers.origin
    const host = req.headers.host
    if (typeof origin !== 'string' || typeof host !== 'string') return false
    try {
        const parsed = new URL(origin)
        return (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname))) && parsed.host.toLowerCase() === host.toLowerCase()
    } catch { return false }
}

/** Seuls les vrais services Web Push sont acceptés : empêche d'utiliser le serveur pour envoyer des POST vers un site quelconque (SSRF). */
const PUSH_HOSTS = [
    /(^|\.)fcm\.googleapis\.com$/,
    /(^|\.)android\.googleapis\.com$/,
    /(^|\.)push\.services\.mozilla\.com$/,
    /(^|\.)notify\.windows\.com$/,
    /(^|\.)push\.apple\.com$/,
]

export function isValidSubscription(value: any): boolean {
    if (!value || typeof value.endpoint !== 'string' || !value.endpoint.startsWith('https://') || value.endpoint.length > 2048) return false
    let hostname = ''
    try {
        const url = new URL(value.endpoint)
        if (url.username || url.password || url.port) return false
        hostname = url.hostname.toLowerCase()
    } catch { return false }
    if (!PUSH_HOSTS.some(pattern => pattern.test(hostname))) return false
    return Boolean(value.keys && typeof value.keys.p256dh === 'string' && value.keys.p256dh.length <= 256 && typeof value.keys.auth === 'string' && value.keys.auth.length <= 128)
}

export function sanitizeAccounts(value: any): PushAccount[] | null {
    if (!Array.isArray(value) || value.length > 30) return null
    const accounts: PushAccount[] = []
    for (const account of value) {
        if (!account || typeof account.id !== 'string' || account.id.length > 128 || typeof account.name !== 'string' || account.name.length > 100 || !Array.isArray(account.upgrades) || account.upgrades.length > 20) return null
        const settings = account.settings ?? {}
        const cleanSettings: PushSettings = {
            enabled: settings.enabled === true,
            beforeEnabled: settings.beforeEnabled !== false,
            beforeMinutes: Math.max(1, Math.min(1440, Number(settings.beforeMinutes) || 15)),
            endEnabled: settings.endEnabled !== false,
            remindersEnabled: settings.remindersEnabled === true,
            reminderCount: Math.max(0, Math.min(3, Math.floor(Number(settings.reminderCount) || 0))),
            reminderIntervalMinutes: Math.max(1, Math.min(1440, Number(settings.reminderIntervalMinutes) || 5)),
            finalEnabled: settings.finalEnabled === true,
            finalMinutes: Math.max(1, Math.min(300, Number(settings.finalMinutes) || 120)),
        }
        const upgrades: PushUpgrade[] = []
        for (const upgrade of account.upgrades) {
            if (!upgrade || typeof upgrade.id !== 'string' || upgrade.id.length > 128 || typeof upgrade.name !== 'string' || upgrade.name.length > 100 || !Number.isFinite(Number(upgrade.endsAt))) return null
            upgrades.push({
                id: upgrade.id, name: upgrade.name, endsAt: Number(upgrade.endsAt),
                level: typeof upgrade.level === 'string' ? upgrade.level.slice(0, 20) : undefined,
            })
        }
        accounts.push({
            id: account.id, name: account.name,
            tag: typeof account.tag === 'string' ? account.tag.slice(0, 20) : undefined,
            enabled: account.enabled === true, settings: cleanSettings, upgrades,
        })
    }
    return accounts
}

type RequestLike = { headers?: Record<string, string | string[] | undefined> }

export function clientIp(req: RequestLike): string {
    const header = req.headers?.['x-forwarded-for']
    const raw = Array.isArray(header) ? header[0] : header
    return (raw ?? 'unknown').split(',')[0].trim().slice(0, 64) || 'unknown'
}

/**
 * Limite par IP (et non par installationId : un attaquant changerait d'UUID à chaque requête).
 * Lève une erreur si Redis est indisponible.
 */
export async function allowRateLimitedRequest(req: RequestLike, bucket = 'push', limit = 30): Promise<boolean> {
    const minute = Math.floor(Date.now() / 60000)
    const key = `coc-dashboard:rate:${bucket}:${minute}:${clientIp(req)}`
    const count = Number(await redis(['INCR', key]))
    if (count === 1) await redis(['EXPIRE', key, 120])
    return count <= limit
}

/** Version pour les routes publiques : si Redis n'est pas configuré ou tombe, on laisse passer plutôt que de couper le site. */
export async function allowApiRequest(req: RequestLike, bucket: string, limit: number): Promise<boolean> {
    try { return await allowRateLimitedRequest(req, bucket, limit) } catch { return true }
}

/**
 * Les appels légitimes viennent de notre propre page (fetch same-origin).
 * Un navigateur qui charge l'API depuis un autre site envoie Sec-Fetch-Site: cross-site.
 * Ce n'est pas une authentification (curl peut omettre l'en-tête), mais ça bloque l'usage depuis d'autres sites web.
 */
export function isSameSiteRequest(req: RequestLike): boolean {
    const header = req.headers?.['sec-fetch-site']
    const value = Array.isArray(header) ? header[0] : header
    return value === undefined || value === 'same-origin'
}