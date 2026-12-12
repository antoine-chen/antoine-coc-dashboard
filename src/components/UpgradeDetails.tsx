import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Upgrade } from '../types'
import { findUpgradeGameInfo, getLoadedGameData, loadGameData } from '../services/gameData'
import type { GameDataFile, GameDataRecord } from '../services/gameData'
import { getUpgradeStats } from '../services/upgradeStats'
import { dataKind, dataName, getGameEntry, resourceOf } from './UpgradeForm'
import { FactGrid, StatsGrid } from './UpgradeStatsGrid'

const RESOURCE_LABEL = { gold: 'Or', elixir: 'Élixir', 'dark-elixir': 'Élixir noir' } as const
const MAX_INFO_CARDS = 4
const MAX_STAT_CARDS = 4

/** 93 784 000 ms → « 1j 2h 3min ». */
function spanLabel(ms: number): string {
    const totalMinutes = Math.max(0, Math.round(ms / 60000))
    const days = Math.floor(totalMinutes / 1440)
    const hours = Math.floor((totalMinutes % 1440) / 60)
    const minutes = totalMinutes % 60
    const parts = [days ? `${days}j` : '', hours ? `${hours}h` : '', minutes && !days ? `${minutes}min` : ''].filter(Boolean)
    return parts.length ? parts.join(' ') : '0min'
}
const recordSeconds = (record: GameDataRecord) => {
    const value = record.upgrade_time_seconds ?? record.research_time_seconds ?? record.build_time_seconds
    return typeof value === 'number' && value > 0 ? value : 0
}

/** Informations de l'amélioration en cours : uniquement les données les plus utiles, par ordre de priorité. */
export function UpgradeDetails({ upgrade, displayEndAt }: { upgrade: Upgrade; displayEndAt?: number }) {
    const kind = dataKind(upgrade.category, upgrade.name)
    const [file, setFile] = useState<GameDataFile | undefined>(() => getLoadedGameData(kind))
    useEffect(() => {
        let cancelled = false
        const ready = getLoadedGameData(kind)
        setFile(ready)
        if (!ready) loadGameData(kind).then(loaded => { if (!cancelled) setFile(loaded) }).catch(() => undefined)
        return () => { cancelled = true }
    }, [kind])

    const englishName = dataName(upgrade.name, upgrade.category)
    const entry = getGameEntry(file, englishName)
    // Niveau inconnu (village non importé) : on le déduit de la durée, si un seul niveau correspond.
    const inferred = useMemo(() => {
        if (upgrade.levelFrom !== undefined || !entry) return undefined
        const target = upgrade.durationMinutes * 60
        const levels = new Set<number>()
        for (const record of (entry.tables ?? []).flatMap(table => table.records ?? [])) {
            const seconds = record.upgrade_time_seconds ?? record.research_time_seconds ?? record.build_time_seconds
            if (typeof seconds === 'number' && Number.isFinite(record.level) && Math.abs(seconds - target) <= 1800) levels.add(record.level)
        }
        return levels.size === 1 ? [...levels][0] - 1 : undefined
    }, [entry, upgrade.levelFrom, upgrade.durationMinutes])
    const from = upgrade.levelFrom ?? inferred
    const estimated = upgrade.levelFrom === undefined && inferred !== undefined
    const stats = useMemo(() => entry && from !== undefined && from >= 1 ? getUpgradeStats(entry, from, MAX_STAT_CARDS) : null, [entry, from])
    const info = file && from !== undefined && from >= 1 ? findUpgradeGameInfo(file, englishName, from) : null
    const resource = resourceOf(info?.costResource, null)
    const cost = info?.cost !== undefined && Number.isFinite(Number(info.cost)) ? Number(info.cost).toLocaleString('fr-FR') : null

    const to = upgrade.levelTo ?? (from !== undefined ? from + 1 : undefined)
    const maxLevel = info?.maxLevel

    // Temps total restant après cette amélioration, jusqu'au niveau maximum.
    const remainingSeconds = useMemo(() => {
        if (!entry || to === undefined || !maxLevel || to >= maxLevel) return 0
        const byLevel = new Map<number, GameDataRecord>()
        for (const record of (entry.tables ?? []).flatMap(table => table.records ?? [])) {
            if (Number.isFinite(record.level) && !byLevel.has(record.level)) byLevel.set(record.level, record)
        }
        let seconds = 0
        for (const [level, record] of byLevel) if (level > to && level <= maxLevel) seconds += recordSeconds(record)
        return seconds
    }, [entry, to, maxLevel])

    const saved = displayEndAt !== undefined ? upgrade.endsAt - displayEndAt : 0

    // Cartes par ordre de priorité : niveau, durée, coût, puis UNE seule carte « bonus » (la plus utile disponible).
    const facts: { label: string; value: ReactNode }[] = []
    if (from !== undefined && from >= 1) {
        const target = to ?? from + 1
        const percent = maxLevel ? Math.min(100, Math.round(target / maxLevel * 100)) : null
        facts.push({
            label: estimated ? 'Niveau (estimé)' : 'Niveau',
            value: <>{`${from} → ${target}${maxLevel ? ` / ${maxLevel}` : ''}`}{percent !== null && <i className="uf-bar"><i style={{ width: `${percent}%` }} /></i>}</>,
        })
    }
    facts.push({ label: 'Durée', value: spanLabel(upgrade.durationMinutes * 60000) })
    if (cost) facts.push({ label: 'Coût', value: <span className="uf-inline">{cost}{resource && <img src={`/images/resources/${resource}.webp`} alt={RESOURCE_LABEL[resource]} />}</span> })
    if (saved > 60000) facts.push({ label: 'Temps gagné', value: spanLabel(saved) })
    else if (remainingSeconds > 0) facts.push({ label: 'Reste jusqu’au max', value: spanLabel(remainingSeconds * 1000) })
    else if (maxLevel && to !== undefined && to >= maxLevel) facts.push({ label: 'Après cette amélioration', value: 'Niveau max' })
    else if (info?.townHallRequired) facts.push({ label: 'HDV requis', value: `HDV ${info.townHallRequired}` })

    return <aside className="ud">
        <FactGrid items={facts.slice(0, MAX_INFO_CARDS)} />
        {stats && <h4 className="uf-section">Statistiques</h4>}
        <StatsGrid stats={stats} />
        {estimated && <p className="uf-hint">Niveau déduit de la durée. Importe le JSON du village pour une valeur exacte.</p>}
        {!stats && <p className="uf-hint">{!file ? 'Chargement des données…' : from === undefined ? 'Niveau inconnu : importe le JSON du village (Paramètres) pour afficher les statistiques.' : 'Aucune statistique détaillée pour cet élément.'}</p>}
    </aside>
}