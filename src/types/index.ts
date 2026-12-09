export type UpgradeCategory = 'building' | 'hero' | 'troop' | 'spell' | 'siege' | 'brigade'
export type UpgradeStatus = 'active' | 'completed'
export interface PlayerProfile {
  name: string; tag: string; townHallLevel: number; xpLevel: number
  trophies: number; league: string; clanName: string
}
export interface Upgrade {
  id: string; name: string; category: UpgradeCategory; levelFrom?: number; levelTo?: number
  durationMinutes: number; startedAt: number; endsAt: number; status: UpgradeStatus
  manualDuration: boolean; notifiedBefore?: boolean; notifiedEnd?: boolean; lastReminderAt?: number
}
export interface Account {
  id: string; profile: PlayerProfile; workerCount: number
  workers: (Upgrade | null)[]; laboratory: Upgrade | null
  builderApprenticeLevel: number; labAssistantLevel: number; expanded: boolean
}
export interface AppData { accounts: Account[] }
