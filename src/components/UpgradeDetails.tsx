import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { Upgrade } from '../types'
import { findUpgradeGameInfo, getLoadedGameData, loadGameData } from '../services/gameData'
import type { GameDataFile } from '../services/gameData'
import { getUpgradeStats } from '../services/upgradeStats'
import { dataKind, dataName, durationLabelOf, getGameEntry, minutesToDuration, resourceOf } from './UpgradeForm'
import { FactGrid, StatsGrid } from './UpgradeStatsGrid'

const RESOURCE_LABEL = { gold: 'Or', elixir: 'Élixir', 'dark-elixir': 'Élixir noir' } as const

/** Informations de l'amélioration en cours (stats du niveau actuel + gain, coût, durée, prérequis). */
export function UpgradeDetails({ upgrade }: { upgrade: Upgrade }) {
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
    const stats = useMemo(() => entry && from !== undefined && from >= 1 ? getUpgradeStats(entry, from) : null, [entry, from])
    const info = file && from !== undefined && from >= 1 ? findUpgradeGameInfo(file, englishName, from) : null
    const resource = resourceOf(info?.costResource, null)
    const cost = info?.cost !== undefined && Number.isFinite(Number(info.cost)) ? Number(info.cost).toLocaleString('fr-FR') : null

    const facts: { label: string; value: ReactNode }[] = []
    if (from !== undefined && from >= 1) facts.push({ label: estimated ? 'Niveau (estimé)' : 'Niveau', value: `${from} → ${upgrade.levelTo ?? from + 1}${info?.maxLevel ? ` / ${info.maxLevel}` : ''}` })
    facts.push({ label: 'Durée de l’amélioration', value: durationLabelOf(minutesToDuration(upgrade.durationMinutes)) })
    if (cost) facts.push({ label: 'Coût', value: <span className="uf-inline">{cost}{resource && <img src={`/images/resources/${resource}.webp`} alt={RESOURCE_LABEL[resource]} />}</span> })
    if (info?.townHallRequired) facts.push({ label: 'HDV requis', value: `HDV ${info.townHallRequired}` })

    return <aside className="ud">
        <h4 className="uf-section">Informations</h4>
        <FactGrid items={facts} />
        {stats && <h4 className="uf-section">Statistiques actuelles</h4>}
        <StatsGrid stats={stats} />
        {estimated && <p className="uf-hint">Niveau déduit de la durée de l’amélioration. Importe le JSON du village pour une valeur exacte.</p>}
        {!stats && <p className="uf-hint">{!file ? 'Chargement des données…' : from === undefined ? 'Niveau inconnu : importe le JSON du village (Paramètres) pour afficher les statistiques.' : 'Aucune statistique détaillée pour cet élément.'}</p>}
    </aside>
}