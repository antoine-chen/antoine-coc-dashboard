/**
 * Mémorise, pour la session, quelle URL candidate a fonctionné (ou échoué) pour chaque image.
 * Évite de retester 3 à 8 URL en 404 à chaque ouverture du sélecteur d'amélioration.
 */
const FAILURE_TTL = 10 * 60_000
const resolved = new Map<string, number>()
const failed = new Map<string, number>()

export function getCachedImage(key: string): { index: number; failed: boolean } {
    if (!key) return { index: 0, failed: false }
    const failedAt = failed.get(key)
    if (failedAt !== undefined) {
        if (Date.now() - failedAt < FAILURE_TTL) return { index: 0, failed: true }
        failed.delete(key)
    }
    return { index: resolved.get(key) ?? 0, failed: false }
}

export function markImageLoaded(key: string, index: number) {
    if (!key) return
    resolved.set(key, index)
    failed.delete(key)
}

export function markImageFailed(key: string) {
    if (!key) return
    failed.set(key, Date.now())
}