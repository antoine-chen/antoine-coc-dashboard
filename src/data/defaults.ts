import type { Account, PlayerProfile } from '../types'

export const createAccount = (profile: PlayerProfile): Account => ({
  id: crypto.randomUUID(),
  profile,
  notifications: { enabled: false, beforeEnabled: true, beforeMinutes: 15, endEnabled: true, remindersEnabled: true, reminderCount: 5, reminderIntervalMinutes: 5 },
  workerCount: 6,
  workers: Array.from({ length: 6 }, () => null),
  laboratory: null,
  builderApprenticeLevel: 1,
  labAssistantLevel: 1,
  builderHelperReadyAt: undefined,
  labHelperReadyAt: undefined,
  expanded: true,
})

/** Normalise les TAGs pour empêcher les doublons avec/sans # et sans tenir compte de la casse. */
export function normalizePlayerTag(tag: string): string {
  return tag.trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
}
