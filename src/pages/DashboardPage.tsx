import { useEffect, useMemo, useRef, useState } from 'react'
import { Bell,  ChevronDown, ChevronUp, Plus, Settings, Settings2, Trash2, Shield, Check, X, FlaskConical, RefreshCw, Trophy, Pencil, BarChart3 } from 'lucide-react'
import type { Account, Upgrade } from '../types'
import { syncPushSchedules } from '../services/notifications'
import { ASSETS } from '../data/assets'
import { UpgradeForm } from '../components/UpgradeForm'
import { UpgradeImage } from '../components/UpgradeImage'
import { UpgradeDetails } from '../components/UpgradeDetails'
import { ProfileForm } from '../components/ProfileForm'
import { VillageImport } from '../components/VillageImport'
import { ActivityPanel } from '../components/ActivityPanel'
import { SettingsModal } from '../components/SettingsModal'
import { formatRemaining } from '../utils/time'
import { fetchPlayerProfile } from '../services/supercell'
import { StatsPage } from './StatsPage'
import { SettingsPage } from './SettingsPage'
import { useTheme } from '../theme/theme'

type Editing = { accountId: string; slot: number | null; upgrade: Upgrade | null }
const boostOptions = [
 { kind: 'builder-potion', name: 'Potion d’ouvrier · 10×', group: 'worker', duration: 60, multiplier: 10, image: '/images/boosts/builder-potion.webp' },
 { kind: 'builder-snack', name: 'Casse-croûte ouvrier · 2×', group: 'worker', duration: 60, multiplier: 2, image: '/images/boosts/builder-snack.webp' },
 { kind: 'lab-potion', name: 'Potion de laboratoire · 24×', group: 'lab', duration: 60, multiplier: 24, image: '/images/boosts/research-potion.webp' },
 { kind: 'lab-snack', name: 'Casse-croûte labo · 4×', group: 'lab', duration: 60, multiplier: 4, image: '/images/boosts/research-snack.webp' },
] as const
type BoostOption = typeof boostOptions[number]

// Ces listes sont statiques : ne pas les recréer pour chaque compte et chaque rendu.
const workerBoostOptions = boostOptions.filter(item => item.group === 'worker')
const labBoostOptions = boostOptions.filter(item => item.group === 'lab')

function formatUpgradeTimer(endAt: number, now: number) {
 if (!Number.isFinite(endAt) || !Number.isFinite(now)) return '—'
 const seconds = Math.max(0, Math.floor((endAt - now) / 1000))
 if (seconds === 0) return 'Terminé'
 const days = Math.floor(seconds / 86400)
 const hours = Math.floor((seconds % 86400) / 3600)
 const minutes = Math.floor((seconds % 3600) / 60)
 const remainingSeconds = seconds % 60
 return `${days}j ${hours}h ${minutes}min ${remainingSeconds}s`
}

