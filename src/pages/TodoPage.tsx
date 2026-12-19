import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock, Flame, GripVertical, ListChecks, ListTodo, Plus, RefreshCw, Shield, Swords, Trash2, Trophy } from 'lucide-react'
import type { Account, TodoItem, TodoStatus } from '../types'
import { clearTaskCache, createCustomTodo, detectAccountTasks, effectiveStatus, reconcileTodos, swapTodos } from '../services/todoTasks'
import { formatRemaining } from '../utils/time'

type Props = {
    accounts: Account[]
    onUpdateTodos: (accountId: string, updater: (todos: TodoItem[]) => TodoItem[]) => void
}

const ACCENTS = ['#c69b42', '#4c9d69', '#4f86c6', '#b4577a', '#8a6bc4', '#d0743c']
const STATUS_LABEL: Record<TodoStatus, string> = { urgent: 'Urgent', todo: 'À faire', done: 'Terminé' }

const accentStyle = (index: number) => ({ '--td-accent': ACCENTS[index % ACCENTS.length] }) as CSSProperties

function AccountAvatar({ account, small = false }: { account: Account; small?: boolean }) {
    const level = account.profile.townHallLevel
    return <span className={`td-avatar ${small ? 'small' : ''}`}>
        {level
            ? <img src={`https://assets.clashk.ing/buildings/home-village/town_hall/level_${level}.webp`} alt="" onError={event => { event.currentTarget.style.display = 'none' }} />
            : <Shield size={small ? 16 : 24} />}
        {account.profile.clanBadgeUrl && <img className="td-avatar-badge" src={account.profile.clanBadgeUrl} alt="" onError={event => { event.currentTarget.style.display = 'none' }} />}
    </span>
}

function TaskIcon({ todo, account }: { todo: TodoItem; account: Account }) {
    if (todo.kind === 'gdc') return <span className="td-icon"><img src="/images/gdc.webp" alt="GDC" /></span>
    if (todo.kind === 'ldc') return <span className="td-icon"><img src="/images/ldc.webp" alt="LDC" /></span>
    if (todo.kind === 'ranked') {
        return <span className="td-icon">{account.profile.leagueIconUrl
            ? <img src={account.profile.leagueIconUrl} alt="Ranked" onError={event => { event.currentTarget.style.display = 'none' }} />
            : <Trophy size={22} />}</span>
    }

    if (todo.kind === 'raid') return <span className="td-icon"><img src="https://assets.clashk.ing/icons/Icon_HV_Raid_Attack.png" alt="Raids" onError={event => { event.currentTarget.style.display = 'none' }} /></span>

    return <span className="td-icon glyph"><ListTodo size={22} /></span>
}

/** Attaques faites / total, avec barre de progression. */
function AttackProgress({ progress }: { progress: NonNullable<TodoItem['progress']> }) {
    const { done, total } = progress
    const complete = total !== null && done >= total
    const percent = total ? Math.min(100, Math.round(done / total * 100)) : 0
    return <span className={`td-progress ${complete ? 'complete' : ''}`} title={total !== null ? `${done} attaque(s) sur ${total}` : `${done} attaque(s)`}>
        <span className="td-progress-label"><Swords size={12} /><b>{done}{total !== null ? ` / ${total}` : ''}</b> attaque{done > 1 || (total ?? 0) > 1 ? 's' : ''}</span>
        {total !== null && <span className="td-progress-bar"><i style={{ width: `${percent}%` }} /></span>}
    </span>
}

