import { useEffect, useMemo, useState } from 'react'
import { Timer } from 'lucide-react'
import { formatRemaining } from '../utils/time'

type Item = Record<string, unknown>
type Props = { tag: string; clanTag?: string | null }
type WarStats = { played: number; wins: number; draws: number; attacks: number; successfulAttacks: number; triples: number }
type WarResponse = Item & { items?: Item[]; error?: string }

function timestamp(value: unknown): number | null {
    if (typeof value !== 'string') return null
    const compact = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/)
    const parsed = Date.parse(compact ? `${compact[1]}-${compact[2]}-${compact[3]}T${compact[4]}:${compact[5]}:${compact[6]}Z` : value)
    return Number.isNaN(parsed) ? null : parsed
}

function summarizeWars(items: Item[]): WarStats {
    const result: WarStats = { played: 0, wins: 0, draws: 0, attacks: 0, successfulAttacks: 0, triples: 0 }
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
        for (const attack of attacks) {
            result.attacks += 1
            if (typeof attack.stars === 'number' && attack.stars > 0) result.successfulAttacks += 1
            if (attack.stars === 3) result.triples += 1
        }
    }
    return result
}

function percentage(value: number, total: number): string {
    return total > 0 ? `${Math.round(value / total * 100)} %` : '—'
}

export function ActivityPanel({ tag, clanTag }: Props) {
    const [clock, setClock] = useState(Date.now())
    const [timers, setTimers] = useState<{ regular: number | null; league: number | null }>({ regular: null, league: null })
    const [regular, setRegular] = useState<WarStats>({ played: 0, wins: 0, draws: 0, attacks: 0, successfulAttacks: 0, triples: 0 })
    const [league, setLeague] = useState<WarStats>({ played: 0, wins: 0, draws: 0, attacks: 0, successfulAttacks: 0, triples: 0 })
    const [loading, setLoading] = useState(true)
    const [notice, setNotice] = useState('')

    useEffect(() => {
        const interval = window.setInterval(() => setClock(Date.now()), 1000)
        const controller = new AbortController()
        const loadClan = async (type: string, target = clanTag || '') => {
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

        if (!clanTag) {
            setLoading(false)
            setNotice('Ajoute un TAG de clan pour afficher les minuteurs de guerre.')
            Promise.allSettled([loadPlayerStats('random'), loadPlayerStats('cwl')]).then(results => {
                if (controller.signal.aborted) return
                if (results[0].status === 'fulfilled') setRegular(summarizeWars(results[0].value))
                if (results[1].status === 'fulfilled') setLeague(summarizeWars(results[1].value))
                if (results.some(result => result.status === 'rejected')) setNotice('Les statistiques historiques sont momentanément indisponibles.')
            })
            return () => { controller.abort(); window.clearInterval(interval) }
        }

        setLoading(true)
        setNotice('')
        Promise.allSettled([
            loadClan('leaguegroup'),
            loadClan('currentwar'),
            loadPlayerStats('random'),
            loadPlayerStats('cwl'),
        ]).then(async results => {
            if (controller.signal.aborted) return
            const leagueGroup = results[0].status === 'fulfilled' ? results[0].value : null
            const currentWar = results[1].status === 'fulfilled' ? results[1].value : null
            const currentRegular = currentWar && currentWar.state === 'inWar' ? timestamp(currentWar.endTime) : null
            let currentLeagueEnd: number | null = null
            const rounds = Array.isArray(leagueGroup?.rounds) ? leagueGroup.rounds as Item[] : []
            const warTags = [...new Set(rounds.flatMap(round => Array.isArray(round.warTags) ? round.warTags : []).filter((value): value is string => typeof value === 'string' && value !== '#0'))]
            if (warTags.length) {
                const leagueWars = await Promise.allSettled(warTags.map(warTag => loadClan('leaguewar', warTag)))
                const activeLeagueWar = leagueWars.find(result => result.status === 'fulfilled' && result.value.state === 'inWar')
                if (activeLeagueWar?.status === 'fulfilled') currentLeagueEnd = timestamp(activeLeagueWar.value.endTime)
                if (leagueWars.some(result => result.status === 'rejected')) setNotice('Certains minuteurs LDC sont indisponibles.')
            }
            if (controller.signal.aborted) return
            setTimers({ regular: currentRegular, league: currentLeagueEnd })
            if (results[2].status === 'fulfilled') setRegular(summarizeWars(results[2].value))
            else setNotice('Statistiques GDC indisponibles. Réessaie plus tard.')
            if (results[3].status === 'fulfilled') setLeague(summarizeWars(results[3].value))
            else setNotice(previous => previous ? `${previous} Statistiques LDC indisponibles.` : 'Statistiques LDC indisponibles. Réessaie plus tard.')
            if (results[0].status === 'rejected' || results[1].status === 'rejected') {
                setNotice(previous => previous ? `${previous} Certains minuteurs sont indisponibles.` : 'Certains minuteurs sont indisponibles.')
            }
        }).finally(() => { if (!controller.signal.aborted) setLoading(false) })

        return () => { controller.abort(); window.clearInterval(interval) }
    }, [tag, clanTag])

    const timerItems = useMemo(() => {
        const items: Array<{ label: 'GDC' | 'LDC'; end: number }> = []
        if (timers.regular !== null && timers.regular > clock) items.push({ label: 'GDC', end: timers.regular })
        if (timers.league !== null && timers.league > clock) items.push({ label: 'LDC', end: timers.league })
        return items
    }, [timers, clock])

    const renderStats = (label: 'GDC' | 'LDC', stats: WarStats, image: string) => <div className="profile-war-rate" key={label}>
        <span><img src={image} alt=""/> {label} · winrate des attaques</span>
        <strong>{loading ? '…' : percentage(stats.successfulAttacks, stats.attacks)}</strong>
        <small>{stats.successfulAttacks}/{stats.attacks} attaques réussies (au moins 1★) · {percentage(stats.triples, stats.attacks)} à 3★</small>
        <small className="profile-war-record">Winrate des guerres : <b>{loading ? '…' : percentage(stats.wins, stats.played)}</b> · {stats.wins} victoire(s), {stats.draws} nul(s), {stats.played} guerre(s)</small>
    </div>

    return <div className="profile-war-stats">
        <div className="profile-war-timers">{timerItems.length ? timerItems.map(({ label, end }) => <div className="profile-war-timer" key={label}><img src={label === 'GDC' ? '/images/gdc.webp' : '/images/ldc.webp'} alt=""/><span>{label}</span><strong>{formatRemaining(end)}</strong></div>) : <div className="profile-war-timer muted"><Timer size={14}/><span>{loading ? 'Guerres' : 'Aucune guerre en cours'}</span></div>}</div>
        <div className="profile-war-rates">{renderStats('GDC', regular, '/images/gdc.webp')}{renderStats('LDC', league, '/images/ldc.webp')}</div>
        <small className="profile-war-note">{notice ? `${notice} ` : ''}Période : 6 derniers mois. Statistiques historiques fournies par ClashKing (service communautaire alimenté par l’observation de l’API officielle) ; elles peuvent être incomplètes si certaines guerres n’ont pas été archivées.</small>
    </div>
}
