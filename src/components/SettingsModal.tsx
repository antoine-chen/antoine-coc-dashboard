import { useState } from 'react'
import { Bell, BellOff, Send, Trash2, X } from 'lucide-react'
import type { Account, UpgradeNotificationSettings } from '../types'
import { DEFAULT_NOTIFICATION_SETTINGS } from '../types'
import { disablePushNotifications, enablePushNotifications, sendTestPush, syncPushSchedules } from '../services/notifications'

type Props = {
    accounts: Account[]
    onClose: () => void
    onUpdateNotifications: (accountId: string, settings: UpgradeNotificationSettings) => void
    onDeleteAccounts: (ids: string[]) => void
}

const DELAYS = [5, 10, 15, 30, 60, 120, 360, 720, 1440]
const delayLabel = (n: number) => n < 60 ? `${n} min` : n < 1440 ? `${n / 60} h` : '24 h'

function Switch({ checked, onChange, disabled }: { checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
    return <span className="st-switch"><input type="checkbox" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} /><i /></span>
}

function AccountIdentity({ account }: { account: Account }) {
    const level = account.profile.townHallLevel
    return <>
        {level
            ? <img className="st-th" src={`https://assets.clashk.ing/buildings/home-village/town_hall/level_${level}.webp`} alt={`HDV ${level}`} onError={event => { event.currentTarget.style.visibility = 'hidden' }} />
            : <span className="st-th st-th-empty">?</span>}
        <span className="st-identity">
      <strong>{account.profile.name}</strong>
      <small>{account.profile.tag} · HDV {level ?? '—'}</small>
    </span>
    </>
}

function AccountNotifications({ account, onChange }: { account: Account; onChange: (settings: UpgradeNotificationSettings) => void }) {
    const settings = account.notifications ?? DEFAULT_NOTIFICATION_SETTINGS
    const patch = (value: Partial<UpgradeNotificationSettings>) => onChange({ ...settings, ...value })
    return <article className={`st-account ${settings.enabled ? 'is-on' : ''}`}>
        <div className="st-account-head">
            <AccountIdentity account={account} />
            <Switch checked={settings.enabled} onChange={value => patch({ enabled: value })} />
        </div>
        {settings.enabled && <div className="st-options">
            <div className="st-row">
                <span>Avant la fin</span>
                <div className="st-controls">
                    <select className="st-select" disabled={!settings.beforeEnabled} value={settings.beforeMinutes} onChange={event => patch({ beforeMinutes: Number(event.target.value) })}>
                        {DELAYS.map(n => <option key={n} value={n}>{delayLabel(n)}</option>)}
                    </select>
                    <Switch checked={settings.beforeEnabled} onChange={value => patch({ beforeEnabled: value })} />
                </div>
            </div>
            <div className="st-row">
                <span>À la fin</span>
                <div className="st-controls"><Switch checked={settings.endEnabled} onChange={value => patch({ endEnabled: value })} /></div>
            </div>
            <div className="st-row">
                <span>Relances si non validé</span>
                <div className="st-controls">
                    <select className="st-select" disabled={!settings.remindersEnabled} value={settings.reminderCount} onChange={event => patch({ reminderCount: Number(event.target.value) })}>
                        {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}×</option>)}
                    </select>
                    <select className="st-select" disabled={!settings.remindersEnabled} value={settings.reminderIntervalMinutes} onChange={event => patch({ reminderIntervalMinutes: Number(event.target.value) })}>
                        {[5, 10, 15, 30, 60].map(n => <option key={n} value={n}>{n} min</option>)}
                    </select>
                    <Switch checked={settings.remindersEnabled} onChange={value => patch({ remindersEnabled: value })} />
                </div>
            </div>
        </div>}
    </article>
}

