export type UpgradeCategory = 'building' | 'hero' | 'troop' | 'spell' | 'siege' | 'brigade'
export type UpgradeStatus = 'active' | 'completed'

export interface PlayerItemLevel { name: string; level: number; maxLevel?: number; village?: string; instanceId?: string }

export interface PlayerProfile {
  name: string
  tag: string
  townHallLevel: number | null
  xpLevel: number | null
  trophies: number | null
  league: string | null
  rankedLeague?: string | null
  leagueIconUrl?: string | null
  clanName: string | null
  clanTag?: string | null
  clanBadgeUrl?: string | null
  troops?: PlayerItemLevel[]
  heroes?: PlayerItemLevel[]
  spells?: PlayerItemLevel[]
  squads?: PlayerItemLevel[]
  siegeMachines?: PlayerItemLevel[]
  buildingLevels?: PlayerItemLevel[]
  pets?: PlayerItemLevel[]
  avatarUrl?: string | null
}

export interface Upgrade {
  id: string
  name: string
  category: UpgradeCategory
  levelFrom?: number
  levelTo?: number
  /** Identifie l'exemplaire précis d'un bâtiment importé. */
  playerItemId?: string
  durationMinutes: number
  startedAt: number
  endsAt: number
  status: UpgradeStatus
  manualDuration: boolean
  notifiedBefore?: boolean
  notifiedEnd?: boolean
  lastReminderAt?: number
  /** Métadonnées natives de l'export Clash of Clans. */
  helperTimerSeconds?: number
  helperTimerEndsAt?: number
  helperRecurrent?: boolean
}

export interface TimedBoost { id: string; name: string; kind: 'builder-potion' | 'builder-snack' | 'builder-helper' | 'lab-potion' | 'lab-snack' | 'lab-helper'; group?: 'worker' | 'lab'; multiplier?: number; startedAt: number; endsAt: number }

export interface UpgradeNotificationSettings {
  enabled: boolean
  beforeEnabled: boolean
  beforeMinutes: number
  endEnabled: boolean
  remindersEnabled: boolean
  reminderCount: number
  reminderIntervalMinutes: number
  /** Dernière notification, X minutes après la fin (max 5 h). */
  finalEnabled?: boolean
  finalMinutes?: number
}

export const DEFAULT_NOTIFICATION_SETTINGS: UpgradeNotificationSettings = { enabled: false, beforeEnabled: true, beforeMinutes: 15, endEnabled: true, remindersEnabled: true, reminderCount: 3, reminderIntervalMinutes: 5, finalEnabled: false, finalMinutes: 120 }

export type TodoKind = 'gdc' | 'ldc' | 'raid' | 'ranked' | 'custom'
export type TodoStatus = 'urgent' | 'todo' | 'done'

/** Progression chiffrée d'une tâche détectée : attaques faites / total (total inconnu = null). */
export interface TodoProgress { done: number; total: number | null }

export interface TodoItem {
  id: string
  kind: TodoKind
  title: string
  detail?: string
  /** Statut enregistré. Le statut « urgent » automatique est calculé à l'affichage (voir effectiveStatus). */
  status: TodoStatus
  /** true dès que l'utilisateur a choisi lui-même le statut : l'automatisme « urgent » ne s'applique plus. */
  locked?: boolean
  /** true pour les tâches créées par la détection (GDC, LDC, raids, ranked). */
  auto: boolean
  /** Identifiant stable de la tâche détectée (ex. « gdc:1765700000000 »). */
  key?: string
  endsAt?: number | null
  /** Tâche manuelle remise à « à faire » chaque jour. */
  repeat?: 'daily'
  /** Ranked : nombre d'attaques déjà présentes dans le journal au moment où la tâche a été créée. */
  baseline?: number
  /** Attaques faites / attaques totales (GDC, LDC, raids, ranked). */
  progress?: TodoProgress
  createdAt: number
}

export interface Account {
  id: string
  profile: PlayerProfile
  notifications?: UpgradeNotificationSettings
  workerCount: number
  workers: (Upgrade | null)[]
  laboratory: Upgrade | null
  builderApprenticeLevel: number
  labAssistantLevel: number
  /** Ancien cooldown partagé, conservé pour migrer les sauvegardes. */
  helperReadyAt?: number
  builderHelperReadyAt?: number
  labHelperReadyAt?: number
  boosts?: TimedBoost[]
  apprenticeAssignment?: { slot: number; untilFinished: boolean; nextWorkAt?: number; activeUntil?: number; assignedAt?: number; previousEndsAt?: number } | null
  labAssistantAssignment?: { untilFinished: boolean; nextWorkAt?: number; activeUntil?: number; assignedAt?: number; previousEndsAt?: number } | null
  /** TAG du clan dans lequel le joueur participe à la GDC. */
  regularClanTag?: string
  /** TAG du clan dans lequel le joueur participe à la LDC. */
  leagueClanTag?: string
  warTracking?: { regularEnd?: number | null; leagueEnd?: number | null; regularLabel?: string; leagueLabel?: string }
  /** To-do list du compte (tâches automatiques + tâches manuelles, dans l'ordre d'affichage). */
  todos?: TodoItem[]
  expanded: boolean
}

export interface AppData { accounts: Account[] }