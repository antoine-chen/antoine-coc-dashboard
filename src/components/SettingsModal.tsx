import { useState } from 'react'
import { Bell, BellOff, Database, Send, Trash2, X } from 'lucide-react'
import type { Account, UpgradeNotificationSettings } from '../types'
import { DEFAULT_NOTIFICATION_SETTINGS } from '../types'
import { disablePushNotifications, enablePushNotifications, sendTestPush, syncPushSchedules } from '../services/notifications'
import { DataTransfer } from './DataTransfer'

type Props = {
    accounts: Account[]
    initialTab?: Tab
    onClose: () => void
    onUpdateNotifications: (accountId: string, settings: UpgradeNotificationSettings) => void
    onUpdateAccount: (accountId: string, updater: (account: Account) => Account) => void
    onDeleteAccounts: (ids: string[]) => void
}

type Tab = 'notifications' | 'data' | 'accounts'

const BEFORE_OPTIONS = [5, 10, 15, 30]
const INTERVAL_OPTIONS = [5, 10, 15, 30]
const FINAL_OPTIONS = [60, 120, 180, 240, 300]

/** Ramène une ancienne valeur (ex. 60 min) à l'option la plus proche. */
function snap(value: number, options: number[]) {
    return options.reduce((best, option) => Math.abs(option - value) < Math.abs(best - value) ? option : best, options[0])
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
    return <span className="st-switch"><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} /><i /></span>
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

function Row({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
    return <div className="st-row">
        <span className="st-row-text"><b>{title}</b><small>{hint}</small></span>
        <div className="st-controls">{children}</div>
    </div>
}

function AccountNotifications({ account, onChange }: { account: Account; onChange: (settings: UpgradeNotificationSettings) => void }) {
    const settings = { ...DEFAULT_NOTIFICATION_SETTINGS, ...account.notifications }
    const patch = (value: Partial<UpgradeNotificationSettings>) => onChange({ ...settings, ...value })
    const reminderCount = settings.remindersEnabled ? Math.min(3, Math.max(1, settings.reminderCount)) : 0
    const finalMinutes = settings.finalEnabled ? snap(settings.finalMinutes ?? 120, FINAL_OPTIONS) : 0

    return <article className={`st-account ${settings.enabled ? 'is-on' : ''}`}>
        <div className="st-account-head">
            <AccountIdentity account={account} />
            <Switch checked={settings.enabled} onChange={value => patch({ enabled: value })} />
        </div>
        {settings.enabled && <div className="st-options">
            <Row title="Avant la fin" hint="Un avertissement avant que l’amélioration se termine.">
                <select className="st-select" value={settings.beforeEnabled ? snap(settings.beforeMinutes, BEFORE_OPTIONS) : 0}
                        onChange={event => { const value = Number(event.target.value); patch(value === 0 ? { beforeEnabled: false } : { beforeEnabled: true, beforeMinutes: value }) }}>
                    <option value={0}>Désactivé</option>
                    {BEFORE_OPTIONS.map(n => <option key={n} value={n}>{n} min avant</option>)}
                </select>
            </Row>
            <Row title="À la fin" hint="Une notification quand l’amélioration est terminée.">
                <select className="st-select" value={settings.endEnabled ? 1 : 0} onChange={event => patch({ endEnabled: event.target.value === '1' })}>
                    <option value={1}>Activée</option>
                    <option value={0}>Désactivée</option>
                </select>
            </Row>
            <Row title="Relances" hint="Rappels répétés tant que tu n’as pas validé l’amélioration.">
                <select className="st-select" value={reminderCount}
                        onChange={event => { const value = Number(event.target.value); patch(value === 0 ? { remindersEnabled: false } : { remindersEnabled: true, reminderCount: value }) }}>
                    <option value={0}>Désactivées</option>
                    {[1, 2, 3].map(n => <option key={n} value={n}>{n} relance{n > 1 ? 's' : ''}</option>)}
                </select>
            </Row>
            {reminderCount > 0 && <Row title="Intervalle" hint="Temps entre chaque relance.">
                <select className="st-select" value={snap(settings.reminderIntervalMinutes, INTERVAL_OPTIONS)} onChange={event => patch({ reminderIntervalMinutes: Number(event.target.value) })}>
                    {INTERVAL_OPTIONS.map(n => <option key={n} value={n}>Toutes les {n} min</option>)}
                </select>
            </Row>}
            <Row title="Dernier rappel" hint="Une ultime notification longtemps après la fin, si l’amélioration n’est toujours pas validée.">
                <select className="st-select" value={finalMinutes}
                        onChange={event => { const value = Number(event.target.value); patch(value === 0 ? { finalEnabled: false } : { finalEnabled: true, finalMinutes: value }) }}>
                    <option value={0}>Désactivé</option>
                    {FINAL_OPTIONS.map(n => <option key={n} value={n}>{n / 60} h après la fin</option>)}
                </select>
            </Row>
        </div>}
    </article>
}

export function SettingsModal({ accounts, initialTab = 'notifications', onClose, onUpdateNotifications, onUpdateAccount, onDeleteAccounts }: Props) {
    const [tab, setTab] = useState<Tab>(initialTab)
    const [deviceOn, setDeviceOn] = useState(() => {
        try { return Boolean(localStorage.getItem('coc-web-push-subscription')) && 'Notification' in window && Notification.permission === 'granted' } catch { return false }
    })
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
                <button type="button" role="tab" aria-selected={tab === 'data'} className={tab === 'data' ? 'on' : ''} onClick={() => setTab('data')}><Database size={15} /> Données</button>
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
                            <p className="st-hint">Active un compte pour choisir quand il te notifie. Chaque compte a ses propres réglages.</p>
                            {accounts.map(account => <AccountNotifications key={account.id} account={account} onChange={settings => onUpdateNotifications(account.id, settings)} />)}
                        </>)}
                </>}

                {tab === 'data' && <DataTransfer accounts={accounts} onUpdateAccount={onUpdateAccount} />}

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