export function SettingsModal({ accounts, onClose, onUpdateNotifications, onDeleteAccounts }: Props) {
    const [tab, setTab] = useState<'notifications' | 'accounts'>('notifications')
    const [deviceOn, setDeviceOn] = useState(() => Boolean(localStorage.getItem('coc-web-push-subscription')) && 'Notification' in window && Notification.permission === 'granted')
    const [busy, setBusy] = useState(false)
    const [status, setStatus] = useState('')
    const [selected, setSelected] = useState<string[]>([])

    const enable = async () => {
        setBusy(true)
        setStatus('')
        try {
            const result = await enablePushNotifications()
            if (result === 'unsupported') setStatus('Web Push n’est pas disponible dans ce navigateur.')
            else if (result !== 'granted') setStatus('Autorisation refusée. Vérifie les réglages du navigateur.')
            else {
                await syncPushSchedules(accounts)
                setDeviceOn(true)
                setStatus('Notifications activées sur cet appareil.')
            }
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Impossible d’activer les notifications.')
        } finally { setBusy(false) }
    }

    const disable = async () => {
        setBusy(true)
        setStatus('')
        try {
            await disablePushNotifications()
            setDeviceOn(false)
            setStatus('Notifications désactivées sur cet appareil.')
        } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Impossible de désactiver les notifications.')
        } finally { setBusy(false) }
    }

    const test = async () => {
        setStatus('Envoi du test…')
        try { await sendTestPush(); setStatus('Test envoyé : la notification arrive dans quelques secondes.') }
        catch (error) { setStatus(error instanceof Error ? error.message : 'Échec du test.') }
    }

    const deleteSelected = () => {
        if (!selected.length) return
        const names = accounts.filter(account => selected.includes(account.id)).map(account => account.profile.name)
        if (!window.confirm(`Supprimer ${selected.length} compte(s) : ${names.join(', ')} ? Cette action est définitive.`)) return
        onDeleteAccounts(selected)
        setSelected([])
    }

    return <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
        <section className="modal-card st-modal" role="dialog" aria-label="Paramètres">
            <div className="st-head">
                <h2>Paramètres</h2>
                <button className="icon-button" aria-label="Fermer" onClick={onClose}><X size={18} /></button>
            </div>
            <div className="st-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={tab === 'notifications'} className={tab === 'notifications' ? 'on' : ''} onClick={() => setTab('notifications')}><Bell size={15} /> Notifications</button>
                <button type="button" role="tab" aria-selected={tab === 'accounts'} className={tab === 'accounts' ? 'on' : ''} onClick={() => setTab('accounts')}><Trash2 size={15} /> Comptes</button>
            </div>

            <div className="st-body">
                {tab === 'notifications' && <>
                    <div className={`st-device ${deviceOn ? 'is-on' : ''}`}>
                        <span className="st-device-icon">{deviceOn ? <Bell size={20} /> : <BellOff size={20} />}</span>
                        <span className="st-device-text">
              <strong>{deviceOn ? 'Notifications activées' : 'Notifications désactivées'}</strong>
              <small>{deviceOn ? 'Cet appareil reçoit les rappels, même dashboard fermé.' : 'Active-les pour recevoir les rappels sur cet appareil.'}</small>
            </span>
                        {deviceOn
                            ? <div className="st-device-actions"><button className="btn btn-small" onClick={test} disabled={busy}><Send size={13} /> Test</button><button className="btn-danger btn-small" onClick={disable} disabled={busy}>Désactiver</button></div>
                            : <button className="btn-primary btn-small" onClick={enable} disabled={busy}>{busy ? 'Activation…' : 'Activer'}</button>}
                    </div>
                    {status && <p className="st-status" role="status">{status}</p>}

                    {deviceOn && (accounts.length === 0
                        ? <p className="muted-empty">Aucun compte pour le moment.</p>
                        : <>
                            <p className="st-section-title">Comptes</p>
                            {accounts.map(account => <AccountNotifications key={account.id} account={account} onChange={settings => onUpdateNotifications(account.id, settings)} />)}
                        </>)}
                </>}

                {tab === 'accounts' && <>
                    <p className="helper-text" style={{ margin: 0 }}>Sélectionne les comptes à retirer du dashboard. Ton compte Clash of Clans n’est pas supprimé.</p>
                    {accounts.length === 0 ? <p className="muted-empty">Aucun compte.</p> : <div className="st-list">
                        <label className="st-account st-pick st-pick-all">
                            <input type="checkbox" checked={selected.length === accounts.length} onChange={event => setSelected(event.target.checked ? accounts.map(account => account.id) : [])} />
                            <strong>Tout sélectionner</strong>
                            <small>{selected.length}/{accounts.length}</small>
                        </label>
                        {accounts.map(account => <label className={`st-account st-pick ${selected.includes(account.id) ? 'is-on' : ''}`} key={account.id}>
                            <input type="checkbox" checked={selected.includes(account.id)} onChange={event => setSelected(current => event.target.checked ? [...current, account.id] : current.filter(id => id !== account.id))} />
                            <AccountIdentity account={account} />
                        </label>)}
                    </div>}
                    <button className="btn-danger" disabled={!selected.length} onClick={deleteSelected}><Trash2 size={14} /> Supprimer ({selected.length})</button>
                </>}
            </div>
        </section>
    </div>
}