function formatAssistantCountdown(target: number, now: number) {
 if (!Number.isFinite(target) || !Number.isFinite(now)) return '—'
 const total = Math.max(0, Math.floor((target - now) / 1000))
 const days = Math.floor(total / 86400)
 const hours = Math.floor((total % 86400) / 3600)
 const minutes = Math.floor((total % 3600) / 60)
 const seconds = total % 60
 return days > 0
     ? `${days}j ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
     : `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function getAssistantTimer(assignment: { activeUntil?: number; nextWorkAt?: number; untilFinished?: boolean } | null | undefined, readyAt: number | undefined, now: number) {
 if (assignment?.untilFinished) return 'Actif · jusqu’à la fin'
 if (assignment?.activeUntil && assignment.activeUntil > now) return `Actif · ${formatAssistantCountdown(assignment.activeUntil, now)}`
 if (assignment?.nextWorkAt && assignment.nextWorkAt > now) return `Recharge · ${formatAssistantCountdown(assignment.nextWorkAt, now)}`
 if (readyAt && readyAt > now) return `Dans ${formatAssistantCountdown(readyAt, now)}`
 return assignment ? 'Affecté' : 'Disponible'
}

function getBoostCardStatus(boosts: NonNullable<Account['boosts']>, kind: string, now: number) {
 const matching = boosts.filter(boost => boost.kind === kind && boost.endsAt > now)
 if (!matching.length) return 'Prêt'
 // Les exemplaires d'un même boost s'enchaînent : un seul compte à rebours est affiché.
 const finalEndAt = Math.max(...matching.map(boost => boost.endsAt))
 return formatRemaining(finalEndAt)
}

function getBoostSavings(upgrade: Upgrade, group: 'worker' | 'lab', boosts: Account['boosts'], now: number) {
 const relevant = (boosts ?? []).filter(boost => {
  const boostGroup = boost.group ?? (boost.kind.startsWith('builder') ? 'worker' : 'lab')
  return boostGroup === group && boost.startedAt < now && boost.endsAt > upgrade.startedAt
 })
 const boundaries = [...new Set(relevant.flatMap(boost => [
  Math.max(upgrade.startedAt, boost.startedAt),
  Math.min(now, boost.endsAt)
 ]))].sort((a, b) => a - b)
 let saved = 0
 for (let index = 0; index < boundaries.length - 1; index++) {
  const start = boundaries[index]
  const end = boundaries[index + 1]
  if (end <= start) continue
  const active = relevant.filter(boost => boost.startedAt < end && boost.endsAt > start)
  if (!active.length) continue
  // Les boosts de laboratoire se cumulent (+23 +3 = 27x).
  // Pour les ouvriers, la potion 10x a priorité sur le casse-croûte 2x : jamais 11x.
  const multiplier = group === 'worker'
      ? Math.max(1, ...active.map(boost => boost.multiplier ?? 1))
      : 1 + active.reduce((total, boost) => total + Math.max(0, (boost.multiplier ?? 1) - 1), 0)
  saved += (end - start) * (multiplier - 1)
 }
 return saved
}

function getBoostedEndAt(upgrade: Upgrade | null, group: 'worker' | 'lab', boosts: Account['boosts'], now: number) {
 if (!upgrade) return now
 return Math.max(now, upgrade.endsAt - getBoostSavings(upgrade, group, boosts, now))
}

function getUpgradeDisplayEndAt(upgrade: Upgrade | null, account: Account, group: 'worker' | 'lab', slot: number | null, now: number) {
 const potionAdjustedEnd = getBoostedEndAt(upgrade, group, account.boosts, now)
 if (!upgrade) return potionAdjustedEnd
 const assignment = group === 'lab'
     ? account.labAssistantAssignment
     : account.apprenticeAssignment?.slot === slot ? account.apprenticeAssignment : null
 const level = Math.max(1, group === 'lab' ? account.labAssistantLevel || 1 : account.builderApprenticeLevel || 1)
 if (!assignment?.assignedAt || now <= assignment.assignedAt || (!assignment.untilFinished && !assignment.activeUntil)) return potionAdjustedEnd
 const activeElapsed = Math.max(0, (assignment.untilFinished ? now : Math.min(now, assignment.activeUntil!)) - assignment.assignedAt)
 const extraSaved = activeElapsed * level
 return Math.max(now, potionAdjustedEnd - extraSaved)
}

/** Pastille de boost : un clic ajoute, « i » explique, « × » retire le dernier. */
function BoostChip({ option, status, active, onAdd, onRemove, info }: { option: BoostOption; status: string; active: boolean; onAdd: () => void; onRemove: () => void; info: string }) {
 return <div className="dash-chip">
  <button type="button" className="dash-chip-main" onClick={onAdd} title={`Ajouter ${option.name}`}>
   <img src={option.image} alt=""/>
   <span className="dash-chip-text"><b>{option.name.split(' · ')[0]}</b><small className={active ? 'on' : ''}>{status}</small></span>
  </button>
  {active && <button type="button" className="dash-chip-btn remove" aria-label={`Supprimer le dernier ${option.name}`} title="Supprimer le dernier boost" onClick={onRemove}>×</button>}
  <button type="button" className="dash-chip-btn" aria-label={`Informations ${option.name}`} title="Informations" onClick={() => window.alert(info)}>i</button>
 </div>
}

/** Pastille d'apprenti : se glisse sur un ouvrier / le laboratoire. */
function HelperChip({ image, label, status, dragId, info, onDragEnd }: { image: string; label: string; status: string; dragId: string; info: string; onDragEnd?: () => void }) {
 return <div className="dash-chip dash-chip-helper" draggable onDragStart={event => { event.dataTransfer.setData('text/plain', dragId); event.dataTransfer.effectAllowed = 'move' }} onDragEnd={onDragEnd} title="Glisse sur une amélioration pour l’affecter">
  <img src={image} alt=""/>
  <span className="dash-chip-text"><b>{label}</b><small>{status}</small></span>
  <button type="button" className="dash-chip-btn" aria-label={`Informations ${label}`} title="Informations" onClick={() => window.alert(info)}>i</button>
 </div>
}

export function DashboardPage({ accounts, onChange, onAdd }: { accounts: Account[]; onChange: (accounts: Account[]) => void; onAdd: () => void }) {
 const [editing, setEditing] = useState<Editing | null>(null)
 const [upgradeEditOpen, setUpgradeEditOpen] = useState(false)
 useEffect(() => { setUpgradeEditOpen(false) }, [editing?.accountId, editing?.slot])
 useEffect(() => { if (!editing) return; const closeEditor = (event: PointerEvent) => { const target = event.target as HTMLElement | null; if (target?.closest('.tile-editor, .upgrade-management-modal')) return; setEditing(null) }; document.addEventListener('pointerdown', closeEditor); return () => document.removeEventListener('pointerdown', closeEditor) }, [editing?.accountId, editing?.slot])
 const [settingsId, setSettingsId] = useState<string | null>(null)
 const [appSettingsOpen, setAppSettingsOpen] = useState(false)
 const [activeTab, setActiveTab] = useState<'villages' | 'news' | 'stats' | 'settings'>('villages')
 const { theme, setTheme } = useTheme()
 const [pendingHelper, setPendingHelper] = useState<{ accountId: string; slot: number | null; kind: 'builder' | 'lab' } | null>(null)
 const [dropTarget, setDropTarget] = useState<string | null>(null)
 const [syncingAll, setSyncingAll] = useState(false)
 const [clock, setClock] = useState(Date.now())
 const accountsRef = useRef(accounts)
 const inFlightSyncRef = useRef(new Set<string>())
 const lastAutoSyncRef = useRef<Record<string, number>>({})
 accountsRef.current = accounts
 const update = (id: string, fn: (account: Account) => Account) => onChange(accountsRef.current.map(account => account.id === id ? fn(account) : account))
 const refreshProfile = async (id: string, silent = false) => { const account = accountsRef.current.find(item => item.id === id); if (!account || inFlightSyncRef.current.has(id)) return; inFlightSyncRef.current.add(id); try { const profile = await fetchPlayerProfile(account.profile.tag); onChange(accountsRef.current.map(current => current.id === id ? { ...current, profile: { ...current.profile, ...profile } } : current)) } catch (caught) { if (!silent) window.alert(caught instanceof Error ? caught.message : 'Impossible d’actualiser ce profil.') } finally { inFlightSyncRef.current.delete(id); } }
 const syncAllAccounts = async () => { if (syncingAll || accountsRef.current.length === 0) return; setSyncingAll(true); const ids = accountsRef.current.map(account => account.id); try { await Promise.all(ids.map(id => refreshProfile(id, true))) } finally { setSyncingAll(false) } }
 const deleteAccounts = (ids: string[]) => { if (ids.length === 0) return; onChange(accountsRef.current.filter(account => !ids.includes(account.id))) }
 const accountTagsKey = useMemo(() => accounts.map(account => `${account.id}:${account.profile.tag}`).join('|'), [accounts])
 // Convertit les anciens boosts identiques lancés en parallèle en une vraie durée cumulée.
 useEffect(() => {
  accounts.forEach(account => {
   const boosts = account.boosts ?? []
   const normalized = [...boosts]
   const kinds = [...new Set(boosts.map(boost => boost.kind))]
   let changed = false
   for (const kind of kinds) {
    const queue = boosts.filter(boost => boost.kind === kind).sort((a, b) => a.startedAt - b.startedAt)
    let previousEnd = 0
    for (const boost of queue) {
     if (boost.startedAt < previousEnd) {
      const duration = Math.max(0, boost.endsAt - boost.startedAt)
      const index = normalized.findIndex(item => item.id === boost.id)
      normalized[index] = { ...boost, startedAt: previousEnd, endsAt: previousEnd + duration }
      changed = true
     }
     previousEnd = Math.max(previousEnd, normalized.find(item => item.id === boost.id)?.endsAt ?? boost.endsAt)
    }
   }
   if (changed) update(account.id, current => ({ ...current, boosts: normalized }))
  })
 }, [accountTagsKey])
 useEffect(() => { const syncAll = () => { const now = Date.now(); for (const account of accountsRef.current) { const syncKey = `${account.id}:${account.profile.tag}`; const lastSync = lastAutoSyncRef.current[syncKey] ?? 0; if (now - lastSync < 6 * 60 * 60 * 1000) continue; lastAutoSyncRef.current[syncKey] = now; void refreshProfile(account.id, true) } }; syncAll(); const timer = window.setInterval(syncAll, 6 * 60 * 60 * 1000); return () => window.clearInterval(timer) }, [accountTagsKey])
 useEffect(() => {
  // L'horloge globale pilote les affectations et les petits compteurs de la page.
  const timer = window.setInterval(() => {
   if (document.visibilityState === 'visible') setClock(Date.now())
  }, 1000)
  const refreshOnReturn = () => { if (document.visibilityState === 'visible') setClock(Date.now()) }
  document.addEventListener('visibilitychange', refreshOnReturn)
  return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refreshOnReturn) }
 }, [])
 useEffect(() => {
  // Regroupe les modifications successives.
  const timer = window.setTimeout(() => {
   void syncPushSchedules(accounts).catch(
       error => console.warn('Push schedule sync failed', error)
   )
  }, 450)

  return () => window.clearTimeout(timer)
 }, [accounts])
 useEffect(() => {
  accounts.forEach(account => {
   const workerAssignment = account.apprenticeAssignment
   const labAssignment = account.labAssistantAssignment
   const workerExpired = Boolean(workerAssignment && workerAssignment.activeUntil && workerAssignment.activeUntil <= clock)
   const labExpired = Boolean(labAssignment && labAssignment.activeUntil && labAssignment.activeUntil <= clock)
   const workerUpgradeFinished = Boolean(workerAssignment && account.workers[workerAssignment.slot] && getUpgradeDisplayEndAt(account.workers[workerAssignment.slot], account, 'worker', workerAssignment.slot, clock) <= clock)
   const labUpgradeFinished = Boolean(labAssignment && account.laboratory && getUpgradeDisplayEndAt(account.laboratory, account, 'lab', null, clock) <= clock)
   if (!workerExpired && !labExpired && !workerUpgradeFinished && !labUpgradeFinished) return
   update(account.id, current => {
    let next = current
    if (workerExpired && current.apprenticeAssignment) {
     const assignment = current.apprenticeAssignment
     const elapsed = Math.max(0, Math.min(clock, assignment.activeUntil ?? clock) - (assignment.assignedAt ?? clock))
     const extraSaved = elapsed * Math.max(1, current.builderApprenticeLevel || 1)
     next = {
      ...next,
      workers: next.workers.map((item, index) => index === assignment.slot && item ? { ...item, endsAt: Math.max(clock, item.endsAt - extraSaved) } : item),
      apprenticeAssignment: null,
      builderHelperReadyAt: undefined
     }
    } else if (workerUpgradeFinished && workerAssignment) {
     next = {
      ...next,
      workers: next.workers.map((item, index) => index === workerAssignment.slot && item ? { ...item, endsAt: clock } : item),
      apprenticeAssignment: null,
      builderHelperReadyAt: undefined
     }
    }
    if (labExpired && next.labAssistantAssignment) {
     const assignment = next.labAssistantAssignment
     const elapsed = Math.max(0, Math.min(clock, assignment.activeUntil ?? clock) - (assignment.assignedAt ?? clock))
     const extraSaved = elapsed * Math.max(1, next.labAssistantLevel || 1)
     next = {
      ...next,
      laboratory: next.laboratory ? { ...next.laboratory, endsAt: Math.max(clock, next.laboratory.endsAt - extraSaved) } : next.laboratory,
      labAssistantAssignment: null,
      labHelperReadyAt: undefined
     }
    } else if (labUpgradeFinished) {
     next = { ...next, laboratory: next.laboratory ? { ...next.laboratory, endsAt: clock } : next.laboratory, labAssistantAssignment: null, labHelperReadyAt: undefined }
    }
    return next
   })
  })
 }, [clock])
 const saveUpgrade = (id: string, slot: number | null, upgrade: Upgrade) => update(id, account => ({ ...account, workers: slot === null ? account.workers : account.workers.map((item, index) => index === slot ? upgrade : item), laboratory: slot === null ? upgrade : account.laboratory }))
 const completeUpgrade = (id: string, slot: number | null) => update(id, account => {
  const upgrade = slot === null ? account.laboratory : account.workers[slot]
  if (!upgrade) return account
  const levelField = upgrade.category === 'building' ? 'buildingLevels' : upgrade.category === 'hero' ? 'heroes' : upgrade.category === 'troop' ? 'troops' : upgrade.category === 'spell' ? 'spells' : 'squads'
  const currentLevels = account.profile[levelField] ?? []
  const index = upgrade.playerItemId ? currentLevels.findIndex(item => item.instanceId === upgrade.playerItemId) : currentLevels.findIndex(item => item.name.localeCompare(upgrade.name, 'fr', { sensitivity: 'base' }) === 0)
  const currentLevel = currentLevels[index]?.level
  const nextLevel = upgrade.levelTo ?? (upgrade.levelFrom !== undefined ? upgrade.levelFrom + 1 : currentLevel !== undefined ? currentLevel + 1 : undefined)
  const updatedLevels = nextLevel === undefined ? currentLevels : (() => {
   if (index < 0) return [...currentLevels, { name: upgrade.name, level: nextLevel, instanceId: upgrade.playerItemId }]
   return currentLevels.map((item, itemIndex) => itemIndex === index ? { ...item, level: nextLevel } : item)
  })()
  return {
   ...account,
   profile: { ...account.profile, [levelField]: updatedLevels },
   workers: slot === null ? account.workers : account.workers.map((item, index) => index === slot ? null : item),
   laboratory: slot === null ? null : account.laboratory,
   ...(slot === null ? { labAssistantAssignment: null, labHelperReadyAt: undefined } : account.apprenticeAssignment?.slot === slot ? { apprenticeAssignment: null, builderHelperReadyAt: undefined } : {})
  }
 })
 const moveWorkerUpgrade = (id: string, from: number, to: number) => { if (from === to) return; update(id, account => { const workers = [...account.workers]; const source = workers[from]; if (!source) return account; workers[from] = workers[to] ?? null; workers[to] = source; const assignment = account.apprenticeAssignment; const apprenticeAssignment = assignment ? { ...assignment, slot: assignment.slot === from ? to : assignment.slot === to ? from : assignment.slot } : assignment; return { ...account, workers, apprenticeAssignment } }); setEditing(null) }
 const removeUpgrade = (id: string, slot: number | null, confirm = true) => { if (confirm && !window.confirm('Annuler cette amélioration ? Cette action est définitive.')) return; update(id, account => ({ ...account, workers: slot === null ? account.workers : account.workers.map((item, index) => index === slot ? null : item), laboratory: slot === null ? null : account.laboratory, ...(slot === null ? { labAssistantAssignment: null, labHelperReadyAt: undefined } : account.apprenticeAssignment?.slot === slot ? { apprenticeAssignment: null, builderHelperReadyAt: undefined } : {}) })) }
 // Les boosts du même type s'accumulent en file : le suivant démarre à la fin du précédent.
 const addBoost = (id: string, option: BoostOption) => update(id, current => { const now = Date.now(); const sameKind = (current.boosts ?? []).filter(boost => boost.kind === option.kind && boost.endsAt > now); const startedAt = Math.max(now, ...sameKind.map(boost => boost.endsAt)); return { ...current, boosts: [...(current.boosts ?? []), { id: crypto.randomUUID(), name: option.name, kind: option.kind, group: option.group, multiplier: option.multiplier, startedAt, endsAt: startedAt + option.duration * 60000 }] } })
 // L'annulation est immédiate. Le temps déjà gagné par ce boost est conservé sur l'amélioration.
 const removeBoost = (id: string, boostId: string) => update(id, account => { const allBoosts = account.boosts ?? []; const boost = allBoosts.find(item => item.id === boostId); if (!boost) return account; const now = Date.now(); const group = boost.group ?? (boost.kind.startsWith('builder') ? 'worker' : 'lab'); const remaining = allBoosts.filter(item => item.id !== boostId); const applyElapsedBoost = (upgrade: Upgrade | null) => { if (!upgrade) return null; const incrementalSaved = Math.max(0, getBoostSavings(upgrade, group, allBoosts, now) - getBoostSavings(upgrade, group, remaining, now)); return incrementalSaved > 0 ? { ...upgrade, endsAt: Math.max(now, upgrade.endsAt - incrementalSaved) } : upgrade }; return { ...account, workers: group === 'worker' ? account.workers.map(applyElapsedBoost) : account.workers, laboratory: group === 'lab' ? applyElapsedBoost(account.laboratory) : account.laboratory, boosts: remaining } })
 const removeLastBoost = (account: Account, kind: string) => { const queued = (account.boosts ?? []).filter(boost => boost.kind === kind && boost.endsAt > Date.now()).sort((a, b) => a.startedAt - b.startedAt); const last = queued[queued.length - 1]; if (last) removeBoost(account.id, last.id) }
 const assignApprentice = (id: string, slot: number, untilFinished: boolean) => update(id, account => {
  const upgrade = account.workers[slot]
  if (!upgrade) return account
  if (account.apprenticeAssignment) {
   window.alert('Retire d’abord l’apprenti de son amélioration actuelle pour le réaffecter.')
   return account
  }
  const now = Date.now()
  const activeUntil = untilFinished ? undefined : now + 3600000
  return {
   ...account,
   apprenticeAssignment: { slot, untilFinished, activeUntil, assignedAt: now, previousEndsAt: upgrade.endsAt },
   builderHelperReadyAt: activeUntil
  }
 })
 const assignLabAssistant = (id: string, untilFinished: boolean) => update(id, account => {
  if (!account.laboratory) return account
  if (account.labAssistantAssignment) {
   window.alert('Retire d’abord l’assistant du laboratoire pour le réaffecter.')
   return account
  }
  const now = Date.now()
  const activeUntil = untilFinished ? undefined : now + 3600000
  return {
   ...account,
   labAssistantAssignment: { untilFinished, activeUntil, assignedAt: now, previousEndsAt: account.laboratory.endsAt },
   labHelperReadyAt: activeUntil
  }
 })
 return <div className="dashboard-stack" data-clock={clock}>
  <header className="page-header"><div><p className="eyebrow">Gestion multi-comptes</p><h1>COC Dashboard</h1><p className="page-subtitle">Tous tes comptes, ouvriers et laboratoire au même endroit.</p></div><div className="header-actions"><button className="icon-button notification-button" aria-label="Notifications et comptes" title="Notifications et comptes" onClick={() => setAppSettingsOpen(true)}><Bell size={18}/></button>{accounts.length > 0 && <button className="btn btn-small header-sync-button" onClick={syncAllAccounts} disabled={syncingAll} title="Synchroniser tous les comptes"><RefreshCw size={14} className={syncingAll ? 'spin' : ''}/>{syncingAll ? 'Sync…' : 'Sync tous'}</button>}{accounts.length > 0 && <button className="btn-primary" onClick={onAdd}><Plus size={17}/> Ajouter un compte</button>}</div></header>
  {activeTab === 'villages' && accounts.length === 0 && <section className="empty-state"><div className="empty-icon"><Shield size={28}/></div><h2>Bienvenue sur ton dashboard</h2><p>Ajoute ton premier compte avec son TAG pour récupérer automatiquement son profil.</p><button className="btn-primary" onClick={onAdd}><Plus size={16}/> Ajouter mon compte</button></section>}
  {activeTab === 'stats' && <StatsPage/>}
  {activeTab === 'settings' && <SettingsPage theme={theme} onThemeChange={setTheme} onOpenNotifications={() => setAppSettingsOpen(true)}/>}
  {activeTab === 'news' && <section className="news-page"><h2>Actualités & créateurs francophones</h2><p>Retrouve les annonces du jeu et les dernières vidéos des créateurs français. Les flux sont consultés sur leurs plateformes, sans recopier leur contenu.</p><div className="news-link-card"><strong>Actualités officielles</strong><a href="https://www.clashofclans.com/fr/blog/" target="_blank" rel="noreferrer">Blog officiel Clash of Clans · Français ↗</a><a href="https://www.youtube.com/@ClashofClansFR" target="_blank" rel="noreferrer">YouTube Clash of Clans FR ↗</a></div><div className="news-link-card"><strong>Vidéos récentes en français</strong><a href="https://clashofclanstv.com/videos-en-francais" target="_blank" rel="noreferrer">ClashOfClans TV · Sélection de vidéos francophones ↗</a><small>Une sélection de vidéos et tutoriels de créateurs francophones.</small></div><div className="news-creators"><a href="https://www.youtube.com/@ElchikiCOC" target="_blank" rel="noreferrer"><b>Elchiki</b><span>Actualités, mises à jour et guides</span></a><a href="https://www.youtube.com/@SkarexCOC" target="_blank" rel="noreferrer"><b>Skarex</b><span>Actualités, stratégies et e-sport</span></a><a href="https://www.youtube.com/@goulouloucoc" target="_blank" rel="noreferrer"><b>Gouloulou COC</b><span>Tutoriels et actualités</span></a></div></section>}
  {activeTab === 'villages' && accounts.map(account => {
   const workerUpgrades = account.workers.slice(0, account.workerCount)
   const available = workerUpgrades.filter(upgrade => !upgrade).length
   const activeBoosts = (account.boosts ?? []).filter(boost => boost.endsAt > clock)
   const settingsOpen = account.expanded && settingsId === account.id
   return <article className="account-panel" key={account.id}>
    {/* En-tête du compte : le chevron replie / déplie le village. Replier ferme et abandonne les paramètres non validés. */}
    <div className="account-heading"><button className="account-toggle" onClick={() => { if (settingsId === account.id) setSettingsId(null); update(account.id, current => ({ ...current, expanded: !current.expanded })) }} aria-expanded={account.expanded}><span className="chevron">{account.expanded ? <ChevronUp size={19}/> : <ChevronDown size={19}/>}</span>{account.profile.clanBadgeUrl ? <img className="player-avatar clan-banner-avatar" src={account.profile.clanBadgeUrl} alt={`Bannière du clan ${account.profile.clanName || ''}`} onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = account.profile.avatarUrl || '/icon.svg' }}/> : account.profile.avatarUrl ? <img className="player-avatar" src={account.profile.avatarUrl} alt="Avatar du joueur"/> : <span className="player-avatar avatar-fallback">{(account.profile.clanName || account.profile.name || '?').slice(0, 1).toUpperCase()}</span>}<span className="account-title-wrap"><strong>{account.profile.name}</strong><small>{account.profile.clanName || 'Sans clan'} <i>·</i> HDV {account.profile.townHallLevel ?? '—'} <i>·</i> {account.profile.tag} <i>·</i> {available}/{account.workerCount} ouvriers libres</small></span></button>{!account.expanded && <div className="account-collapsed-timers"><ActivityPanel mode="timers" tag={account.profile.tag} clanTag={account.profile.clanTag} regularClanTag={account.regularClanTag} leagueClanTag={account.leagueClanTag}/></div>}<div className="account-actions"><button className="btn btn-small" onClick={() => { setSettingsId(settingsOpen ? null : account.id); if (!account.expanded) update(account.id, current => ({ ...current, expanded: true })) }}><Settings2 size={15}/> Paramètres</button></div></div>
    {settingsOpen && <section className="settings-panel" key={`settings-${account.id}`}><ProfileForm workerCount={account.workerCount} builderApprenticeLevel={account.builderApprenticeLevel || 1} labAssistantLevel={account.labAssistantLevel || 1} regularClanTag={account.regularClanTag ?? account.profile.clanTag ?? ''} leagueClanTag={account.leagueClanTag ?? account.profile.clanTag ?? ''} onSave={settings => update(account.id, current => ({ ...current, workerCount: settings.workerCount, builderApprenticeLevel: settings.builderApprenticeLevel, labAssistantLevel: settings.labAssistantLevel, regularClanTag: settings.regularClanTag.trim(), leagueClanTag: settings.leagueClanTag.trim() }))} onClose={() => setSettingsId(null)}/><VillageImport expectedTag={account.profile.tag} onImport={levels => update(account.id, current => ({ ...current, profile: { ...current.profile, buildingLevels: levels } }))}/></section>}
    {account.expanded && <div className="dash-content">

     {/* 1. Profil : identité à gauche, ligue et guerres à droite */}
     <section className="dash-profile">
      <div className="dash-identity">
       {account.profile.townHallLevel ? <img src={`https://assets.clashk.ing/buildings/home-village/town_hall/level_${account.profile.townHallLevel}.webp`} alt={`Hôtel de ville niveau ${account.profile.townHallLevel}`} onError={e => { e.currentTarget.onerror = null; e.currentTarget.style.display = 'none' }}/> : <span className="unknown-image">?</span>}
       <div className="dash-identity-text">
        <strong>{account.profile.name} · HDV {account.profile.townHallLevel ?? '—'}</strong>
        <small>{account.profile.clanBadgeUrl && <img src={account.profile.clanBadgeUrl} alt="" onError={e => { e.currentTarget.style.display = 'none' }}/>}{account.profile.clanName || 'Aucun clan'} · {account.profile.tag}</small>
       </div>
      </div>
      <div className="dash-profile-side">
       <div className="dash-league">{account.profile.leagueIconUrl && <img src={account.profile.leagueIconUrl} alt="" onError={e => { e.currentTarget.style.display = 'none' }}/>}<span><small>Ligue ranked</small><strong>{account.profile.rankedLeague || 'Non classé'}</strong></span></div>
       <div className="dash-profile-war"><ActivityPanel tag={account.profile.tag} clanTag={account.profile.clanTag} regularClanTag={account.regularClanTag} leagueClanTag={account.leagueClanTag}/></div>
      </div>
     </section>

     {/* 2. Ouvriers : boosts en une rangée, puis les tuiles */}
     <section className="dash-section">
      <div className="dash-section-head"><h3>Ouvriers</h3><p>Clique sur une tuile pour gérer l’amélioration.</p><span className="count-pill">{available}/{account.workerCount} libres</span></div>
      <div className="dash-boosts">
       {workerBoostOptions.map(item => <BoostChip key={item.kind} option={item} status={getBoostCardStatus(activeBoosts, item.kind, clock)} active={activeBoosts.some(boost => boost.kind === item.kind)} onAdd={() => addBoost(account.id, item)} onRemove={() => removeLastBoost(account, item.kind)} info={`${item.name} : durée ${item.duration / 60} heure(s). Les boosts de ce type s’accumulent sur un seul chronomètre.`}/>)}
       <HelperChip image="/images/boosts/builder-helper.webp" label="Apprenti" status={getAssistantTimer(account.apprenticeAssignment, account.builderHelperReadyAt ?? account.helperReadyAt, clock)} dragId="apprentice" onDragEnd={() => setDropTarget(null)} info={`Niveau ${account.builderApprenticeLevel || 1}. Glisse l’apprenti sur un ouvrier. Retire son affectation pour le réaffecter immédiatement.`}/>
      </div>
      <div className="dash-grid">{workerUpgrades.map((upgrade, index) => <article role="button" tabIndex={0} aria-label={`Ouvrir ${upgrade ? `l’amélioration ${upgrade.name}` : `l’ouvrier ${index + 1}`}`} onClick={() => setEditing({ accountId: account.id, slot: index, upgrade })} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') setEditing({ accountId: account.id, slot: index, upgrade }) }} className={`dash-tile ${upgrade ? 'busy' : 'free'} ${dropTarget === `${account.id}-worker-${index}` ? 'drag-over' : ''}`} key={`${account.id}-worker-${index}`} draggable={Boolean(upgrade)} onDragStart={event => { if (!upgrade) { event.preventDefault(); return }; event.dataTransfer.setData('text/plain', `worker:${index}`); event.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => setDropTarget(null)} onDragEnter={() => setDropTarget(`${account.id}-worker-${index}`)} onDragLeave={() => setDropTarget(null)} onDragOver={event => { event.preventDefault(); setDropTarget(`${account.id}-worker-${index}`) }} onDrop={event => { event.preventDefault(); const payload = event.dataTransfer.getData('text/plain'); setDropTarget(null); if (payload === 'apprentice') setPendingHelper({ accountId: account.id, slot: index, kind: 'builder' }); else if (payload.startsWith('worker:')) moveWorkerUpgrade(account.id, Number(payload.slice(7)), index) }}>
       {upgrade ? <UpgradeImage className="dash-tile-img" name={upgrade.name} category={upgrade.category} level={upgrade.levelFrom} alt={upgrade.name}/> : <img className="dash-tile-img" src={ASSETS.workers} alt="Ouvrier"/>}

       <strong>{upgrade?.name ?? `Ouvrier ${index + 1}`}</strong>
       {upgrade ? <>{upgrade.levelFrom ? <small>Niv. {upgrade.levelFrom} → {upgrade.levelTo ?? '?'}</small> : null}<span className="dash-tile-time">{formatUpgradeTimer(getUpgradeDisplayEndAt(upgrade, account, 'worker', index, clock), clock)}</span></> : <small>Libre</small>}
      </article>)}</div>
     </section>

     {/* 3. Laboratoire : même structure que les ouvriers */}
     <section className="dash-section">
      <div className="dash-section-head"><h3>Laboratoire</h3><p>Troupes, sorts, engins de siège et brigades.</p><span className="count-pill">{account.laboratory ? 'Occupé' : 'Libre'}</span></div>
      <div className="dash-boosts">
       {labBoostOptions.map(item => <BoostChip key={item.kind} option={item} status={getBoostCardStatus(activeBoosts, item.kind, clock)} active={activeBoosts.some(boost => boost.kind === item.kind)} onAdd={() => addBoost(account.id, item)} onRemove={() => removeLastBoost(account, item.kind)} info={`${item.name} : durée ${item.duration} minutes. Les boosts de ce type s’accumulent sur un seul chronomètre.`}/>)}
       <HelperChip image="/images/boosts/lab-helper.webp" label="Apprenti labo" status={getAssistantTimer(account.labAssistantAssignment, account.labHelperReadyAt ?? account.helperReadyAt, clock)} dragId="lab-assistant" onDragEnd={() => setDropTarget(null)} info={`Niveau ${account.labAssistantLevel || 1}. Glisse l’assistant sur le laboratoire. Retire son affectation pour le réaffecter immédiatement.`}/>
      </div>
      <div className="dash-grid">
       <article role="button" tabIndex={0} aria-label={account.laboratory ? `Ouvrir ${account.laboratory.name}` : 'Ouvrir le laboratoire'} className={`dash-tile ${account.laboratory ? 'busy' : 'free'} ${dropTarget === `${account.id}-lab` ? 'drag-over' : ''}`} onClick={() => setEditing({ accountId: account.id, slot: null, upgrade: account.laboratory })} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') setEditing({ accountId: account.id, slot: null, upgrade: account.laboratory }) }} onDragEnter={() => setDropTarget(`${account.id}-lab`)} onDragLeave={() => setDropTarget(null)} onDragOver={event => { event.preventDefault(); setDropTarget(`${account.id}-lab`) }} onDrop={event => { event.preventDefault(); setDropTarget(null); if (event.dataTransfer.getData('text/plain') === 'lab-assistant') setPendingHelper({ accountId: account.id, slot: null, kind: 'lab' }) }}>
        {account.laboratory ? <UpgradeImage className="dash-tile-img" name={account.laboratory.name} category={account.laboratory.category} alt={account.laboratory.name}/> : <img className="dash-tile-img" src={ASSETS.labAssistant} alt="Laboratoire"/>}
        <strong>{account.laboratory?.name ?? 'Laboratoire'}</strong>
        {account.laboratory ? <>{account.laboratory.levelFrom ? <small>Niv. {account.laboratory.levelFrom} → {account.laboratory.levelTo ?? '?'}</small> : null}<span className="dash-tile-time">{formatUpgradeTimer(getUpgradeDisplayEndAt(account.laboratory, account, 'lab', null, clock), clock)}</span></> : <small>Libre</small>}
       </article>
      </div>
     </section>

    </div>}
   </article>
  })}
  {pendingHelper && (() => {
   const pendingAccount = accounts.find(item => item.id === pendingHelper.accountId)
   const pendingUpgrade = pendingAccount ? (pendingHelper.kind === 'lab' ? pendingAccount.laboratory : pendingAccount.workers[pendingHelper.slot as number]) : null
   if (!pendingAccount || !pendingUpgrade) return null
   const helperName = pendingHelper.kind === 'lab' ? 'Assistant labo' : 'Apprenti ouvrier'
   const confirmAssignment = (untilFinished: boolean) => {
    if (pendingHelper.kind === 'lab') assignLabAssistant(pendingHelper.accountId, untilFinished)
    else assignApprentice(pendingHelper.accountId, pendingHelper.slot as number, untilFinished)
    setPendingHelper(null)
   }
   return <div className="modal-backdrop helper-assignment-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setPendingHelper(null) }}>
    <section className="modal-card helper-assignment-modal" role="dialog" aria-modal="true" aria-labelledby="helper-assignment-title">
     <div className="helper-assignment-icon"><img src={pendingHelper.kind === 'lab' ? '/images/boosts/lab-helper.webp' : '/images/boosts/builder-helper.webp'} alt=""/></div>
     <h2 id="helper-assignment-title">Affecter {helperName.toLowerCase()} ?</h2>
     <p>Sur <strong>{pendingUpgrade.name}</strong>. Tu pourras toujours le détacher depuis la fenêtre de l’amélioration.</p>
     <div className="helper-assignment-actions">
      <button className="btn" onClick={() => confirmAssignment(false)}>Pendant 1 heure</button>
      <button className="btn-primary" onClick={() => confirmAssignment(true)}>Jusqu’à la fin</button>
     </div>
     <button className="helper-assignment-cancel" onClick={() => setPendingHelper(null)}>Annuler</button>
    </section>
   </div>
  })()}
  {editing && (() => {
   const account = accounts.find(item => item.id === editing.accountId)
   if (!account) return null
   const slot = editing.slot
   const isLab = slot === null
   const currentUpgrade = isLab ? account.laboratory : account.workers[slot as number]
   const assignment = isLab ? account.labAssistantAssignment : account.apprenticeAssignment?.slot === slot ? account.apprenticeAssignment : null
   const helperLevel = isLab ? (account.labAssistantLevel || 1) : (account.builderApprenticeLevel || 1)
   const displayEndAt = currentUpgrade ? getUpgradeDisplayEndAt(currentUpgrade, account, isLab ? 'lab' : 'worker', isLab ? null : slot as number, clock) : clock
   const upgradeProgress = currentUpgrade && displayEndAt > currentUpgrade.startedAt
       ? Math.min(100, Math.max(0, ((clock - currentUpgrade.startedAt) / (displayEndAt - currentUpgrade.startedAt)) * 100))
       : currentUpgrade && clock >= displayEndAt ? 100 : 0
   const startedLabel = currentUpgrade ? new Date(currentUpgrade.startedAt).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : ''
   const finishLabel = currentUpgrade ? new Date(displayEndAt).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : ''
   const cancelHelper = () => update(account.id, current => {
    const now = Date.now()
    if (isLab) {
     const assignment = current.labAssistantAssignment
     const previous = assignment?.previousEndsAt
     const elapsed = assignment?.assignedAt ? Math.max(0, Math.min(now, assignment.activeUntil ?? now) - assignment.assignedAt) : 0
     const level = Math.max(1, current.labAssistantLevel || 1)
     const saved = elapsed * level
     return { ...current, laboratory: current.laboratory && previous ? { ...current.laboratory, endsAt: Math.max(now, previous - saved) } : current.laboratory, labAssistantAssignment: null, labHelperReadyAt: undefined, helperReadyAt: undefined }
    }
    const assignment = current.apprenticeAssignment
    const previous = assignment?.previousEndsAt
    const elapsed = assignment?.assignedAt ? Math.max(0, Math.min(now, assignment.activeUntil ?? now) - assignment.assignedAt) : 0
    const level = Math.max(1, current.builderApprenticeLevel || 1)
    const saved = elapsed * level
    return { ...current, workers: current.workers.map((item, index) => index === slot && item && previous ? { ...item, endsAt: Math.max(now, previous - saved) } : item), apprenticeAssignment: null, builderHelperReadyAt: undefined, helperReadyAt: undefined }
   })
   return <div className="modal-backdrop upgrade-workspace-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setEditing(null) }}>
    <section className={`modal-card upgrade-management-modal ${currentUpgrade ? 'upgrade-busy-modal' : 'upgrade-free-modal'}`}>
     <div className="upgrade-modal-topbar">
      {!isLab ? <div className="worker-modal-tabs" role="tablist" aria-label="Choisir un ouvrier">
       {account.workers.map((worker, index) => <button
           key={`worker-tab-${index}`}
           type="button"
           role="tab"
           aria-selected={Number(slot) === index}
           className={`worker-modal-tab ${Number(slot) === index ? 'active' : ''} ${worker ? 'busy' : 'free'}`}
           aria-label={`Ouvrier ${index + 1} : ${worker ? 'occupé, amélioration en cours' : 'disponible'}`}
           title={`Ouvrier ${index + 1} · ${worker ? 'Occupé' : 'Disponible'}`}
           onClick={() => { setUpgradeEditOpen(false); setEditing({ accountId: account.id, slot: index, upgrade: worker }) }}
       ><span>{index + 1}</span></button>)}
      </div> : <div className="lab-modal-title"><FlaskConical size={20}/><strong>Laboratoire</strong></div>}
      <button className="icon-button" onClick={() => setEditing(null)} aria-label="Fermer"><X size={18}/></button>
     </div>
     {currentUpgrade ? <div className="upgrade-active-layout">
      <div className="upgrade-active-summary">
       <UpgradeImage className="upgrade-active-image" name={currentUpgrade.name} category={currentUpgrade.category} level={currentUpgrade.levelFrom} alt={currentUpgrade.name}/>
       <div className="upgrade-active-info"><span className="upgrade-state-label"><i/> AMÉLIORATION EN COURS</span><h3>{currentUpgrade.name}</h3>{currentUpgrade.levelFrom && <small>Niveau {currentUpgrade.levelFrom} → {currentUpgrade.levelTo ?? '?'}</small>}<strong className="upgrade-active-timer">{formatUpgradeTimer(displayEndAt, clock)}</strong><span className="upgrade-active-remaining-label">Temps restant</span></div>
      </div>
      <section className="upgrade-progress-panel" aria-label="Progression de l’amélioration">
       <div className="upgrade-progress-heading"><strong>Progression</strong><b>{Math.round(upgradeProgress)}%</b></div>
       <div className="upgrade-progress-track"><span style={{ width: `${upgradeProgress}%` }}/></div>
       <div className="upgrade-progress-dates"><span><small>Début</small><strong>{startedLabel}</strong></span><span><small>Fin estimée</small><strong>{finishLabel}</strong></span></div>
      </section>
      {assignment && <div className="upgrade-helper-assignment"><img src={isLab ? '/images/boosts/lab-helper.webp' : '/images/boosts/builder-helper.webp'} alt=""/><span><strong>{isLab ? 'Apprenti labo' : 'Apprenti ouvrier'}</strong><small>Niveau {helperLevel} · {getAssistantTimer(assignment, isLab ? account.labHelperReadyAt : account.builderHelperReadyAt, clock)}</small></span><button className="btn-danger btn-small" onClick={cancelHelper}>Retirer</button></div>}
      <div className="upgrade-active-actions">
       <button className="btn-primary" onClick={() => { completeUpgrade(account.id, slot); setEditing(null) }}><Check size={15}/> Terminer</button>
       <button className="btn-danger" onClick={() => { removeUpgrade(account.id, slot, false); setEditing(null) }}><Trash2 size={15}/> Annuler l’amélioration</button>
       <button className="btn" onClick={() => setUpgradeEditOpen(value => !value)}><Pencil size={14}/>{upgradeEditOpen ? 'Fermer la modification' : 'Modifier'}</button>
      </div>
      <UpgradeDetails upgrade={currentUpgrade} displayEndAt={displayEndAt} />
      {upgradeEditOpen && <div className="upgrade-edit-panel"><UpgradeForm key={`${account.id}-${slot}-edit`} mode={isLab ? 'laboratory' : 'worker'} townHallLevel={account.profile.townHallLevel} playerLevels={[...(account.profile.troops ?? []), ...(account.profile.heroes ?? []), ...(account.profile.spells ?? []), ...(account.profile.squads ?? []), ...(account.profile.buildingLevels ?? [])]} hasVillageImport={Boolean(account.profile.buildingLevels?.length)} initial={currentUpgrade} onSave={value => { saveUpgrade(account.id, slot, value); setEditing(null) }} onCancel={() => setUpgradeEditOpen(false)}/></div>}
     </div> : <UpgradeForm key={`${account.id}-${slot}-new`} mode={isLab ? 'laboratory' : 'worker'} townHallLevel={account.profile.townHallLevel} playerLevels={[...(account.profile.troops ?? []), ...(account.profile.heroes ?? []), ...(account.profile.spells ?? []), ...(account.profile.squads ?? []), ...(account.profile.buildingLevels ?? [])]} hasVillageImport={Boolean(account.profile.buildingLevels?.length)} initial={null} onSave={value => { saveUpgrade(account.id, slot, value); setEditing(null) }} onCancel={() => setEditing(null)}/>}

    </section>
   </div>
  })()}
  <nav className="bottom-navigation" aria-label="Navigation principale"><button className={activeTab === 'villages' ? 'active' : ''} onClick={() => setActiveTab('villages')}><Shield size={20}/><span>Villages</span></button><button className={activeTab === 'stats' ? 'active' : ''} onClick={() => setActiveTab('stats')}><BarChart3 size={20}/><span>Stats</span></button><button className={activeTab === 'news' ? 'active' : ''} onClick={() => setActiveTab('news')}><Trophy size={20}/><span>Actus</span></button><button className={activeTab === 'settings' ? 'active' : ''} onClick={() => setActiveTab('settings')}><Settings size={20}/><span>Réglages</span></button></nav>
  {appSettingsOpen && <SettingsModal accounts={accounts} onClose={() => setAppSettingsOpen(false)} onUpdateNotifications={(id, notifications) => update(id, current => ({ ...current, notifications }))} onDeleteAccounts={deleteAccounts}/>}
 </div>
}