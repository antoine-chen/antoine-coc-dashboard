import { useEffect, useState } from 'react'
import { Swords, Trophy, Shield, Timer } from 'lucide-react'
import { formatRemaining } from '../utils/time'

type ActivityItem = Record<string, unknown>
type Props = { tag: string; clanTag?: string | null }
type WarSummary = { title: string; date: string; attacks: number; stars: number; result: string }
function timestamp(value: unknown): number | null { if (typeof value !== 'string') return null; const compact = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/); const parsed = Date.parse(compact ? `${compact[1]}-${compact[2]}-${compact[3]}T${compact[4]}:${compact[5]}:${compact[6]}Z` : value); return Number.isNaN(parsed) ? null : parsed }
function dateLabel(value: unknown) {
    if (typeof value !== 'string') return 'Date inconnue'
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) return value
    return parsed.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
}
function memberSummary(war: ActivityItem, playerTag: string, title: string): WarSummary | null {
    const clan = war.clan as { members?: ActivityItem[] } | undefined
    const opponent = war.opponent as { members?: ActivityItem[] } | undefined
    const members = [...(clan?.members ?? []), ...(opponent?.members ?? [])]
    const member = members.find(item => String(item.tag ?? '').replace(/^#/, '').toUpperCase() === playerTag.replace(/^#/, '').toUpperCase())
    if (!member) return null
    const attacks = Array.isArray(member.attacks) ? member.attacks as ActivityItem[] : []
    const stars = attacks.reduce((sum, attack) => sum + (typeof attack.stars === 'number' ? attack.stars : 0), 0)
    const opponentName = (war.opponent as { name?: string } | undefined)?.name ?? 'Guerre'
    return { title: `${title} · ${opponentName}`, date: dateLabel(war.endTime), attacks: attacks.length, stars, result: String(war.result ?? 'Terminée') }
}
export function ActivityPanel({ tag, clanTag }: Props) {
    const [battles, setBattles] = useState<ActivityItem[]>([])
    const [leagues, setLeagues] = useState<ActivityItem[]>([])
    const [regularWars, setRegularWars] = useState<WarSummary[]>([])
    const [warTimers, setWarTimers] = useState<{ regularEnd: number | null; leagueEnd: number | null }>({ regularEnd: null, leagueEnd: null })
    const [clock, setClock] = useState(Date.now())
    const [leagueWars, setLeagueWars] = useState<WarSummary[]>([])
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(true)
    useEffect(() => {
        const controller = new AbortController()
        const timer = window.setInterval(() => setClock(Date.now()), 1000)
        setLoading(true); setError('')
        const loadPlayer = async (type: string) => {
            const response = await fetch(`/api/player-activity?tag=${encodeURIComponent(tag)}&type=${type}`, { signal: controller.signal })
            const payload = await response.json() as { items?: ActivityItem[]; error?: string }
            if (!response.ok) throw new Error(payload.error || `Erreur ${response.status}`)
            return Array.isArray(payload.items) ? payload.items : []
        }
        const loadClan = async (type: string, clanOrWarTag: string) => {
            const response = await fetch(`/api/clan-activity?tag=${encodeURIComponent(clanOrWarTag)}&type=${type}`, { signal: controller.signal })
            const payload = await response.json() as ActivityItem & { items?: ActivityItem[]; error?: string; rounds?: ActivityItem[] }
            if (!response.ok) throw new Error(payload.error || `Erreur ${response.status}`)
            return payload
        }
        Promise.allSettled([loadPlayer('battlelog'), loadPlayer('leaguehistory')]).then(results => {
            if (controller.signal.aborted) return
            if (results[0].status === 'fulfilled') setBattles(results[0].value.slice(0, 5))
            if (results[1].status === 'fulfilled') setLeagues(results[1].value.slice(0, 5))
            if (results.some(result => result.status === 'rejected')) setError('Une partie de l’historique joueur est indisponible.')
        }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
        if (clanTag) {
            Promise.allSettled([loadClan('warlog', clanTag), loadClan('leaguegroup', clanTag), loadClan('currentwar', clanTag)]).then(async results => {
                if (controller.signal.aborted) return
                if (results[0].status === 'fulfilled') {
                    const items = Array.isArray(results[0].value.items) ? results[0].value.items : []
                    setRegularWars(items.map(item => memberSummary(item, tag, 'GDC')).filter((item): item is WarSummary => Boolean(item)).slice(0, 5))
                }
                let activeLeagueWar: ActivityItem | undefined
                if (results[1].status === 'fulfilled') {
                    const rounds = Array.isArray(results[1].value.rounds) ? results[1].value.rounds : []
                    const warTags = rounds.flatMap(round => Array.isArray(round.warTags) ? round.warTags : []).filter((warTag): warTag is string => typeof warTag === 'string' && warTag !== '#0').slice(-7)
                    const wars = await Promise.allSettled(warTags.map(warTag => loadClan('leaguewar', warTag)))
                    if (controller.signal.aborted) return
                    const leagueResults = wars.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])
                    setLeagueWars(leagueResults.map(war => memberSummary(war, tag, 'LDC')).filter((item): item is WarSummary => Boolean(item)).slice(0, 7))
                    activeLeagueWar = leagueResults.find(war => war.state === 'inWar')
                }
                const activeRegularWar = results[2].status === 'fulfilled' && results[2].value.state === 'inWar' ? results[2].value : null
                setWarTimers({ regularEnd: timestamp(activeRegularWar?.endTime), leagueEnd: timestamp(activeLeagueWar?.endTime) })
            })
        }
        return () => { controller.abort(); window.clearInterval(timer) }
    }, [tag, clanTag])
    const renderWars = (items: WarSummary[]) => items.length ? items.map((item, index) => <div className="activity-data-row" key={`${item.title}-${index}`}><div><strong>{item.title}</strong><small>{item.date} · {item.result}</small></div><span>{item.attacks} attaque(s) · {item.stars}★</span></div>) : <p>Aucune attaque trouvée ou journal privé.</p>
    return <div className="activity-panel-wrap">
        <div className="automatic-war-timers">{warTimers.regularEnd && warTimers.regularEnd > clock && <div><Timer size={15}/><span>GDC</span><strong>{formatRemaining(warTimers.regularEnd)}</strong></div>}{warTimers.leagueEnd && warTimers.leagueEnd > clock && <div><Timer size={15}/><span>LDC</span><strong>{formatRemaining(warTimers.leagueEnd)}</strong></div>}{!warTimers.regularEnd && !warTimers.leagueEnd && <p>{clanTag ? 'Aucune GDC ou LDC en cours détectée par l’API.' : 'Ajoute un TAG de clan pour activer les minuteurs automatiques.'}</p>}</div>
        <div className="activity-data-grid">
            <div className="activity-data-card"><h4><Trophy size={15}/> Historique ranked</h4>{loading ? <p>Chargement…</p> : leagues.length ? leagues.map((item, index) => { const league = item.league as { name?: string } | undefined; return <div className="activity-data-row" key={index}><strong>{league?.name || 'Ligue'}</strong><span>{String(item.seasonId ?? '')}</span></div> }) : <p>{error || 'Aucun historique de ligue disponible.'}</p>}</div>
            <div className="activity-data-card"><h4><Swords size={15}/> Dernières attaques et défenses</h4>{loading ? <p>Chargement…</p> : battles.length ? battles.map((item, index) => { const battle = item.battle as Record<string, unknown> | undefined; const type = String(item.type ?? 'Combat'); const stars = typeof battle?.stars === 'number' ? battle.stars : null; const percent = typeof battle?.destructionPercentage === 'number' ? `${battle.destructionPercentage}%` : '—'; return <div className="activity-data-row" key={index}><div><strong>{type === 'attack' ? 'Attaque' : type === 'defense' ? 'Défense' : type}</strong><small>{dateLabel(item.battleTime)}</small></div><span>{stars === null ? '' : `${stars}★ · `}{percent}</span></div> }) : <p>{error || 'Aucun combat récent disponible.'}</p>}</div>
            <div className="activity-data-card"><h4><Shield size={15}/> Attaques en GDC</h4>{clanTag ? renderWars(regularWars) : <p>Le joueur n’est pas actuellement dans un clan accessible via l’API.</p>}</div>
            <div className="activity-data-card"><h4><Swords size={15}/> Attaques en LDC</h4>{clanTag ? renderWars(leagueWars) : <p>Le TAG du clan est nécessaire pour récupérer les guerres de ligue.</p>}</div>
        </div>
    </div>
}
