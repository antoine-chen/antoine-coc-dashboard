import type { Account, PlayerProfile } from '../types'

export const createAccount = (profile: PlayerProfile): Account => ({
  id: crypto.randomUUID(),
  profile,
  workerCount: 6,
  workers: Array.from({ length: 6 }, () => null),
  laboratory: null,
  builderApprenticeLevel: 0,
  labAssistantLevel: 0,
  expanded: true,
})

/** Normalise les TAGs pour empêcher les doublons avec/sans # et sans tenir compte de la casse. */
export function normalizePlayerTag(tag: string): string {
  return tag.trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
}
