import { useEffect, useMemo, useState } from 'react'
import { Timer } from 'lucide-react'
import { formatRemaining } from '../utils/time'

type Item = Record<string, unknown>
type Props = { tag: string; clanTag?: string | null }
type WarStats = { attacks: number; triples: number }
function timestamp(value: unknown): number | null {
    if (typeof value !== 'string') return null
    const compact = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/)
    const parsed = Date.parse(compact ? `${compact[1]}-${compact[2]}-${compact[3]}T${compact[4]}:${compact[5]}:${compact[6]}Z` : value)
    return Number.isNaN(parsed) ? null : parsed
}
function addMemberStats(war: Item, tag: string, totals: WarStats) {
    const normalized = tag.replace(/^#/, '').toUpperCase()
    const clans = [war.clan, war.opponent] as Array<{ members?: Item[] } | undefined>
    const member = clans.flatMap(clan => clan?.members ?? []).find(item => String(item.tag ?? '').replace(/^#/, '').toUpperCase() === normalized)
    const attacks = Array.isArray(member?.attacks) ? member.attacks as Item[] : []
    for (const attack of attacks) {
        totals.attacks += 1
        if (attack.stars === 3) totals.triples += 1
    }
}

export function ActivityPanel({ tag, clanTag }: Props) {
    const [clock, setClock] = useState(Date.now())
    const [timers, setTimers] = useState<{ regular: number | null; league: number | null }>({ regular: null, league: null })
    const [regular, setRegular] = useState<WarStats>({ attacks: 0, triples: 0 })
    const [league, setLeague] = useState<WarStats>({ attacks: 0, triples: 0 })
    const [loading, setLoading] = useState(true)
    const [notice, setNotice] = useState('')

    useEffect(() => {
        const interval = window.setInterval(() => setClock(Date.now()), 1000)
        const controller = new AbortController()
        const load = async (type: string, target = clanTag || '') => {
            const response = await fetch(`/api/clan-activity?tag=${encodeURIComponent(target)}&type=${type}`, { signal: controller.signal })
            const body = await response.json() as Item & { items?: Item[]; rounds?: Item[]; error?: string }
            if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`)
            return body
        }
        if (!clanTag) { setLoading(false); setNotice('Ajoute un TAG de clan pour afficher les guerres et les statistiques.'); return () => { controller.abort(); window.clearInterval(interval) } }
        setLoading(true); setNotice('')
        Promise.allSettled([load('leaguegroup'), load('currentwar')]).then(async results => {
            if (controller.signal.aborted) return
            const gdc: WarStats = { attacks: 0, triples: 0 }
            const ldc: WarStats = { attacks: 0, triples: 0 }
            const currentWarResult = results[1]
            const currentWar = currentWarResult.status === 'fulfilled' ? currentWarResult.value : null
            // Contrairement au warlog (résultats globaux uniquement), currentwar expose les attaques par joueur.
            if (currentWar && (currentWar.state === 'inWar' || currentWar.state === 'warEnded')) addMemberStats(currentWar, tag, gdc)
            const leagueGroup = results[0].status === 'fulfilled' ? results[0].value : null
            const rounds = Array.isArray(leagueGroup?.rounds) ? leagueGroup.rounds : []
            const warTags = [...new Set(rounds.flatMap(round => Array.isArray(round.warTags) ? round.warTags : []).filter((value): value is string => typeof value === 'string' && value !== '#0'))]
            const leagueWars = await Promise.allSettled(warTags.map(warTag => load('leaguewar', warTag)))
            if (controller.signal.aborted) return
            const leagueResults = leagueWars.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])
            leagueResults.forEach(war => addMemberStats(war, tag, ldc))
            const currentRegular = currentWar && currentWar.state === 'inWar' ? timestamp(currentWar.endTime) : null
            const currentLeague = leagueResults.find(war => war.state === 'inWar')
            setTimers({ regular: currentRegular, league: timestamp(currentLeague?.endTime) })
            setRegular(gdc); setLeague(ldc)
            if (results.some(result => result.status === 'rejected') || leagueWars.some(result => result.status === 'rejected')) setNotice('Certaines données sont privées ou indisponibles.')
        }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
        return () => { controller.abort(); window.clearInterval(interval) }
    }, [tag, clanTag])

    const timerItems = useMemo(() => {
        const items: Array<{ label: 'GDC' | 'LDC'; end: number }> = []
        if (timers.regular !== null && timers.regular > clock) items.push({ label: 'GDC', end: timers.regular })
        if (timers.league !== null && timers.league > clock) items.push({ label: 'LDC', end: timers.league })
        return items
    }, [timers, clock])
    const rate = (stats: WarStats) => stats.attacks ? `${Math.round(stats.triples / stats.attacks * 100)} %` : '—'
    return <div className="profile-war-stats">
        <div className="profile-war-timers">{timerItems.length ? timerItems.map(({ label, end }) => <div className="profile-war-timer" key={label}><img src={label === 'GDC' ? '/images/gdc.webp' : '/images/ldc.webp'} alt=""/><span>{label}</span><strong>{formatRemaining(end)}</strong></div>) : <div className="profile-war-timer muted"><Timer size={14}/><span>{loading ? 'Guerres' : 'Aucune guerre en cours'}</span></div>}</div>
        <div className="profile-war-rates"><div><span><img src="/images/gdc.webp" alt=""/> GDC · attaques 3★</span><strong>{loading ? '…' : rate(regular)}</strong><small>{regular.attacks} attaque(s) accessibles</small></div><div><span><img src="/images/ldc.webp" alt=""/> LDC · attaques 3★</span><strong>{loading ? '…' : rate(league)}</strong><small>{league.attacks} attaque(s) accessibles</small></div></div>
        <small className="profile-war-note">{notice ? `${notice} ` : ''}Taux de 3★ calculé sur les attaques individuelles accessibles. L’API ne fournit pas les attaques des anciennes GDC via le journal de guerre ; les données historiques doivent être enregistrées au fil des guerres.</small>
    </div>
}