export function TodoPage({ accounts, onUpdateTodos }: Props) {
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const [now, setNow] = useState(Date.now())
    const [loading, setLoading] = useState(false)
    const [notice, setNotice] = useState('')
    const [refreshKey, setRefreshKey] = useState(0)
    const [newTitle, setNewTitle] = useState('')
    const [newDeadline, setNewDeadline] = useState('')
    const [newRepeat, setNewRepeat] = useState<'once' | 'daily'>('once')
    const [dragId, setDragId] = useState<string | null>(null)
    const [overId, setOverId] = useState<string | null>(null)
    const accountsRef = useRef(accounts)
    accountsRef.current = accounts

    const index = Math.max(0, accounts.findIndex(item => item.id === selectedId))
    const account = accounts[index] as Account | undefined

    useEffect(() => {
        const clock = window.setInterval(() => { if (document.visibilityState === 'visible') setNow(Date.now()) }, 30_000)
        const refresh = window.setInterval(() => setRefreshKey(value => value + 1), 5 * 60_000)
        return () => { window.clearInterval(clock); window.clearInterval(refresh) }
    }, [])

    const signature = account
        ? [account.id, account.profile.tag, account.regularClanTag, account.leagueClanTag, account.profile.clanTag, account.profile.rankedLeague, account.profile.townHallLevel].join('|')
        : ''

    useEffect(() => {
        if (!account) return
        const id = account.id
        const source = accountsRef.current.find(item => item.id === id)
        if (!source) return
        let cancelled = false
        setLoading(true)
        detectAccountTasks(source).then(result => {
            if (cancelled) return
            const current = accountsRef.current.find(item => item.id === id)?.todos ?? []
            const next = reconcileTodos(current, result.tasks, result.failed, Date.now())
            if (JSON.stringify(next) !== JSON.stringify(current)) {
                onUpdateTodos(id, latest => reconcileTodos(latest, result.tasks, result.failed, Date.now()))
            }
            setNotice(result.errors.join(' '))
            setNow(Date.now())
        }).catch(() => { if (!cancelled) setNotice('Impossible de détecter les tâches pour le moment.') })
            .finally(() => { if (!cancelled) setLoading(false) })
        return () => { cancelled = true }
    }, [signature, refreshKey])

    if (!account) {
        return <section className="td-page">
            <header className="stats-header"><p className="eyebrow">À faire</p><h2>Todo list</h2></header>
            <p className="muted-empty">Ajoute un compte pour voir ses tâches (GDC, LDC, raids, ranked).</p>
        </section>
    }

    const multi = accounts.length > 1
    const todos = account.todos ?? []
    const statuses = todos.map(todo => effectiveStatus(todo, now))
    const counts = { urgent: statuses.filter(value => value === 'urgent').length, todo: statuses.filter(value => value === 'todo').length, done: statuses.filter(value => value === 'done').length }
    const urgentOf = (item: Account) => (item.todos ?? []).filter(todo => effectiveStatus(todo, now) === 'urgent').length
    const go = (delta: number) => setSelectedId(accounts[(index + delta + accounts.length) % accounts.length].id)
    const update = (fn: (list: TodoItem[]) => TodoItem[]) => onUpdateTodos(account.id, fn)

    const setStatus = (id: string, status: TodoStatus) => update(list => list.map(todo => todo.id === id ? { ...todo, status, locked: true } : todo))
    const move = (id: string, direction: -1 | 1) => update(list => {
        const from = list.findIndex(todo => todo.id === id)
        const to = from + direction
        if (from < 0 || to < 0 || to >= list.length) return list
        return swapTodos(list, list[from].id, list[to].id)
    })
    const remove = (id: string) => update(list => list.filter(todo => todo.id !== id))
    const dropOn = (targetId: string) => {
        const source = dragId
        setDragId(null)
        setOverId(null)
        if (source && source !== targetId) update(list => swapTodos(list, source, targetId))
    }
    const addTodo = (event: FormEvent) => {
        event.preventDefault()
        const title = newTitle.trim()
        if (!title) return
        const deadline = newDeadline ? new Date(newDeadline).getTime() : null
        update(list => [...list, createCustomTodo(title, deadline !== null && Number.isFinite(deadline) ? deadline : null, newRepeat === 'daily' ? 'daily' : undefined)])
        setNewTitle('')
        setNewDeadline('')
        setNewRepeat('once')
    }
    const refresh = () => { clearTaskCache(); setRefreshKey(value => value + 1) }

    return <section className="td-page">
        <header className="stats-header td-header">
            <div><p className="eyebrow">À faire</p><h2>Todo list</h2></div>
            <button type="button" className="btn btn-small" onClick={refresh} disabled={loading} title="Actualiser la détection">
                <RefreshCw size={14} className={loading ? 'spin' : ''} />{loading ? 'Analyse…' : 'Actualiser'}
            </button>
        </header>

        <div className="td-switcher" style={accentStyle(index)}>
            {multi && <button type="button" className="icon-button" aria-label="Compte précédent" onClick={() => go(-1)}><ChevronLeft size={18} /></button>}
            <div className="td-account">
                <AccountAvatar account={account} />
                <span className="td-account-text">
                    <strong>{account.profile.name}</strong>
                    <small>{account.profile.tag} · {account.profile.clanName || 'Sans clan'}</small>
                </span>
                {multi && <span className="td-counter">{index + 1}/{accounts.length}</span>}
            </div>
            {multi && <button type="button" className="icon-button" aria-label="Compte suivant" onClick={() => go(1)}><ChevronRight size={18} /></button>}
        </div>

        {multi && <div className="td-tabs" role="tablist" aria-label="Choisir un compte">
            {accounts.map((item, itemIndex) => {
                const urgent = urgentOf(item)
                return <button key={item.id} type="button" role="tab" aria-selected={item.id === account.id} className={item.id === account.id ? 'on' : ''} style={accentStyle(itemIndex)} onClick={() => setSelectedId(item.id)} title={item.profile.name}>
                    <AccountAvatar account={item} small />
                    <span>{item.profile.name}</span>
                    {urgent > 0 && <i className="td-badge" aria-label={`${urgent} urgente(s)`}>{urgent}</i>}
                </button>
            })}
        </div>}

        <div className="td-summary">
            <span className="urgent"><Flame size={13} /> {counts.urgent} urgent{counts.urgent > 1 ? 'es' : 'e'}</span>
            <span className="todo"><Clock size={13} /> {counts.todo} à faire</span>
            <span className="done"><Check size={13} /> {counts.done} terminée{counts.done > 1 ? 's' : ''}</span>
        </div>
        {notice && <p className="helper-text">{notice}</p>}

        {todos.length === 0
            ? <p className="muted-empty">{loading ? 'Analyse du compte…' : 'Aucune guerre, raid ni ranked en cours sur ce compte. Ajoute ta propre tâche ci-dessous.'}</p>
            : <ul className="td-list">
                {todos.map((todo, todoIndex) => {
                    const status = statuses[todoIndex]
                    const remaining = todo.endsAt ? todo.endsAt - now : null
                    const timeLabel = status === 'done' ? 'Terminé'
                        : remaining === null ? ''
                            : remaining <= 0 ? 'Échéance dépassée'
                                : todo.repeat === 'daily' ? `Se réinitialise dans ${formatRemaining(todo.endsAt as number)}`
                                    : `Fin dans ${formatRemaining(todo.endsAt as number)}`
                    return <li key={todo.id}
                               className={`td-item s-${status} ${dragId === todo.id ? 'dragging' : ''} ${overId === todo.id && dragId !== todo.id ? 'over' : ''}`}
                               draggable
                               onDragStart={event => { setDragId(todo.id); event.dataTransfer.setData('text/plain', `todo:${todo.id}`); event.dataTransfer.effectAllowed = 'move' }}
                               onDragOver={event => { event.preventDefault(); if (dragId) setOverId(todo.id) }}
                               onDragLeave={() => setOverId(current => current === todo.id ? null : current)}
                               onDrop={event => { event.preventDefault(); dropOn(todo.id) }}
                               onDragEnd={() => { setDragId(null); setOverId(null) }}>
                        <span className="td-grip" aria-hidden="true"><GripVertical size={16} /></span>
                        <TaskIcon todo={todo} account={account} />
                        <div className="td-body">
                            <strong>{todo.title}</strong>
                            {todo.detail && <small>{todo.detail}</small>}
                            {todo.progress && <AttackProgress progress={status === 'done' && todo.progress.total !== null ? { done: todo.progress.total, total: todo.progress.total } : todo.progress} />}
                            {timeLabel && <span className="td-time">{timeLabel}</span>}
                        </div>
                        <div className="td-status" role="group" aria-label={`Statut de ${todo.title}`}>
                            {(['urgent', 'todo', 'done'] as TodoStatus[]).map(value => <button key={value} type="button" className={`${value} ${status === value ? 'on' : ''}`} aria-pressed={status === value} onClick={() => setStatus(todo.id, value)}>
                                {value === 'urgent' ? <Flame size={12} /> : value === 'todo' ? <Clock size={12} /> : <Check size={12} />}{STATUS_LABEL[value]}
                            </button>)}
                        </div>
                        <div className="td-actions">
                            <button type="button" className="icon-button" aria-label="Monter" disabled={todoIndex === 0} onClick={() => move(todo.id, -1)}><ChevronUp size={15} /></button>
                            <button type="button" className="icon-button" aria-label="Descendre" disabled={todoIndex === todos.length - 1} onClick={() => move(todo.id, 1)}><ChevronDown size={15} /></button>
                            {!todo.auto && <button type="button" className="icon-button danger-icon" aria-label="Supprimer la tâche" onClick={() => remove(todo.id)}><Trash2 size={15} /></button>}
                        </div>
                    </li>
                })}
            </ul>}

        <form className="td-add" onSubmit={addTodo}>
            <h3><ListChecks size={14} /> Ajouter une tâche</h3>
            <div className="td-add-row">
                <input value={newTitle} onChange={event => setNewTitle(event.target.value)} placeholder="Ex. : améliorer le mur, faire les défis…" maxLength={80} aria-label="Titre de la tâche" />
                <select className="st-select" value={newRepeat} onChange={event => setNewRepeat(event.target.value as 'once' | 'daily')} aria-label="Répétition">
                    <option value="once">Une seule fois</option>
                    <option value="daily">Tous les jours</option>
                </select>
                {newRepeat === 'once' && <input type="datetime-local" value={newDeadline} onChange={event => setNewDeadline(event.target.value)} aria-label="À faire avant (facultatif)" />}
                <button className="btn-primary btn-small" disabled={!newTitle.trim()}><Plus size={14} /> Ajouter</button>
            </div>
            <small className="td-hint">Glisse une tâche sur une autre (ou utilise les flèches) pour échanger leur place. Une tâche passe en urgent 12 h avant la fin (24 h pour le ranked). Une tâche quotidienne repasse « à faire » chaque jour à minuit.</small>
        </form>
    </section>
}