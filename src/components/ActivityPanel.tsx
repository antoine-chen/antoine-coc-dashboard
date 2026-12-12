import { memo, useEffect, useMemo, useState } from 'react'
import { Timer } from 'lucide-react'
import { formatAttackDuration, formatRemaining } from '../utils/time'

type Item = Record<string, unknown>
type Props = { tag: string; clanTag?: string | null; regularClanTag?: string | null; leagueClanTag?: string | null; mode?: 'all' | 'timers' }
type WarStats = { played: number; wins: number; draws: number; defeats: number; attacks: number; successfulAttacks: number; triples: number; wars: Item[] }
const emptyStats = (): WarStats => ({ played: 0, wins: 0, draws: 0, defeats: 0, attacks: 0, successfulAttacks: 0, triples: 0, wars: [] })
type WarResponse = Item & { items?: Item[]; error?: string }
type AttackStatus = 'done' | 'remaining' | 'unknown'

function timestamp(value: unknown): number | null {
    if (typeof value !== 'string') return null
    const compact = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/)
    const parsed = Date.parse(compact ? `${compact[1]}-${compact[2]}-${compact[3]}T${compact[4]}:${compact[5]}:${compact[6]}Z` : value)
    return Number.isNaN(parsed) ? null : parsed
}

function summarizeWars(items: Item[]): WarStats {
    const result = emptyStats()
    for (const war of items) {
        const clan = war.clan as Item | undefined
        const opponent = war.opponent as Item | undefined
        const attacks = Array.isArray(war.attacks) ? war.attacks as Item[] : []
        // L'endpoint ClashKing est filtré par joueur : chaque entrée correspond à une guerre de ce joueur.
        if (attacks.length === 0) continue
        result.played += 1
        const clanStars = typeof clan?.stars === 'number' ? clan.stars : null
        const opponentStars = typeof opponent?.stars === 'number' ? opponent.stars : null
        if (clanStars !== null && opponentStars !== null) {
            if (clanStars > opponentStars) result.wins += 1
            else if (clanStars === opponentStars) result.draws += 1
        }
        result.wars.push(war)
        for (const attack of attacks) {
            result.attacks += 1
            if (typeof attack.stars === 'number' && attack.stars > 0) result.successfulAttacks += 1
            if (attack.stars === 3) result.triples += 1
        }
    }
    result.defeats = Math.max(0, result.played - result.wins - result.draws)
    result.wars.sort((a, b) => (timestamp(b.endTime) ?? 0) - (timestamp(a.endTime) ?? 0))
    return result
}

