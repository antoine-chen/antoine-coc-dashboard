import type { VercelRequest, VercelResponse } from '@vercel/node'
import * as webpush from 'web-push'
import { deleteInstallation, json, loadInstallations, method, saveInstallation } from '../src/server/push-store'

export default async function handler(req: VercelRequest, res: VercelResponse) {
    if (req.method !== 'GET') return method(req, res, 'GET')
    if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return json(res, 401, { error: 'Unauthorized' })
    try {
        const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT = 'mailto:admin@example.com' } = process.env
        if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return json(res, 500, { error: 'VAPID keys are missing' })
        webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)
        const installations = await loadInstallations()
        const now = Date.now()
        let sent = 0
        for (const installation of installations) {
            let subscriptionExpired = false
            for (const [id, job] of Object.entries(installation.jobs)) {
                if (job.sent || job.dueAt > now) continue
                const title = job.type === 'before' ? 'Amélioration bientôt terminée' : job.type === 'end' ? 'Amélioration terminée !' : 'Amélioration à valider'
                const body = job.type === 'before' ? `${job.upgradeName} (${job.accountName}) se termine bientôt.` : job.type === 'end' ? `${job.upgradeName} (${job.accountName}) est terminée. Valide-la dans le dashboard.` : `Rappel ${job.reminderIndex}: valide ${job.upgradeName} (${job.accountName}) dans le dashboard.`
                const payload = JSON.stringify({ title, body, url: '/', tag: id })
                try {
                    await webpush.sendNotification(installation.subscription as any, payload)
                    sent++
                    job.sent = true
                } catch (error: any) {
                    if (error?.statusCode === 404 || error?.statusCode === 410) {
                        subscriptionExpired = true
                        job.sent = true
                    } else {
                        // Keep the job pending so a temporary provider/network error can be retried.
                        console.error('Push delivery failed', error?.statusCode ?? error)
                    }
                }
            }
            for (const [id, job] of Object.entries(installation.jobs)) if (job.dueAt < now - 7*24*60*60*1000) delete installation.jobs[id]
            if (subscriptionExpired) await deleteInstallation(installation.installationId)
            else await saveInstallation(installation)
        }
        return json(res, 200, { ok: true, sent, installations: installations.length })
    } catch (error) {
        console.error('Push cron failed', error)
        return json(res, 500, { error: 'Cron failed' })
    }
}
