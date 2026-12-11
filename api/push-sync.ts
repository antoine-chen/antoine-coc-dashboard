import type { VercelRequest, VercelResponse } from '@vercel/node'
import { buildJobs, json, loadPushData, method, savePushData, type PushAccount } from '../src/server/push-store'

export default async function handler(req: VercelRequest, res: VercelResponse) {
    if (!method(req, res, 'POST')) return
    if (!process.env.PUSH_SYNC_TOKEN || req.headers.authorization !== `Bearer ${process.env.PUSH_SYNC_TOKEN}`) return json(res, 401, { error: 'Unauthorized' })
    try {
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
        const subscription = body?.subscription
        const accounts = body?.accounts
        if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth || !Array.isArray(accounts) || accounts.length > 30) return json(res, 400, { error: 'Invalid payload' })
        const data = await loadPushData()
        data.subscriptions[subscription.endpoint] = subscription
        data.jobs = buildJobs(accounts as PushAccount[], data.jobs)
        await savePushData(data)
        return json(res, 200, { ok: true })
    } catch (error) {
        console.error(error)
        return json(res, 500, { error: error instanceof Error ? error.message : 'Push sync failed' })
    }
}