function percentage(value: number, total: number): string {
    return total > 0 ? `${Math.round(value / total * 100)} %` : '—'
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
    // Si le joueur ou ses attaques ne sont pas présents dans la réponse, on reste rouge par prudence.
    if (!member) return 'remaining'
    let attacks = Array.isArray(member.attacks) ? member.attacks.length : 0

    // Certaines réponses/proxys exposent aussi les attaques au niveau de la guerre.
    // On ne compte alors que celles dont l'attaquant correspond exactement à ce compte.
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
    const [regular, setRegular] = useState<WarStats>(emptyStats)
    const [league, setLeague] = useState<WarStats>(emptyStats)
    const [expanded, setExpanded] = useState<'GDC' | 'LDC' | null>(null)
    const [loading, setLoading] = useState(true)
    const [notice, setNotice] = useState('')
    const [raidStatus, setRaidStatus] = useState<{ attacks: number; total: number } | null>(null)
    const [refreshKey, setRefreshKey] = useState(0)

    useEffect(() => {
        const refresh = window.setInterval(() => setRefreshKey(value => value + 1), 5 * 60_000)
        return () => window.clearInterval(refresh)
    }, [])

    useEffect(() => {
        // Les minuteurs sont affichés à la minute : éviter un rendu par seconde.
        const updateClock = () => {
            if (document.visibilityState === 'visible') setClock(Date.now())
        }
        const interval = window.setInterval(updateClock, 30_000)
        document.addEventListener('visibilitychange', updateClock)
        const controller = new AbortController()
        const loadClan = async (type: string, target: string) => {
            const response = await fetch(`/api/clan-activity?tag=${encodeURIComponent(target)}&type=${type}`, { signal: controller.signal })
            const body = await response.json() as WarResponse
            if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`)
            return body
        }
        const loadPlayerStats = async (type: 'random' | 'cwl') => {
            const response = await fetch(`/api/player-war-stats?tag=${encodeURIComponent(tag)}&type=${type}`, { signal: controller.signal })
            const body = await response.json() as WarResponse
            if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`)
            return Array.isArray(body.items) ? body.items : []
        }

        const regularTag = (regularClanTag ?? clanTag ?? '').trim()
        const leagueTag = (leagueClanTag ?? clanTag ?? '').trim()
        setLoading(true)
        setNotice('')
        setTimers({ regular: null, league: null })
        setAttackStatus({ regular: 'unknown', league: 'unknown' })

        Promise.allSettled([
            regularTag ? loadClan('currentwar', regularTag) : Promise.resolve(null),
            leagueTag ? loadClan('leaguegroup', leagueTag) : Promise.resolve(null),
            mode === 'all' ? loadPlayerStats('random') : Promise.resolve([]),
            mode === 'all' ? loadPlayerStats('cwl') : Promise.resolve([]),
            mode === 'all' && regularTag ? loadClan('capitalraids', regularTag) : Promise.resolve(null),
        ]).then(async results => {
            if (controller.signal.aborted) return
            const currentWar = results[0].status === 'fulfilled' ? results[0].value as WarResponse | null : null
            const leagueGroup = results[1].status === 'fulfilled' ? results[1].value as WarResponse | null : null
            const raidResponse = results[4].status === 'fulfilled' ? results[4].value as WarResponse | null : null
            const raidSeason = Array.isArray(raidResponse?.items) ? raidResponse!.items![0] as Item : null
            const raidStart = raidSeason ? timestamp(raidSeason.startTime) : null
            const raidEnd = raidSeason ? timestamp(raidSeason.endTime) : null
            const raidMembers = Array.isArray(raidSeason?.members) ? raidSeason!.members as Item[] : []
            const raidMember = raidMembers.find(member => normalizePlayerTag(member.tag) === normalizePlayerTag(tag))
            const today = new Date()
            const raidDay = today.getDay()
            if (raidSeason?.state === 'ongoing' && raidStart && raidEnd && Date.now() >= raidStart && Date.now() <= raidEnd && [5, 6, 0].includes(raidDay) && raidMember) {
                const attacks = typeof raidMember.attacks === 'number' ? raidMember.attacks : 0
                const total = (typeof raidMember.attackLimit === 'number' ? raidMember.attackLimit : 0) + (typeof raidMember.bonusAttackLimit === 'number' ? raidMember.bonusAttackLimit : 0)
                setRaidStatus({ attacks, total })
            } else setRaidStatus(null)
            const currentRegular = currentWar?.state === 'inWar' ? timestamp(currentWar.endTime) : null
            let currentLeagueEnd: number | null = null
            let activeLeagueWar: Item | null = null
            const rounds = Array.isArray(leagueGroup?.rounds) ? leagueGroup.rounds as Item[] : []
            const warTags = [...new Set(rounds.flatMap(round => Array.isArray(round.warTags) ? round.warTags : []).filter((value): value is string => typeof value === 'string' && value !== '#0'))]
            if (leagueTag && warTags.length) {
                const leagueWars = await Promise.allSettled(warTags.map(warTag => loadClan('leaguewar', warTag)))
                // Priorité à la guerre en cours qui contient réellement le joueur de ce compte.
                // Cela évite de lire les attaques d'une autre guerre/équipe si plusieurs réponses sont actives.
                const activeResult = leagueWars.find(result =>
                    result.status === 'fulfilled' && result.value.state === 'inWar' && findPlayerMember(result.value, tag)
                ) ?? leagueWars.find(result => result.status === 'fulfilled' && result.value.state === 'inWar')
                if (activeResult?.status === 'fulfilled') {
                    activeLeagueWar = activeResult.value
                    currentLeagueEnd = timestamp(activeLeagueWar.endTime)
                } else if (leagueWars.every(result => result.status === 'rejected')) {
                    setNotice('Le minuteur LDC est indisponible pour le moment.')
                }
            }
            if (controller.signal.aborted) return
            setTimers({ regular: currentRegular, league: currentLeagueEnd })
            setAttackStatus({
                regular: playerAttackStatus(currentWar, tag, 2),
                league: playerAttackStatus(activeLeagueWar, tag, 1),
            })
            if (results[2].status === 'fulfilled') setRegular(summarizeWars(results[2].value))
            else setNotice(previous => previous ? `${previous} Statistiques GDC indisponibles.` : 'Statistiques GDC indisponibles. Réessaie plus tard.')
            if (results[3].status === 'fulfilled') setLeague(summarizeWars(results[3].value))
            else setNotice(previous => previous ? `${previous} Statistiques LDC indisponibles.` : 'Statistiques LDC indisponibles. Réessaie plus tard.')
            if ((regularTag && results[0].status === 'rejected') || (leagueTag && results[1].status === 'rejected')) {
                setNotice(previous => previous ? `${previous} Certains minuteurs sont indisponibles.` : 'Certains minuteurs sont indisponibles.')
            }
        }).finally(() => { if (!controller.signal.aborted) setLoading(false) })

        return () => {
            controller.abort()
            window.clearInterval(interval)
            document.removeEventListener('visibilitychange', updateClock)
        }
    }, [tag, regularClanTag, leagueClanTag, refreshKey, mode])

    useEffect(() => {
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || localStorage.getItem('coc-notifications-enabled') !== 'true') return
        const sent = JSON.parse(localStorage.getItem('coc-war-notification-sent') || '{}') as Record<string, boolean>
        const checks: Array<{ label: 'GDC' | 'LDC'; end: number | null; status: AttackStatus }> = [
            { label: 'GDC', end: timers.regular, status: attackStatus.regular },
            { label: 'LDC', end: timers.league, status: attackStatus.league },
        ]
        for (const item of checks) {
            if (!item.end || item.status !== 'remaining' || item.end <= clock) continue
            for (const hours of [2, 1]) {
                const key = `${tag}:${item.label}:${item.end}:${hours}h`
                if (item.end - clock <= hours * 3600000 && item.end - clock > (hours - 1) * 3600000 && !sent[key]) {
                    new Notification(`${item.label} : attaques restantes`, { body: `Il reste des attaques à effectuer. Fin dans moins de ${hours} h.` })
                    sent[key] = true
                }
            }
        }
        localStorage.setItem('coc-war-notification-sent', JSON.stringify(sent))
    }, [clock, timers.regular, timers.league, attackStatus.regular, attackStatus.league, tag])

    const timerItems = useMemo(() => {
        const items: Array<{ label: 'GDC' | 'LDC'; end: number }> = []
        if (timers.regular !== null && timers.regular > clock) items.push({ label: 'GDC', end: timers.regular })
        if (timers.league !== null && timers.league > clock) items.push({ label: 'LDC', end: timers.league })
        return items
    }, [timers, clock])

    const renderStats = (label: 'GDC' | 'LDC', stats: WarStats, image: string) => {
        const isExpanded = expanded === label
        return <div className="profile-war-rate" key={label}>
            <button
                type="button"
                className="profile-war-rate-toggle"
                aria-expanded={isExpanded}
                onClick={event => {
                    // Un seul panneau de détail peut être ouvert à la fois.
                    // Recliquer sur le même bouton ferme le panneau ; cliquer sur l'autre
                    // remplace immédiatement le détail affiché.
                    event.preventDefault()
                    event.stopPropagation()
                    setExpanded(isExpanded ? null : label)
                }}
            >
                <span><img src={image} alt=""/> {label} · taux de 3★ du joueur</span>
                <strong>{loading ? '…' : percentage(stats.triples, stats.attacks)}</strong>
                <small>{stats.triples}/{stats.attacks} attaques à 3★</small>
                <small className="profile-war-record">
                    Winrate des guerres : <b>{loading ? '…' : percentage(stats.wins, stats.played)}</b>
                    {' · '}{stats.wins} victoire(s), {stats.draws} nul(s), {stats.defeats} défaite(s)
                </small>
                <small className="profile-war-expand-hint">{isExpanded ? 'Masquer le détail' : 'Cliquer pour voir les attaques'} {isExpanded ? '−' : '+'}</small>
            </button>
            <div className="profile-war-attack-list" hidden={!isExpanded}>
                {stats.wars.length === 0 ? <small>Aucune attaque détaillée disponible.</small> : stats.wars.slice(0, 10).map((war, warIndex) => {
                    const opponent = war.opponent as Item | undefined
                    const attacks = (Array.isArray(war.attacks) ? war.attacks as Item[] : []).slice().sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
                    const date = timestamp(war.endTime)
                    return <section className="profile-war-history-item" key={`${String(war.endTime ?? warIndex)}-${warIndex}`}>
                        <div className="profile-war-history-heading">
                            <b>vs {String(opponent?.name ?? 'Adversaire inconnu')}</b>
                            <span>{date ? new Date(date).toLocaleDateString('fr-FR') : 'Date inconnue'}</span>
                        </div>
                        {attacks.map((attack, attackIndex) => {
                            const target = attack.defender as Item | undefined
                            const stars = typeof attack.stars === 'number' ? attack.stars : null
                            const destruction = typeof attack.destructionPercentage === 'number' ? `${Math.round(attack.destructionPercentage)} %` : '—'
                            const duration = typeof attack.duration === 'number' ? formatAttackDuration(attack.duration) : null
                            const position = typeof target?.mapPosition === 'number' ? `#${target.mapPosition}` : typeof attack.order === 'number' ? `Attaque ${attack.order}` : `Attaque ${attackIndex + 1}`
                            return <div className="profile-war-attack-row" key={`${String(attack.order ?? attackIndex)}-${attackIndex}`}>
                                <span>{position}{target?.name ? ` · ${String(target.name)}` : ''}</span>
                                <b>{stars === null ? '—' : `${stars} ★`}</b>
                                <span>{destruction}</span>
                                {duration && <span>{duration}</span>}
                            </div>
                        })}
                        {attacks.length === 0 && <small>Aucune attaque enregistrée pour cette guerre.</small>}
                    </section>
                })}
            </div>
        </div>
    }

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
        {mode === 'all' && <><div className="profile-war-rates">{renderStats('GDC', regular, '/images/gdc.webp')}{renderStats('LDC', league, '/images/ldc.webp')}</div>
            <small className="profile-war-note">{notice ? `${notice} ` : ''}Période : 6 derniers mois. Détail limité aux 10 dernières guerres. Statistiques historiques fournies par ClashKing (service communautaire alimenté par l’observation de l’API officielle) ; elles peuvent être incomplètes si certaines guerres n’ont pas été archivées.</small></>}
    </div>
}

// Les panneaux sont coûteux (données de guerre et timers) : ne pas les
// rerendre quand seule l'horloge du dashboard ou un autre compte change.
export const ActivityPanel = memo(ActivityPanelComponent)
