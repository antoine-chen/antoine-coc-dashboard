import { useCallback, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Clock, Minus, Search, Shield, ShieldCheck, Star, Swords, TrendingDown, TrendingUp, Trophy, X } from 'lucide-react'
import type { PlayerProfile } from '../types'
import { normalizePlayerTag } from '../data/defaults'
import { fetchPlayerProfile } from '../services/supercell'
import { fetchPlayerWars, percentage, summarizeWars, timestamp, warResult } from '../services/warStats'
import type { Item, WarKind, WarStats } from '../services/warStats'
import { buildRankedHistory, fetchRankedHistory } from '../services/rankedHistory'
import type { RankMove, RankedSeason, RankedSummary } from '../services/rankedHistory'
import { useFavoritePlayers } from '../hooks/useFavoritePlayers'
import { formatAttackDuration } from '../utils/time'

type StatsMode = WarKind | 'ranked'

const MODES: { key: WarKind; label: string; image: string }[] = [
    { key: 'random', label: 'GDC', image: '/images/gdc.webp' },
    { key: 'cwl', label: 'LDC', image: '/images/ldc.webp' },
]
const PAGE_SIZE = 10
const RESULT_LABEL = { win: 'Victoire', draw: 'Nul', loss: 'Défaite' } as const
const MOVE_LABEL: Record<NonNullable<RankMove>, string> = { up: 'Montée', down: 'Descente', stay: 'Maintien' }

function townHallImage(level: number | null | undefined) {
    return level ? `https://assets.clashk.ing/buildings/home-village/town_hall/level_${level}.webp` : null
}

const fmt = (value: number | null) => value === null ? '—' : value.toLocaleString('fr-FR')

function MoveBadge({ move }: { move: RankMove }) {
    if (!move) return <span className="stats-rank-badge start">Début</span>
    const Icon = move === 'up' ? TrendingUp : move === 'down' ? TrendingDown : Minus
    return <span className={`stats-rank-badge ${move}`}><Icon size={12}/>{MOVE_LABEL[move]}</span>
}

function RankedCard({ season }: { season: RankedSeason }) {
    // Le total d'attaques vient des données de la saison (calculé dans rankedHistory.ts), jamais d'une valeur fixe.
    const attacks = season.attacks
    return <article className={`stats-rank-card ${season.move ?? 'start'}`}>
        <div className="stats-rank-icon">
            {season.iconUrl
                ? <img src={season.iconUrl} alt="" onError={event => { event.currentTarget.style.visibility = 'hidden' }}/>
                : <Trophy size={24} aria-hidden="true"/>}
        </div>
        <div className="stats-rank-main">
            <small>{season.label}</small>
            <strong>{season.tierName}</strong>
            <MoveBadge move={season.move}/>
        </div>
        <div className="stats-rank-metrics">
            <div title="Trophées de la saison"><span><Trophy size={11}/>Trophées</span><b>{fmt(season.trophies)}</b></div>
            <div title="Place dans le groupe"><span><ShieldCheck size={11}/>Place</span><b>{season.placement !== null ? `#${fmt(season.placement)}` : '—'}</b></div>
            <div title="Attaques gagnées / effectuées"><span><Swords size={11}/>Attaques</span><b>{attacks !== null ? `${fmt(season.attackWins ?? 0)}/${fmt(attacks)}` : '—'}</b></div>
        </div>
    </article>
}

