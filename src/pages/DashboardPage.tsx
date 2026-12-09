import { useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Plus, Settings2, Trash2, Shield, Pencil, Check, Bell, X, FlaskConical } from 'lucide-react'
import type { Account, Upgrade } from '../types'
import { ASSETS } from '../data/assets'
import { UpgradeForm } from '../components/UpgradeForm'
import { ProfileForm } from '../components/ProfileForm'
import { requestNotificationPermission } from '../services/notifications'
import { formatRemaining } from '../utils/time'

type Editing = { accountId: string; slot: number | null; upgrade: Upgrade | null }

export function DashboardPage({ accounts, onChange, onAdd }: { accounts: Account[]; onChange: (accounts: Account[]) => void; onAdd: () => void }) {
 const [editing, setEditing] = useState<Editing | null>(null)
 const [settingsId, setSettingsId] = useState<string | null>(null)
 const [notificationsOpen, setNotificationsOpen] = useState(false)
 const [notificationStatus, setNotificationStatus] = useState('')
 const [clock, setClock] = useState(0)
 useEffect(() => { const timer = window.setInterval(() => setClock(value => value + 1), 1000); return () => window.clearInterval(timer) }, [])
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

 return <div className="dashboard-stack" data-clock={clock}>
  <header className="page-header">
   <div><p className="eyebrow">Gestion multi-comptes</p><h1>COC Dashboard</h1><p className="page-subtitle">Tous tes comptes, ouvriers et laboratoire au même endroit.</p></div>
   <div className="header-actions">
    <button className="icon-button notification-button" aria-label="Notifications" title="Notifications" onClick={() => setNotificationsOpen(true)}><Bell size={18}/></button>
    {accounts.length > 0 && <button className="btn-primary" onClick={onAdd}><Plus size={17}/> Ajouter un compte</button>}
   </div>
  </header>

  {accounts.length === 0 && <section className="empty-state"><div className="empty-icon"><Shield size={28}/></div><h2>Bienvenue sur ton dashboard</h2><p>Ajoute ton premier compte avec son TAG pour récupérer automatiquement son profil.</p><button className="btn-primary" onClick={onAdd}><Plus size={16}/> Ajouter mon compte</button></section>}

  {accounts.map(account => {
   const workerUpgrades = account.workers.slice(0, account.workerCount)
   const occupied = workerUpgrades.filter((upgrade): upgrade is Upgrade => Boolean(upgrade)).length
   const available = account.workerCount - occupied
   const allUpgrades = workerUpgrades.flatMap((upgrade, index) => upgrade ? [{ upgrade, slot: index }] : [])
   return <article className="account-panel" key={account.id}>
    <div className="account-heading">
     <button className="account-toggle" onClick={() => update(account.id, current => ({ ...current, expanded: !current.expanded }))} aria-expanded={account.expanded}>
      <span className="chevron">{account.expanded ? <ChevronUp size={19}/> : <ChevronDown size={19}/>}</span>
      {account.profile.avatarUrl ? <img className="player-avatar" src={account.profile.avatarUrl} alt="Avatar du joueur"/> : <span className="player-avatar avatar-fallback"><Shield size={22}/></span>}
      <span className="account-title-wrap"><strong>{account.profile.name}</strong><small>{account.profile.clanName || 'Sans clan'} <i>·</i> HDV {account.profile.townHallLevel ?? '—'} <i>·</i> {account.profile.tag}</small></span>
     </button>
     <div className="account-actions">
      <button className="btn btn-small" onClick={() => setSettingsId(settingsId === account.id ? null : account.id)}><Settings2 size={15}/> Paramètres</button>
      <button className="icon-button danger-icon" aria-label="Supprimer le compte" title="Supprimer le compte" onClick={() => { if (window.confirm(`Supprimer le compte ${account.profile.name} ?`)) onChange(accounts.filter(item => item.id !== account.id)) }}><Trash2 size={16}/></button>
     </div>
    </div>

    {account.expanded && <div className="account-content">
     <div className="profile-banner">
      <div className="profile-banner-mark"><Shield size={30}/></div>
      <div className="profile-banner-info"><span className="profile-kicker">Profil joueur</span><strong>{account.profile.name}</strong><span>{account.profile.clanName || 'Aucun clan'} · {account.profile.tag}</span></div>
      <div className="profile-banner-townhall"><img src={ASSETS.townHall} alt="" onError={event => { event.currentTarget.style.display = 'none' }}/><b>HDV {account.profile.townHallLevel ?? '—'}</b></div>
     </div>
     <div className="profile-stats">
      <div className="profile-stat"><span>Niveau XP</span><strong>{account.profile.xpLevel ?? '—'}</strong></div>
      <div className="profile-stat"><span>Trophées</span><strong>{account.profile.trophies?.toLocaleString('fr-FR') ?? '—'}</strong></div>
      <div className="profile-stat"><span>Ligue</span><strong>{account.profile.league || 'Non renseignée par l’API'}</strong></div>
     </div>

     {settingsId === account.id && <section className="settings-panel"><ProfileForm workerCount={account.workerCount} onSave={count => update(account.id, current => ({ ...current, workerCount: count }))} onClose={() => setSettingsId(null)}/></section>}

     <section className="workers-section">
      <div className="section-heading"><div><h3>Ouvriers & améliorations</h3><p>Chaque ouvrier possède son propre compte à rebours.</p></div><span className="count-pill">{available} / {account.workerCount} disponibles</span></div>
      <div className="worker-grid">
       {workerUpgrades.map((upgrade, index) => <div className={`worker-tile ${upgrade ? 'worker-busy' : ''}`} key={`${account.id}-worker-${index}`}>
        {upgrade ? <img className="worker-upgrade-image" src={ASSETS.categories[upgrade.category]} alt="" onError={event => { event.currentTarget.style.visibility = 'hidden' }}/> : <img src={ASSETS.workers} alt="Ouvrier disponible" onError={event => { event.currentTarget.style.visibility = 'hidden' }}/>}
        <strong>{upgrade?.name ?? `Ouvrier ${index + 1}`}</strong>
        {upgrade ? <><span className="worker-time">{formatRemaining(upgrade.endsAt)}</span><span className="worker-available">En amélioration</span></> : <span className="worker-available">Disponible</span>}
        <button className="worker-action" onClick={() => setEditing({ accountId: account.id, slot: index, upgrade })}>{upgrade ? <><Pencil size={13}/> Modifier</> : <><Plus size={13}/> Affecter</>}</button>
        {upgrade && <div className="worker-inline-actions"><button onClick={() => removeUpgrade(account.id, index)} title="Annuler l'amélioration">Annuler</button><button onClick={() => removeUpgrade(account.id, index)} title="Valider l'amélioration"><Check size={13}/> Terminer</button></div>}
       </div>)}
      </div>
      {allUpgrades.length > 0 && <div className="active-upgrades-list">
       <div className="section-heading compact-heading"><div><h4>Améliorations en cours</h4></div><span>{allUpgrades.length}</span></div>
       {allUpgrades.map(({upgrade, slot}) => <div className="upgrade-row" key={upgrade.id}>
        <span className="upgrade-thumb"><img src={ASSETS.categories[upgrade.category]} alt="" onError={event => { event.currentTarget.style.display = 'none' }}/></span>
        <span className="upgrade-info"><strong>{upgrade.name}</strong><small>Ouvrier {slot + 1}{upgrade.levelFrom ? ` · Niv. ${upgrade.levelFrom} → ${upgrade.levelTo ?? '?'}` : ''}</small><b>{formatRemaining(upgrade.endsAt)}</b></span>
        <span className="upgrade-row-actions"><button className="btn btn-small" onClick={() => setEditing({ accountId: account.id, slot, upgrade })}>Modifier</button><button className="icon-button danger-icon" title="Supprimer" aria-label="Supprimer" onClick={() => removeUpgrade(account.id, slot)}><Trash2 size={15}/></button></span>
       </div>)}
      </div>}
     </section>

     <section className="lab-section">
      <div className="section-heading"><div className="section-title-icon"><FlaskConical size={18}/><div><h3>Laboratoire</h3><p>Troupes, sorts, engins de siège et brigades.</p></div></div></div>
      {account.laboratory ? <div className="lab-active-row">
       <img src={ASSETS.categories[account.laboratory.category]} alt="" onError={event => { event.currentTarget.style.visibility = 'hidden' }}/>
       <div className="upgrade-info"><strong>{account.laboratory.name}</strong><small>{account.laboratory.category === 'troop' ? 'Troupe' : account.laboratory.category === 'spell' ? 'Sort' : account.laboratory.category === 'siege' ? 'Engin de siège' : 'Brigade'}</small><b>{formatRemaining(account.laboratory.endsAt)}</b></div>
       <div className="upgrade-row-actions"><button className="btn btn-small" onClick={() => setEditing({ accountId: account.id, slot: null, upgrade: account.laboratory })}>Modifier</button><button className="icon-button danger-icon" onClick={() => removeUpgrade(account.id, null)} aria-label="Annuler la recherche"><Trash2 size={15}/></button></div>
      </div> : <button className="add-upgrade-button" onClick={() => setEditing({ accountId: account.id, slot: null, upgrade: null })}><Plus size={16}/> Ajouter une recherche</button>}
     </section>
    </div>}
   </article>
  })}

  {editing && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setEditing(null) }}><div className="modal-card upgrade-modal"><div className="modal-heading"><div><p className="eyebrow">{editing.slot === null ? 'Laboratoire' : `Ouvrier ${editing.slot + 1}`}</p><h2>{editing.upgrade ? 'Modifier l’amélioration' : 'Nouvelle amélioration'}</h2></div><button className="icon-button" aria-label="Fermer" onClick={() => setEditing(null)}><X size={18}/></button></div><UpgradeForm mode={editing.slot === null ? 'laboratory' : 'worker'} initial={editing.upgrade} onSave={upgrade => { saveUpgrade(editing.accountId, editing.slot, upgrade); setEditing(null) }} onCancel={() => setEditing(null)}/></div></div>}

  {notificationsOpen && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setNotificationsOpen(false) }}><section className="modal-card"><div className="modal-heading"><div><p className="eyebrow">Rappels</p><h2>Notifications</h2></div><button className="icon-button" aria-label="Fermer" onClick={() => setNotificationsOpen(false)}><X size={18}/></button></div><p className="helper-text">Autorise les notifications pour recevoir un rappel avant la fin de tes améliorations.</p>{notificationStatus && <p className="helper-text">{notificationStatus}</p>}<div className="modal-actions"><button className="btn-primary" onClick={async () => { const permission = await requestNotificationPermission(); setNotificationStatus(permission === 'unsupported' ? 'Les notifications ne sont pas disponibles dans ce navigateur.' : permission === 'granted' ? 'Notifications autorisées.' : 'Autorisation non accordée.') }}>Activer les notifications</button><button className="btn" onClick={() => setNotificationsOpen(false)}>Fermer</button></div></section></div>}
 </div>
}
