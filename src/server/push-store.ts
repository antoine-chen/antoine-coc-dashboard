import type { VercelRequest, VercelResponse } from '@vercel/node'

export type PushSettings = { enabled: boolean; beforeEnabled: boolean; beforeMinutes: number; endEnabled: boolean; remindersEnabled: boolean; reminderCount: number; reminderIntervalMinutes: number }
export type PushUpgrade = { id: string; name: string; endsAt: number }
export type PushAccount = { id: string; name: string; enabled: boolean; settings: PushSettings; upgrades: PushUpgrade[] }
export type PushData = { subscriptions: Record<string, any>; jobs: Record<string, { accountId: string; accountName: string; upgradeId: string; upgradeName: string; type: 'before'|'end'|'reminder'; dueAt: number; sent: boolean; reminderIndex?: number }> }

const KEY = 'coc-dashboard:push:v1'
export function json(res: VercelResponse, status: number, body: unknown) { res.status(status); res.setHeader('Cache-Control', 'no-store'); res.json(body) }
export async function redis(command: string[]): Promise<any> {
    const url = process.env.UPSTASH_REDIS_REST_URL
    const token = process.env.UPSTASH_REDIS_REST_TOKEN
    if (!url || !token) throw new Error('Configuration Upstash manquante (UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).')
    const response = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(command) })
    if (!response.ok) throw new Error('Erreur de stockage Upstash.')
    const result = await response.json() as { result: string | null }
    return result.result
}
export async function loadPushData(): Promise<PushData> {
    const raw = await redis(['GET', KEY])
    if (!raw) return { subscriptions: {}, jobs: {} }
    try { return JSON.parse(raw) as PushData } catch { return { subscriptions: {}, jobs: {} } }
}
export async function savePushData(data: PushData): Promise<void> { await redis(['SET', KEY, JSON.stringify(data)]) }
export function buildJobs(accounts: PushAccount[], previous: PushData['jobs']): PushData['jobs'] {
    const jobs: PushData['jobs'] = {}
    const now = Date.now()
    for (const account of accounts) {
        if (!account.enabled || !account.settings?.enabled) continue
        for (const upgrade of account.upgrades ?? []) {
            if (!upgrade.id || !Number.isFinite(upgrade.endsAt) || upgrade.endsAt <= now - 24*60*60*1000) continue
            const add = (type: 'before'|'end'|'reminder', dueAt: number, reminderIndex?: number) => {
                if ((type === 'before' || type === 'reminder') && dueAt <= now) return
                const id = `${account.id}:${upgrade.id}:${type}:${reminderIndex ?? 0}`
                jobs[id] = { accountId: account.id, accountName: account.name, upgradeId: upgrade.id, upgradeName: upgrade.name, type, dueAt, sent: previous[id]?.dueAt === dueAt ? (previous[id]?.sent ?? false) : false, reminderIndex }
            }
            if (account.settings.beforeEnabled) add('before', upgrade.endsAt - Math.max(1, account.settings.beforeMinutes) * 60000)
            if (account.settings.endEnabled) add('end', upgrade.endsAt)
            if (account.settings.remindersEnabled) {
                const count = Math.max(0, Math.min(5, account.settings.reminderCount || 0))
                const interval = Math.max(1, account.settings.reminderIntervalMinutes || 5) * 60000
                for (let i=1; i<=count; i++) add('reminder', upgrade.endsAt + interval*i, i)
            }
        }
    }
    return jobs
}
export function method(req: VercelRequest, res: VercelResponse, allowed: string): boolean {
    if (req.method !== allowed) { json(res, 405, { error: 'Method not allowed' }); return false }
    return true
}