export function StatsPage() {
    const { favorites, isFavorite, toggleFavorite, removeFavorite, updateFavorite } = useFavoritePlayers()
    const [query, setQuery] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [warning, setWarning] = useState('')
    const [profile, setProfile] = useState<PlayerProfile | null>(null)
    const [stats, setStats] = useState<Record<WarKind, WarStats | null>>({ random: null, cwl: null })
    const [ranked, setRanked] = useState<RankedSummary | null>(null)
    const [mode, setMode] = useState<StatsMode>('random') // GDC par défaut
    const [visible, setVisible] = useState(PAGE_SIZE)
    const requestRef = useRef(0)

    const run = useCallback(async (raw: string) => {
        const normalized = normalizePlayerTag(raw)
        if (!normalized) { setError('Saisis le TAG du joueur.'); return }
        const request = ++requestRef.current
        setLoading(true)
        setError('')
        setWarning('')
        try {
            const [player, gdc, ldc, rankedResult] = await Promise.allSettled([
                fetchPlayerProfile(normalized),
                fetchPlayerWars(normalized, 'random'),
                fetchPlayerWars(normalized, 'cwl'),
                fetchRankedHistory(normalized),
            ])
            if (request !== requestRef.current) return
            if (player.status === 'rejected') throw player.reason
            setProfile(player.value)
            updateFavorite(player.value)
            setStats({
                random: gdc.status === 'fulfilled' ? summarizeWars(gdc.value) : null,
                cwl: ldc.status === 'fulfilled' ? summarizeWars(ldc.value) : null,
            })
            setRanked(rankedResult.status === 'fulfilled' ? buildRankedHistory(rankedResult.value) : null)
            const missing = [
                gdc.status === 'rejected' ? 'GDC' : '',
                ldc.status === 'rejected' ? 'LDC' : '',
                rankedResult.status === 'rejected' ? 'Ranked' : '',
            ].filter(Boolean)
            if (missing.length) setWarning(`Statistiques ${missing.join(', ').replace(/, ([^,]*)$/, ' et $1')} indisponibles pour le moment.`)
            setMode('random')
            setVisible(PAGE_SIZE)
        } catch (caught) {
            if (request !== requestRef.current) return
            setProfile(null)
            setError(caught instanceof Error ? caught.message : 'Impossible de récupérer ce joueur.')
        } finally {
            if (request === requestRef.current) setLoading(false)
        }
    }, [updateFavorite])

    const submit = (event: FormEvent) => { event.preventDefault(); void run(query) }
    // Cliquer sur un favori revient à taper son TAG dans la barre de recherche.
    const openFavorite = (tag: string) => { setQuery(tag); void run(tag) }
    const selectMode = (next: StatsMode) => { setMode(next); setVisible(PAGE_SIZE) }

    const current = mode === 'ranked' ? null : stats[mode]
    const wars = current?.wars ?? []
    const rankedSeasons = ranked?.seasons ?? []
    const thImage = townHallImage(profile?.townHallLevel)

    return <section className="stats-page">
        <header className="stats-header">
            <p className="eyebrow">Statistiques</p>
            <h2>Rechercher un joueur</h2>
        </header>

        <form className="stats-search" onSubmit={submit}>
            <Search size={17} aria-hidden="true"/>
            <input value={query} onChange={event => { setQuery(event.target.value); setError('') }} placeholder="#TAG du joueur" autoCapitalize="characters" autoComplete="off" aria-label="TAG du joueur"/>
            <button className="btn-primary btn-small" disabled={loading}>{loading ? 'Recherche…' : 'Rechercher'}</button>
        </form>
        {error && <p className="error-message" role="alert">{error}</p>}

        {favorites.length > 0 && <div className="stats-favorites">
            <h3><Star size={14}/> Favoris</h3>
            <div className="stats-favorites-grid">
                {favorites.map(favorite => <div className="stats-favorite-card" key={favorite.tag}>
                    <button type="button" className="stats-favorite-main" onClick={() => openFavorite(favorite.tag)} title={`Rechercher ${favorite.name}`}>
                        {favorite.clanBadgeUrl ? <img className="stats-favorite-badge" src={favorite.clanBadgeUrl} alt="" onError={event => { event.currentTarget.style.visibility = 'hidden' }}/> : <span className="stats-favorite-badge stats-badge-empty"><Shield size={16}/></span>}
                        <span className="stats-favorite-text">
                            <strong>{favorite.name}</strong>
                            <small>{favorite.tag}</small>
                            <small>{favorite.clanName || 'Sans clan'}</small>
                        </span>
                        <span className="stats-favorite-rank">
                            {favorite.leagueIconUrl && <img src={favorite.leagueIconUrl} alt="" onError={event => { event.currentTarget.style.display = 'none' }}/>}
                            <small>{favorite.rankedLeague || 'Non classé'}</small>
                        </span>
                    </button>
                    <button type="button" className="stats-favorite-remove" aria-label={`Retirer ${favorite.name} des favoris`} onClick={() => removeFavorite(favorite.tag)}><X size={13}/></button>
                </div>)}
            </div>
        </div>}

        {profile && <>
            <article className="stats-player-card">
                {profile.clanBadgeUrl ? <img className="stats-player-badge" src={profile.clanBadgeUrl} alt="Badge du clan" onError={event => { event.currentTarget.style.visibility = 'hidden' }}/> : <span className="stats-player-badge stats-badge-empty"><Shield size={26}/></span>}
                <div className="stats-player-info">
                    <strong>{profile.name}</strong>
                    <span>{profile.tag}</span>
                    <small>{profile.clanName || 'Sans clan'}</small>
                </div>
                <div className="stats-player-meta">
                    {thImage && <div className="stats-meta-chip"><img src={thImage} alt="" onError={event => { event.currentTarget.style.display = 'none' }}/><span><small>Hôtel de ville</small><strong>HDV {profile.townHallLevel}</strong></span></div>}
                    <div className="stats-meta-chip">
                        {profile.leagueIconUrl && <img src={profile.leagueIconUrl} alt="" onError={event => { event.currentTarget.style.display = 'none' }}/>}
                        <span><small>Ligue classée</small><strong>{profile.rankedLeague || 'Non classé'}</strong></span>
                    </div>
                </div>
                <button type="button" className={`icon-button stats-star ${isFavorite(profile.tag) ? 'active' : ''}`} aria-pressed={isFavorite(profile.tag)} aria-label={isFavorite(profile.tag) ? 'Retirer des favoris' : 'Ajouter aux favoris'} title={isFavorite(profile.tag) ? 'Retirer des favoris' : 'Ajouter aux favoris'} onClick={() => toggleFavorite(profile)}>
                    <Star size={17} fill={isFavorite(profile.tag) ? 'currentColor' : 'none'}/>
                </button>
            </article>

            <div className="stats-mode-tiles" role="tablist" aria-label="Type de statistiques">
                {MODES.map(item => {
                    const data = stats[item.key]
                    return <button key={item.key} type="button" role="tab" aria-selected={mode === item.key} className={`stats-mode-tile ${mode === item.key ? 'active' : ''}`} onClick={() => selectMode(item.key)}>
                        <span className="stats-mode-title"><img src={item.image} alt=""/>{item.label} · taux de 3★</span>
                        <strong className="stats-mode-rate">{data ? percentage(data.triples, data.attacks) : '—'}</strong>
                        <small>{data ? `${data.triples}/${data.attacks} attaques à 3★ · ${data.played} guerre(s)` : 'Indisponible'}</small>
                        <small>Winrate : <b>{data ? percentage(data.wins, data.played) : '—'}</b>{data ? ` · ${data.wins}V ${data.draws}N ${data.defeats}D` : ''}</small>
                    </button>
                })}
                <button type="button" role="tab" aria-selected={mode === 'ranked'} className={`stats-mode-tile ranked ${mode === 'ranked' ? 'active' : ''}`} onClick={() => selectMode('ranked')}>
                    <span className="stats-mode-title"><Trophy size={18} aria-hidden="true"/>Ranked · historique</span>
                    <strong className="stats-mode-rate stats-rank-moves">
                        {ranked ? <>
                            <span className="up"><TrendingUp size={17}/>{ranked.ups}</span>
                            <span className="stay"><Minus size={17}/>{ranked.stays}</span>
                            <span className="down"><TrendingDown size={17}/>{ranked.downs}</span>
                        </> : '—'}
                    </strong>
                    <small>{ranked ? `${ranked.seasons.length} saison(s) enregistrée(s)` : 'Indisponible'}</small>
                    <small>Montées · maintiens · descentes</small>
                </button>
            </div>
            {warning && <p className="helper-text">{warning}</p>}

            {mode === 'ranked' ? <div className="stats-rank-list">
                {ranked === null ? <p className="muted-empty">Historique Ranked indisponible pour ce joueur.</p>
                    : rankedSeasons.length === 0 ? <p className="muted-empty">Aucune saison Ranked enregistrée.</p>
                        : rankedSeasons.slice(0, visible).map(season => <RankedCard key={season.seasonId} season={season}/>)}
                {rankedSeasons.length > visible && <button type="button" className="btn btn-small stats-more" onClick={() => setVisible(value => value + PAGE_SIZE)}>Voir plus ({rankedSeasons.length - visible} saison(s))</button>}
            </div> : <div className="stats-war-list">
                {current === null ? <p className="muted-empty">Statistiques indisponibles pour ce type de guerre.</p>
                    : wars.length === 0 ? <p className="muted-empty">Aucune attaque enregistrée sur les 6 derniers mois.</p>
                        : wars.slice(0, visible).map((war, warIndex) => {
                            const opponent = war.opponent as Item | undefined
                            const clan = war.clan as Item | undefined
                            const attacks = (Array.isArray(war.attacks) ? war.attacks as Item[] : []).slice().sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
                            const date = timestamp(war.endTime)
                            const result = warResult(war)
                            const ourStars = typeof clan?.stars === 'number' ? clan.stars : null
                            const theirStars = typeof opponent?.stars === 'number' ? opponent.stars : null
                            const ourPercent = typeof clan?.destructionPercentage === 'number' ? clan.destructionPercentage : null
                            const theirPercent = typeof opponent?.destructionPercentage === 'number' ? opponent.destructionPercentage : null
                            return <article className="stats-war-card" key={`${String(war.endTime ?? '')}-${warIndex}`}>
                                <div className="stats-war-heading">
                                    <div>
                                        <strong>{clan?.name ? `${String(clan.name)} ` : ''}vs {String(opponent?.name ?? 'Adversaire inconnu')}</strong>
                                        <small>{date ? new Date(date).toLocaleDateString('fr-FR', { dateStyle: 'medium' }) : 'Date inconnue'}</small>
                                    </div>
                                    <div className="stats-war-score">
                                        {ourStars !== null && theirStars !== null && <span className="stats-score-stars"><b>{ourStars}</b> ★ – <b>{theirStars}</b> ★</span>}
                                        {ourPercent !== null && theirPercent !== null && <small>{Math.round(ourPercent * 10) / 10} % – {Math.round(theirPercent * 10) / 10} %</small>}
                                        {result && <span className={`stats-result ${result}`}>{RESULT_LABEL[result]}</span>}
                                    </div>
                                </div>
                                <div className="stats-attack-list">
                                    {attacks.map((attack, attackIndex) => {
                                        const target = attack.defender as Item | undefined
                                        const stars = typeof attack.stars === 'number' ? attack.stars : null
                                        const destruction = typeof attack.destructionPercentage === 'number' ? `${Math.round(attack.destructionPercentage)} %` : '—'
                                        const duration = typeof attack.duration === 'number' ? formatAttackDuration(attack.duration) : null
                                        const position = typeof target?.mapPosition === 'number' ? `#${target.mapPosition}` : `Attaque ${attackIndex + 1}`
                                        const targetTownHall = typeof target?.townhallLevel === 'number' ? target.townhallLevel : typeof target?.townHallLevel === 'number' ? target.townHallLevel : null
                                        return <div className="stats-attack-row" key={`${String(attack.order ?? attackIndex)}-${attackIndex}`}>
                                            <span className="stats-attack-target"><b>{position}</b>{target?.name ? ` · ${String(target.name)}` : ''}{targetTownHall ? <small> HDV {targetTownHall}</small> : null}</span>
                                            <span className={`stats-stars s${stars ?? 0}`} aria-label={stars === null ? 'Étoiles inconnues' : `${stars} étoile(s)`}>{stars === null ? '—' : '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars))}</span>
                                            <span className="stats-attack-percent">{destruction}</span>
                                            <span className="stats-attack-time"><Clock size={11}/>{duration ?? '—'}</span>
                                        </div>
                                    })}
                                </div>
                            </article>
                        })}
                {wars.length > visible && <button type="button" className="btn btn-small stats-more" onClick={() => setVisible(value => value + PAGE_SIZE)}>Voir plus ({wars.length - visible} guerre(s))</button>}
            </div>}
            <small className="stats-note">
                {mode === 'ranked'
                    ? 'Historique des saisons Ranked fourni par l’API officielle Supercell, complété par ClashKing pour les saisons plus anciennes. Montée, descente ou maintien sont déduits de la ligue atteinte par rapport à la saison précédente ; la première saison enregistrée n’a pas de point de comparaison. Le nombre d’attaques est calculé à partir des données de chaque saison.'
                    : 'Période : 6 derniers mois. Données historiques fournies par ClashKing (service communautaire alimenté par l’observation de l’API officielle) ; elles peuvent être incomplètes si certaines guerres n’ont pas été archivées. La composition d’armée n’est pas fournie par ces sources.'}
            </small>
        </>}
    </section>
}