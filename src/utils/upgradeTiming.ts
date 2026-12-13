import type { Account, Upgrade } from '../types'

/**
 * Heure de fin réelle d'une amélioration, en tenant compte des potions et de l'apprenti
 * (y compris leur effet à venir). Même modèle que getUpgradeDisplayEndAt, mais projeté :
 * on cherche t tel que t + tempsGagné(t) = endsAt. Indépendant de l'heure courante.
 */
export function projectUpgradeEndAt(upgrade: Upgrade, account: Account, group: 'worker' | 'lab', slot: number | null): number {
    const target = upgrade.endsAt
    if (!Number.isFinite(target)) return target

    const boosts = (account.boosts ?? []).filter(boost => (boost.group ?? (boost.kind.startsWith('builder') ? 'worker' : 'lab')) === group)
    const assignment = group === 'lab'
        ? account.labAssistantAssignment
        : account.apprenticeAssignment?.slot === slot ? account.apprenticeAssignment : null
    const level = Math.max(1, group === 'lab' ? account.labAssistantLevel || 1 : account.builderApprenticeLevel || 1)

    const saved = (t: number) => {
        let total = 0
        for (const boost of boosts) {
            const overlap = Math.min(t, boost.endsAt) - Math.max(boost.startedAt, upgrade.startedAt)
            if (overlap > 0) total += overlap * (Math.max(1, boost.multiplier ?? 1) - 1)
        }
        if (assignment?.assignedAt && assignment.activeUntil) {
            const overlap = Math.min(t, assignment.activeUntil) - assignment.assignedAt
            if (overlap > 0) total += overlap * (level - 1)
        }
        return total
    }

    if (saved(target) <= 0) return target
    let low = Math.min(upgrade.startedAt, target)
    let high = target
    for (let i = 0; i < 60; i++) {
        const mid = (low + high) / 2
        if (mid + saved(mid) >= target) high = mid
        else low = mid
    }
    // Arrondi à la seconde : valeur stable d'une synchronisation à l'autre.
    return Math.round(high / 1000) * 1000
}