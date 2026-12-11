import type { VercelRequest, VercelResponse } from '@vercel/node'
import * as webpush from 'web-push'
import { json, loadPushData, method, savePushData } from '../src/server/push-store'

export default async function handler(req: VercelRequest, res: VercelResponse) {
    if (req.method !== 'GET') return method(req, res, 'GET')
    if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return json(res, 401, { error: 'Unauthorized' })
    try {
        const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT = 'mailto:admin@example.com' } = process.env
        if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return json(res, 500, { error: 'VAPID keys are missing' })
        webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)
        const data = await loadPushData()
        const now = Date.now()
        let sent = 0
        for (const [id, job] of Object.entries(data.jobs)) {
            if (job.sent || job.dueAt > now) continue
            const title = job.type === 'before' ? 'Amélioration bientôt terminée' : job.type === 'end' ? 'Amélioration terminée !' : 'Amélioration à valider'
            const body = job.type === 'before' ? `${job.upgradeName} (${job.accountName}) se termine bientôt.` : job.type === 'end' ? `${job.upgradeName} (${job.accountName}) est terminée. Valide-la dans le dashboard.` : `Rappel ${job.reminderIndex}: valide ${job.upgradeName} (${job.accountName}) dans le dashboard.`
            const payload = JSON.stringify({ title, body, url: '/', tag: id })
            for (const [endpoint, subscription] of Object.entries(data.subscriptions)) {
                try { await webpush.sendNotification(subscription as any, payload); sent++ }
                catch (error: any) { if (error?.statusCode === 404 || error?.statusCode === 410) delete data.subscriptions[endpoint]; else console.error('Push delivery failed', error) }
            }
            job.sent = true
            data.jobs[id] = job
        }
        for (const [id, job] of Object.entries(data.jobs)) if (job.dueAt < now - 7*24*60*60*1000) delete data.jobs[id]
        await savePushData(data)
        return json(res, 200, { ok: true, sent })
    } catch (error) {
        console.error(error)
        return json(res, 500, { error: error instanceof Error ? error.message : 'Cron failed' })
    }
}
