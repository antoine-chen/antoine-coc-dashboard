import { useState } from 'react'
import { ChevronDown, ChevronUp, Plus, Settings2, Trash2, Swords, FlaskConical, Pencil, Check } from 'lucide-react'
import type { Account, Upgrade } from '../types'
import { ASSETS } from '../data/assets'
import { UpgradeCard } from '../components/UpgradeCard'
import { UpgradeForm } from '../components/UpgradeForm'
import { ProfileForm } from '../components/ProfileForm'
import { requestNotificationPermission } from '../services/notifications'
import { formatRemaining } from '../utils/time'

export function DashboardPage({ accounts, onChange, onAdd }: { accounts: Account[]; onChange: (accounts: Account[]) => void; onAdd: () => void }) {
 const [editing, setEditing] = useState<{ accountId: string; slot: number | null; upgrade: Upgrade | null } | null>(null)
 const [settingsId, setSettingsId] = useState<string | null>(null)
 const update = (id: string, fn: (account: Account) => Account) => onChange(accounts.map(account => account.id === id ? fn(account) : account))
 const saveUpgrade = (id: string, slot: number | null, upgrade: Upgrade) => update(id, account => ({
  ...account,
  workers: slot === null ? account.workers : account.workers.map((item, index) => index === slot ? upgrade : item),
  laboratory: slot === null ? upgrade : account.laboratory,
 }))
 const removeUpgrade = (id: string, slot: number | null) => update(id, account => ({
  ...account,
  workers: slot === null ? account.workers : account.workers.map((item, index) => index === slot ? null : item),
  laboratory: slot === null ? null : account.laboratory,
 }))
 const validateUpgrade = (id: string, slot: number | null) => removeUpgrade(id, slot)

 return <div className="dashboard-stack">
  <header className="page-header">
   <div><p className="eyebrow">Gestion multi-comptes</p><h1>COC Dashboard</h1><p className="page-subtitle">Tous tes comptes, ouvriers et laboratoire au même endroit.</p></div>
   <button className="btn-primary" onClick={onAdd}><Plus size={17}/> Ajouter un compte</button>
  </header>

  {accounts.length === 0 && <section className="empty-state"><div className="empty-icon"><Swords size={28}/></div><h2>Bienvenue sur ton dashboard</h2><p>Ajoute ton premier compte avec son TAG pour récupérer automatiquement son profil.</p><button className="btn-primary" onClick={onAdd}><Plus size={16}/> Ajouter mon compte</button></section>}

  {accounts.map(account => {
   const activeWorkers = account.workers.slice(0, account.workerCount).filter((upgrade): upgrade is Upgrade => Boolean(upgrade))
   const occupied = activeWorkers.length
   return <article className="account-panel" key={account.id}>
    <div className="account-heading">
     <button className="account-toggle" onClick={() => update(account.id, current => ({ ...current, expanded: !current.expanded }))} aria-expanded={account.expanded}>
      <span className="chevron">{account.expanded ? <ChevronUp size={19}/> : <ChevronDown size={19}/>}</span>
      {account.profile.avatarUrl ? <img className="player-avatar" src={account.profile.avatarUrl} alt="Avatar du joueur"/> : <span className="player-avatar avatar-fallback"><Swords size={20}/></span>}
      <span className="account-title-wrap"><strong>{account.profile.name}</strong><small>{account.profile.tag} <i>·</i> HDV {account.profile.townHallLevel ?? '—'} <i>·</i> {account.profile.clanName || 'Sans clan'}</small></span>
     </button>
     <div className="account-actions">
      <button className="btn btn-small" onClick={() => setSettingsId(settingsId === account.id ? null : account.id)}><Settings2 size={15}/> Ouvriers</button>
      <button className="icon-button danger-icon" aria-label="Supprimer le compte" title="Supprimer le compte" onClick={() => { if (window.confirm(`Supprimer le compte ${account.profile.name} ?`)) onChange(accounts.filter(item => item.id !== account.id)) }}><Trash2 size={16}/></button>
     </div>
    </div>

    {account.expanded && <div className="account-content">
     <div className="profile-stats">
      <div className="profile-stat"><span>Niveau XP</span><strong>{account.profile.xpLevel ?? '—'}</strong></div>
      <div className="profile-stat"><span>Trophées</span><strong>{account.profile.trophies?.toLocaleString('fr-FR') ?? '—'}</strong></div>
      <div className="profile-stat"><span>Ligue</span><strong>{account.profile.league || 'Non classé'}</strong></div>
      <div className="profile-stat"><span>Ouvriers occupés</span><strong>{occupied} / {account.workerCount}</strong></div>
      <div className="profile-stat"><span>Laboratoire</span><strong>{account.laboratory ? 'En activité' : 'Disponible'}</strong></div>
     </div>

     {settingsId === account.id && <section className="settings-panel"><ProfileForm workerCount={account.workerCount} onSave={count => update(account.id, current => ({ ...current, workerCount: count }))} onClose={() => setSettingsId(null)}/></section>}

     <section className="workers-section">
      <div className="section-heading"><div><h3>Mes ouvriers</h3><p>Chaque ouvrier possède son propre timer.</p></div><span className="count-pill">{occupied} / {account.workerCount} occupés</span></div>
      <div className="worker-grid">
       {account.workers.slice(0, account.workerCount).map((upgrade, index) => <div className={`worker-tile ${upgrade ? 'worker-busy' : ''}`} key={`${account.id}-worker-${index}`}>
        <img src={ASSETS.workers} alt="" onError={event => { event.currentTarget.style.visibility = 'hidden' }}/>
        <strong>Ouvrier {index + 1}</strong>
        {upgrade ? <span className="worker-time">{formatRemaining(upgrade.endsAt)}</span> : <span className="worker-available">Disponible</span>}
        <button className="worker-action" onClick={() => setEditing({ accountId: account.id, slot: index, upgrade })}>{upgrade ? <><Pencil size={13}/> Gérer</> : <><Plus size={13}/> Affecter</>}</button>
       </div>)}
      </div>
     </section>

     <section className="upgrades-section">
      <div className="section-heading"><div><h3>Améliorations en cours</h3><p>Vue d’ensemble des timers de ce compte.</p></div></div>
      {activeWorkers.length === 0 && !account.laboratory ? <p className="muted-empty">Aucune amélioration en cours.</p> : <div className="upgrade-list">
       {account.workers.slice(0, account.workerCount).map((upgrade, index) => upgrade && <div className="upgrade-row" key={upgrade.id}>
        <span className="upgrade-thumb"><img src={ASSETS.categories[upgrade.category]} alt="" onError={event => { event.currentTarget.style.display = 'none' }}/></span>
        <span className="upgrade-info"><strong>{upgrade.name}</strong><small>Ouvrier {index + 1}{upgrade.levelFrom ? ` · Niv. ${upgrade.levelFrom} → ${upgrade.levelTo ?? '?'}` : ''}</small><b>{formatRemaining(upgrade.endsAt)}</b></span>
        <span className="upgrade-row-actions"><button className="btn btn-small" onClick={() => setEditing({ accountId: account.id, slot: index, upgrade })}>Modifier</button><button className="icon-button success-icon" title="Valider" aria-label="Valider" onClick={() => validateUpgrade(account.id, index)}><Check size={17}/></button></span>
       </div>)}
      </div>}
     </section>

     <section className="lab-section">
      <div className="section-heading"><div className="section-title-icon"><FlaskConical size={18}/><div><h3>Laboratoire</h3><p>Troupes, sorts, engins et brigades.</p></div></div></div>
      <UpgradeCard title="Recherche" upgrade={account.laboratory} onEdit={() => setEditing({ accountId: account.id, slot: null, upgrade: account.laboratory })} onDelete={() => removeUpgrade(account.id, null)} onValidate={() => validateUpgrade(account.id, null)}/>
     </section>

     <div className="account-bottom"><p>Assistant ouvriers niv. {account.builderApprenticeLevel} <span>·</span> Assistant labo niv. {account.labAssistantLevel}</p><button className="btn" onClick={async () => { const permission = await requestNotificationPermission(); window.alert(permission === 'unsupported' ? 'Les notifications ne sont pas disponibles dans ce navigateur.' : `Notifications : ${permission}`) }}>Activer les notifications</button></div>
    </div>}
   </article>
  })}

  {editing && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setEditing(null) }}><div className="modal-card upgrade-modal"><h2>{editing.slot === null ? 'Amélioration du laboratoire' : `Ouvrier ${editing.slot + 1}`}</h2><UpgradeForm initial={editing.upgrade} onSave={upgrade => { saveUpgrade(editing.accountId, editing.slot, upgrade); setEditing(null) }} onCancel={() => setEditing(null)}/></div></div>}
 </div>
}
