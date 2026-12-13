import type { VercelRequest, VercelResponse } from '@vercel/node'
import { deleteInstallation, json, loadInstallation, loadInstallations, method, saveInstallation } from '../src/server/push-store.js'
import type { PushJob } from '../src/server/push-store.js'

const GIVE_UP_AFTER = 6 * 60 * 60 * 1000
const KEEP_JOBS_FOR = 7 * 24 * 60 * 60 * 1000

// web-push est un module CommonJS : on gère à la fois l'export nommé et l'export par défaut.
async function getWebPush(): Promise<any> {
    const mod: any = await import('web-push')
    return mod.default ?? mod
}

function formatDelay(ms: number): string {
    const minutes = Math.max(1, Math.round(ms / 60000))
    if (minutes < 60) return `${minutes} min`
    const hours = Math.floor(minutes / 60)
    const rest = minutes % 60
    return rest ? `${hours} h ${rest} min` : `${hours} h`
}

/** Titre : « #TAG pseudo ». Corps : « situation · Élément niv→niv ». Tout est lisible sans déplier la notif. */
function buildMessage(job: PushJob, now: number) {
    const tag = job.accountTag ? `${job.accountTag.startsWith('#') ? '' : '#'}${job.accountTag}` : ''
    const title = [tag, job.accountName].filter(Boolean).join(' ')
    const item = job.upgradeLevel ? `${job.upgradeName} ${job.upgradeLevel}` : job.upgradeName
    let situation: string
    if (job.type === 'reminder') {
        situation = `Rappel ${job.reminderIndex ?? 1}${job.reminderTotal ? `/${job.reminderTotal}` : ''}`
    } else if (job.type === 'final') {
        situation = 'Dernier rappel'
    } else if (job.type === 'end') {
        situation = 'Terminé'
    } else {
        const remaining = (job.endsAt ?? job.dueAt) - now
        situation = remaining > 30_000 ? `Terminé dans ${formatDelay(remaining)}` : 'Terminé'
    }
    return { title, body: `${situation} · ${item}` }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
    if (req.method !== 'GET') { method(req, res, 'GET'); return }
    if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return json(res, 401, { error: 'Unauthorized' })
    try {
        const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT = 'mailto:admin@example.com' } = process.env
        if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return json(res, 500, { error: 'VAPID keys are missing' })
        const webpush = await getWebPush()
        webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)

        const installations = await loadInstallations()
        const now = Date.now()
        let sent = 0
        let failed = 0
        const errors: (number | string)[] = []

        for (const installation of installations) {
            try {
                const sentIds: { id: string; dueAt: number }[] = []
                let subscriptionExpired = false

                for (const [id, job] of Object.entries(installation.jobs ?? {})) {
                    if (job.sent || job.dueAt > now) continue
                    const { title, body } = buildMessage(job, now)
                    const payload = JSON.stringify({ title, body, url: '/', tag: id })
                    try {
                        await webpush.sendNotification(installation.subscription as any, payload, { TTL: 6 * 60 * 60, urgency: 'high' })
                        sent++
                        sentIds.push({ id, dueAt: job.dueAt })
                    } catch (error: any) {
                        const code = error?.statusCode
                        if (code === 404 || code === 410) {
                            subscriptionExpired = true
                            break
                        }
                        failed++
                        errors.push(code ?? String(error?.message ?? error).slice(0, 80))
                        console.error('Push delivery failed', code ?? error, error?.body ?? '')
                        // Erreur persistante (VAPID refusée, payload invalide…) : on abandonne ce job après quelques heures.
                        if (job.dueAt < now - GIVE_UP_AFTER) sentIds.push({ id, dueAt: job.dueAt })
                    }
                }

                if (subscriptionExpired) { await deleteInstallation(installation.installationId); continue }

                // Recharge la version la plus récente pour ne pas écraser une synchronisation survenue pendant l'envoi.
                const fresh = (await loadInstallation(installation.installationId)) ?? installation
                let changed = false
                for (const { id, dueAt } of sentIds) {
                    const job = fresh.jobs?.[id]
                    if (job && job.dueAt === dueAt && !job.sent) { job.sent = true; changed = true }
                }
                for (const [id, job] of Object.entries(fresh.jobs ?? {})) {
                    if (job.dueAt < now - KEEP_JOBS_FOR) { delete fresh.jobs[id]; changed = true }
                }
                if (changed) await saveInstallation(fresh)
            } catch (error) {
                console.error('Installation processing failed', installation.installationId, error)
            }
        }

        // Diagnostic : tâches encore en attente après cet envoi et prochaine échéance.
        let pending = 0
        let nextDueAt: number | null = null
        for (const installation of installations) {
            for (const job of Object.values(installation.jobs ?? {})) {
                if (job.sent || job.dueAt <= now) continue
                pending++
                if (nextDueAt === null || job.dueAt < nextDueAt) nextDueAt = job.dueAt
            }
        }
        return json(res, 200, {
            ok: true, sent, failed, errors, installations: installations.length,
            pending, nextDueInMinutes: nextDueAt === null ? null : Math.round((nextDueAt - now) / 60000),
        })
    } catch (error) {
        console.error('Push cron failed', error)
        return json(res, 500, { error: 'Cron failed' })
    }
}