import type { VercelRequest, VercelResponse } from '@vercel/node'
import { allowRateLimitedRequest, buildJobs, hasTrustedOrigin, INSTALLATION_ID_PATTERN, isValidSubscription, json, loadInstallation, method, sanitizeAccounts, saveInstallation } from '../src/server/push-store.js'

async function getWebPush(): Promise<any> {
    const mod: any = await import('web-push')
    return mod.default ?? mod
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
    if (!method(req, res, 'POST')) return
    if (!hasTrustedOrigin(req)) return json(res, 403, { error: 'Origin not allowed' })
    try {
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
        const installationId = body?.installationId
        if (typeof installationId !== 'string' || !INSTALLATION_ID_PATTERN.test(installationId)) return json(res, 400, { error: 'Invalid installation' })
        if (!isValidSubscription(body?.subscription)) return json(res, 400, { error: 'Invalid subscription' })

        // Limite par IP, AVANT tout traitement (y compris le test).
        const isTest = body?.test === true
        if (!await allowRateLimitedRequest(req, isTest ? 'push-test' : 'push-sync', isTest ? 5 : 30)) return json(res, 429, { error: 'Too many requests' })

        // Envoi immédiat d'une notification de test : ne dépend pas de Redis (hors limite), pour isoler VAPID / navigateur.
        if (isTest) {
            const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT = 'mailto:admin@example.com' } = process.env
            if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
                console.error('Push test: VAPID keys missing')
                return json(res, 500, { error: 'Notifications Push non configurées côté serveur.' })
            }
            try {
                const webpush = await getWebPush()
                webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)
                await webpush.sendNotification(body.subscription, JSON.stringify({ title: 'Test COC Dashboard', body: 'Les notifications Push fonctionnent sur cet appareil.', url: '/', tag: 'test' }), { TTL: 300, urgency: 'high' })
                return json(res, 200, { ok: true, test: true })
            } catch (error: any) {
                console.error('Push test failed', error?.statusCode, error?.body, error?.message)
                if (!error?.statusCode) return json(res, 500, { error: 'Configuration Push invalide côté serveur (voir les logs Vercel).' })
                return json(res, 502, { error: `Le service Push a refusé l’envoi (code ${error.statusCode}). Vérifie que VITE_VAPID_PUBLIC_KEY et VAPID_PUBLIC_KEY sont identiques et correspondent à VAPID_PRIVATE_KEY, redéploie, puis réenregistre l’appareil.` })
            }
        }

        const accounts = sanitizeAccounts(body?.accounts)
        if (!accounts) return json(res, 400, { error: 'Invalid accounts payload' })
        const previous = await loadInstallation(installationId)
        const jobs = buildJobs(accounts, previous?.jobs ?? {})
        await saveInstallation({
            installationId,
            subscription: body.subscription,
            jobs,
            updatedAt: Date.now(),
        })
        return json(res, 200, { ok: true, jobs: Object.keys(jobs).length })
    } catch (error) {
        // Détails uniquement dans les logs serveur : rien de sensible renvoyé au client.
        console.error('Push sync failed', error)
        return json(res, 500, { error: 'Synchronisation des notifications impossible pour le moment.' })
    }
}