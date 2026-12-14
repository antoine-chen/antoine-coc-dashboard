import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Timer } from 'lucide-react'
import { formatRemaining } from '../utils/time'

type Item = Record<string, unknown>
type Props = { tag: string; clanTag?: string | null; regularClanTag?: string | null; leagueClanTag?: string | null; mode?: 'all' | 'timers' }
type WarResponse = Item & { items?: Item[]; error?: string }
type AttackStatus = 'done' | 'remaining' | 'unknown'

const SENT_KEY = 'coc-war-notification-sent'
const SENT_TTL = 7 * 24 * 3600_000

/** localStorage peut lever une exception (navigation privée, stockage plein ou bloqué). */
function readStorage(key: string): string | null {
    try { return localStorage.getItem(key) } catch { return null }
}
function readSent(): Record<string, boolean> {
    try {
        const parsed = JSON.parse(readStorage(SENT_KEY) || '{}') as unknown
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, boolean> : {}
    } catch { return {} }
}
function writeSent(sent: Record<string, boolean>) {
    try { localStorage.setItem(SENT_KEY, JSON.stringify(sent)) } catch { /* stockage indisponible */ }
}

// Cache réseau partagé entre tous les comptes et panneaux : les mêmes appels (même clan, même guerre)
// ne sont émis qu'une fois. Évite de saturer les connexions du téléphone (6 max par domaine).
const responseCache = new Map<string, { expires: number; promise: Promise<WarResponse> }>()
function cachedFetch(url: string, ttl: number | ((body: WarResponse) => number)): Promise<WarResponse> {
    const now = Date.now()
    const hit = responseCache.get(url)
    if (hit && hit.expires > now) return hit.promise
    if (responseCache.size > 150) {
        for (const [key, value] of responseCache) if (value.expires <= now) responseCache.delete(key)
    }
    const entry = { expires: now + 60_000, promise: undefined as unknown as Promise<WarResponse> }
    entry.promise = fetch(url).then(async response => {
        const body = await response.json().catch(() => ({})) as WarResponse
        if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`)
        entry.expires = Date.now() + (typeof ttl === 'function' ? ttl(body) : ttl)
        return body
    }).catch(error => {
        if (responseCache.get(url) === entry) responseCache.delete(url)
        throw error
    })
    responseCache.set(url, entry)
    return entry.promise
}

function timestamp(value: unknown): number | null {
    if (typeof value !== 'string') return null
    const compact = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/)
    const parsed = Date.parse(compact ? `${compact[1]}-${compact[2]}-${compact[3]}T${compact[4]}:${compact[5]}:${compact[6]}Z` : value)
    return Number.isNaN(parsed) ? null : parsed
}

function normalizePlayerTag(value: unknown): string {
    return typeof value === 'string' ? value.replace(/[^A-Z0-9]/gi, '').toUpperCase() : ''
}

function findPlayerMember(war: Item | null, playerTag: string): Item | null {
    if (!war) return null
    const clan = war.clan as Item | undefined
    const opponent = war.opponent as Item | undefined
    const members = [
        ...(Array.isArray(clan?.members) ? clan.members as Item[] : []),
        ...(Array.isArray(opponent?.members) ? opponent.members as Item[] : []),
    ]
    const normalizedTag = normalizePlayerTag(playerTag)
    if (!normalizedTag) return null
    return members.find(member => normalizePlayerTag(member.tag) === normalizedTag) ?? null
}

function playerAttackStatus(war: Item | null, playerTag: string, attacksPerMember: 2 | 1): AttackStatus {
    if (!war || war.state !== 'inWar') return 'unknown'
    const member = findPlayerMember(war, playerTag)
    // Le statut est individuel : on ne compte jamais les attaques des autres membres.
    if (!member) return 'remaining'
    let attacks = Array.isArray(member.attacks) ? member.attacks.length : 0
    if (attacks === 0 && Array.isArray(war.attacks)) {
        const normalizedTag = normalizePlayerTag(playerTag)
        attacks = (war.attacks as Item[]).filter(attack => normalizePlayerTag(attack.attackerTag) === normalizedTag).length
    }
    return attacks >= attacksPerMember ? 'done' : 'remaining'
}

function ActivityPanelComponent({ tag, clanTag, regularClanTag, leagueClanTag, mode = 'all' }: Props) {
    const [clock, setClock] = useState(Date.now())
    const [timers, setTimers] = useState<{ regular: number | null; league: number | null }>({ regular: null, league: null })
    const [attackStatus, setAttackStatus] = useState<{ regular: AttackStatus; league: AttackStatus }>({ regular: 'unknown', league: 'unknown' })
    const [loading, setLoading] = useState(true)
    const [notice, setNotice] = useState('')
    const [raidStatus, setRaidStatus] = useState<{ attacks: number; total: number } | null>(null)
    const [refreshKey, setRefreshKey] = useState(0)
    const lastRefreshRef = useRef(Date.now())

    useEffect(() => {
        const bump = () => {
            lastRefreshRef.current = Date.now()
            setRefreshKey(value => value + 1)
        }

        // Plus aucun appel réseau en arrière-plan ; rafraîchissement au retour si les données ont plus de 5 min.
        const refresh = window.setInterval(() => {
            if (document.visibilityState === 'visible') bump()
        }, 5 * 60_000)

        const onVisible = () => {
            if (document.visibilityState === 'visible' && Date.now() - lastRefreshRef.current > 5 * 60_000) bump()
        }

        document.addEventListener('visibilitychange', onVisible)

        return () => {
            window.clearInterval(refresh)
            document.removeEventListener('visibilitychange', onVisible)
        }
    }, [])

    useEffect(() => {
        // Les minuteurs sont affichés à la minute : éviter un rendu par seconde.
        const updateClock = () => {
            if (document.visibilityState === 'visible') setClock(Date.now())
        }
        const interval = window.setInterval(updateClock, 30_000)
        document.addEventListener('visibilitychange', updateClock)
        const controller = new AbortController()
        const loadClan = (type: string, target: string) => cachedFetch(
            `/api/clan-activity?tag=${encodeURIComponent(target)}&type=${type}`,
            type === 'leaguewar'
                // Une guerre de ligue terminée ne change plus : cache long.
                ? body => body.state === 'warEnded' ? 6 * 3600_000 : 45_000
                : type === 'capitalraids' ? 120_000 : 45_000,
        )

        const regularTag = (regularClanTag ?? clanTag ?? '').trim()
        const leagueTag = (leagueClanTag ?? clanTag ?? '').trim()
        setLoading(true)
        setNotice('')
        setTimers({ regular: null, league: null })
        setAttackStatus({ regular: 'unknown', league: 'unknown' })

        Promise.allSettled([
            regularTag ? loadClan('currentwar', regularTag) : Promise.resolve(null),
            leagueTag ? loadClan('leaguegroup', leagueTag) : Promise.resolve(null),
            mode === 'all' && regularTag ? loadClan('capitalraids', regularTag) : Promise.resolve(null),
        ]).then(async results => {
            if (controller.signal.aborted) return
            const currentWar = results[0].status === 'fulfilled' ? results[0].value as WarResponse | null : null
            const leagueGroup = results[1].status === 'fulfilled' ? results[1].value as WarResponse | null : null
            const raidResponse = results[2].status === 'fulfilled' ? results[2].value as WarResponse | null : null
            const raidSeason = Array.isArray(raidResponse?.items) ? raidResponse!.items![0] as Item : null
            const raidStart = raidSeason ? timestamp(raidSeason.startTime) : null
            const raidEnd = raidSeason ? timestamp(raidSeason.endTime) : null
            const raidMembers = Array.isArray(raidSeason?.members) ? raidSeason!.members as Item[] : []
            const raidMember = raidMembers.find(member => normalizePlayerTag(member.tag) === normalizePlayerTag(tag))
            const raidDay = new Date().getDay()
            if (raidSeason?.state === 'ongoing' && raidStart && raidEnd && Date.now() >= raidStart && Date.now() <= raidEnd && [5, 6, 0].includes(raidDay) && raidMember) {
                const attacks = typeof raidMember.attacks === 'number' ? raidMember.attacks : 0
                const total = (typeof raidMember.attackLimit === 'number' ? raidMember.attackLimit : 0) + (typeof raidMember.bonusAttackLimit === 'number' ? raidMember.bonusAttackLimit : 0)
                setRaidStatus({ attacks, total })
            } else setRaidStatus(null)
            const currentRegular = currentWar?.state === 'inWar' ? timestamp(currentWar.endTime) : null
            let currentLeagueEnd: number | null = null
            let activeLeagueWar: Item | null = null
            const rounds = Array.isArray(leagueGroup?.rounds) ? leagueGroup.rounds as Item[] : []
            const roundTags = rounds
                .map(round => [...new Set((Array.isArray(round.warTags) ? round.warTags : []).filter((value): value is string => typeof value === 'string' && value !== '#0'))])
                .filter(tags => tags.length > 0)
            if (leagueTag && roundTags.length) {
                // On part de la manche la plus récente et on remonte jusqu'à trouver la guerre en cours.
                let attempted = 0
                let succeeded = 0
                for (let roundIndex = roundTags.length - 1; roundIndex >= 0; roundIndex--) {
                    const wars = await Promise.allSettled(roundTags[roundIndex].map(warTag => loadClan('leaguewar', warTag)))
                    if (controller.signal.aborted) return
                    attempted += wars.length
                    const fulfilled = wars
                        .filter((result): result is PromiseFulfilledResult<WarResponse> => result.status === 'fulfilled')
                        .map(result => result.value)
                    succeeded += fulfilled.length
                    const active = fulfilled.find(war => war.state === 'inWar' && findPlayerMember(war, tag)) ?? fulfilled.find(war => war.state === 'inWar')
                    if (active) {
                        activeLeagueWar = active
                        currentLeagueEnd = timestamp(active.endTime)
                        break
                    }
                    if (fulfilled.some(war => war.state === 'warEnded')) break
                }
                if (!activeLeagueWar && attempted > 0 && succeeded === 0) setNotice('Le minuteur LDC est indisponible pour le moment.')
            }
            if (controller.signal.aborted) return
            setTimers({ regular: currentRegular, league: currentLeagueEnd })
            setAttackStatus({
                regular: playerAttackStatus(currentWar, tag, 2),
                league: playerAttackStatus(activeLeagueWar, tag, 1),
            })
            if ((regularTag && results[0].status === 'rejected') || (leagueTag && results[1].status === 'rejected')) {
                setNotice(previous => previous ? `${previous} Certains minuteurs sont indisponibles.` : 'Certains minuteurs sont indisponibles.')
            }
        }).finally(() => { if (!controller.signal.aborted) setLoading(false) })

        return () => {
            controller.abort()
            window.clearInterval(interval)
            document.removeEventListener('visibilitychange', updateClock)
        }
    }, [tag, regularClanTag, leagueClanTag, clanTag, refreshKey, mode])

    useEffect(() => {
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || readStorage('coc-notifications-enabled') !== 'true') return
        const sent = readSent()
        let changed = false
        // Purge des anciennes entrées (clé : tag:label:fin:Xh) pour que l'objet ne grossisse pas indéfiniment.
        for (const key of Object.keys(sent)) {
            const end = Number(key.split(':')[2])
            if (Number.isFinite(end) && end < clock - SENT_TTL) { delete sent[key]; changed = true }
        }
        const checks: Array<{ label: 'GDC' | 'LDC'; end: number | null; status: AttackStatus }> = [
            { label: 'GDC', end: timers.regular, status: attackStatus.regular },
            { label: 'LDC', end: timers.league, status: attackStatus.league },
        ]
        for (const item of checks) {
            if (!item.end || item.status !== 'remaining' || item.end <= clock) continue
            for (const hours of [2, 1]) {
                const key = `${tag}:${item.label}:${item.end}:${hours}h`
                if (item.end - clock <= hours * 3600000 && item.end - clock > (hours - 1) * 3600000 && !sent[key]) {
                    // Le constructeur Notification peut lever une exception (ex. Chrome Android) : ne jamais planter le rendu.
                    try { new Notification(`${item.label} : attaques restantes`, { body: `Il reste des attaques à effectuer. Fin dans moins de ${hours} h.` }) } catch { /* ignoré */ }
                    sent[key] = true
                    changed = true
                }
            }
        }
        if (changed) writeSent(sent)
    }, [clock, timers.regular, timers.league, attackStatus.regular, attackStatus.league, tag])

    const timerItems = useMemo(() => {
        const items: Array<{ label: 'GDC' | 'LDC'; end: number }> = []
        if (timers.regular !== null && timers.regular > clock) items.push({ label: 'GDC', end: timers.regular })
        if (timers.league !== null && timers.league > clock) items.push({ label: 'LDC', end: timers.league })
        return items
    }, [timers, clock])

    return <div className={`profile-war-stats ${mode === 'timers' ? 'collapsed-account-timers' : ''}`}>
        <div className="profile-war-timers">{raidStatus && mode === 'all' && <div className={`profile-war-timer raid-weekend ${raidStatus.attacks >= raidStatus.total ? 'done' : 'remaining'}`}><span>Raids de clan</span><strong>{raidStatus.attacks}/{raidStatus.total}</strong><span className="profile-war-attack-status"><i aria-hidden="true"/>{raidStatus.attacks >= raidStatus.total ? 'Terminés' : 'Attaques à faire'}</span></div>}{timerItems.length ? timerItems.map(({ label, end }) => {
            const status = label === 'GDC' ? attackStatus.regular : attackStatus.league
            return <div className="profile-war-timer" key={label}>
                <img src={label === 'GDC' ? '/images/gdc.webp' : '/images/ldc.webp'} alt=""/>
                <span>{label}</span><strong>{formatRemaining(end)}</strong>
                <span className={`profile-war-attack-status ${status}`}>
                    <i aria-hidden="true" />{status === 'done' ? 'Attaques terminées' : status === 'remaining' ? 'Attaques restantes' : 'Attaques —'}
                </span>
            </div>
        }) : <div className="profile-war-timer muted"><Timer size={14}/><span>{loading ? 'Guerres' : 'Aucune guerre en cours'}</span></div>}</div>
        {mode === 'all' && notice && <small className="profile-war-note">{notice}</small>}
    </div>
}

// Les panneaux sont coûteux (données de guerre et timers) : ne pas les
// rerendre quand seule l'horloge du dashboard ou un autre compte change.
export const ActivityPanel = memo(ActivityPanelComponent)