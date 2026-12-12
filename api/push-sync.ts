import type { VercelRequest, VercelResponse } from '@vercel/node'
import { allowRateLimitedRequest, buildJobs, hasTrustedOrigin, INSTALLATION_ID_PATTERN, isValidSubscription, json, loadInstallation, method, sanitizeAccounts, saveInstallation } from '../src/server/push-store'

export default async function handler(req: VercelRequest, res: VercelResponse) {
    if (!method(req, res, 'POST')) return
    if (!hasTrustedOrigin(req)) return json(res, 403, { error: 'Origin not allowed' })
    try {
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
        const installationId = body?.installationId
        if (typeof installationId !== 'string' || !INSTALLATION_ID_PATTERN.test(installationId)) return json(res, 400, { error: 'Invalid installation' })
        if (!await allowRateLimitedRequest(req, installationId)) return json(res, 429, { error: 'Too many requests' })
        if (!isValidSubscription(body?.subscription)) return json(res, 400, { error: 'Invalid subscription' })
        const accounts = sanitizeAccounts(body?.accounts)
        if (!accounts) return json(res, 400, { error: 'Invalid accounts payload' })
        const previous = await loadInstallation(installationId)
        const installation = {
            installationId,
            subscription: body.subscription,
            jobs: buildJobs(accounts, previous?.jobs ?? {}),
            updatedAt: Date.now(),
        }
        await saveInstallation(installation)
        return json(res, 200, { ok: true })
    } catch (error) {
        console.error('Push sync failed', error)
        return json(res, 500, { error: 'Push sync failed' })
    }
}
