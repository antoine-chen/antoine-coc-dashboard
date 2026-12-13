import { useState } from 'react'
import type { ChangeEvent } from 'react'
import type { PlayerItemLevel } from '../types'
import { UPGRADE_CATALOG } from '../data/catalog'

type Props = { expectedTag: string; onImport: (levels: PlayerItemLevel[]) => void }

const BUILDING_DATA_IDS: Record<string, string> = {
    '1000000': 'Army Camp', '1000001': 'Town Hall', '1000002': 'Elixir Collector', '1000003': 'Elixir Storage',
    '1000004': 'Gold Mine', '1000005': 'Gold Storage', '1000006': 'Barracks', '1000008': 'Cannon',
    '1000009': 'Archer Tower', '1000011': 'Wizard Tower', '1000012': 'Air Defense', '1000013': 'Mortar',
    '1000014': 'Clan Castle', '1000015': "Builder's Hut", '1000019': 'Hidden Tesla', '1000020': 'Spell Factory', '1000021': 'X-Bow',
    '1000023': 'Dark Elixir Drill', '1000024': 'Dark Elixir Storage', '1000026': 'Dark Barracks',
    '1000027': 'Inferno Tower', '1000028': 'Air Sweeper', '1000029': 'Dark Spell Factory',
    '1000031': 'Eagle Artillery', '1000032': 'Bomb Tower', '1000059': 'Workshop', '1000067': 'Scattershot',
    '1000068': 'Pet House', '1000070': 'Blacksmith', '1000071': 'Hero Hall', '1000072': 'Spell Tower', '1000077': 'Monolith',
    '1000079': 'Multi Gear Tower', '1000084': 'Multi-Archer Tower', '1000085': 'Ricochet Cannon', '1000086': 'Revenge Tower', '1000089': 'Firespitter', '1000093': 'Helper Hut', '1000097': 'Crafting Station', '1000102': 'Super Wizard Tower', '1000106': 'Squad Barracks', '1000107': 'Spiky Tower', '1000108': 'Firecracker Tower',
    '12000000': 'Bomb', '12000001': 'Spring Trap', '12000002': 'Giant Bomb', '12000005': 'Air Bomb', '12000006': 'Seeking Air Mine', '12000008': 'Skeleton Trap', '12000016': 'Tornado Trap', '12000020': 'Giga Bomb',
}
const GUARDIAN_DATA_IDS: Record<string, string> = { '107000000': 'Longshot', '107000001': 'Smasher', '107000008': 'Logger' }
const KNOWN_BUILDINGS = new Set([...Object.values(BUILDING_DATA_IDS), ...Object.values(GUARDIAN_DATA_IDS), 'Squad Barracks', 'Spirit Launcher', 'Multi Gear Tower', 'Multi-Gear Tower', 'Multi-Archer Tower', 'Ricochet Cannon', 'Firespitter', 'Crafting Station', 'Builder Hut', "Builder's Hut", 'Helper Hut', 'Firecracker Tower', 'Revenge Tower', 'Super Wizard Tower', 'Spiky Tower', 'Inferno Artillery', 'Bomb', 'Giant Bomb', 'Air Bomb', 'Seeking Air Mine', 'Spring Trap', 'Skeleton Trap', 'Tornado Trap', 'Giga Bomb', ...UPGRADE_CATALOG.filter(item => item.category === 'building').map(item => item.name)].map(fold))

function fold(value: string) { return value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '') }

/** Recherche sûre : ignore les clés héritées de Object.prototype ("constructor", "__proto__"…) qu'un JSON piégé pourrait fournir. */
function lookup(table: Record<string, string>, key: string): string | undefined {
    return Object.hasOwn(table, key) ? table[key] : undefined
}

export function extractPlayerTag(value: unknown): string | null {
    const playerTags: string[] = []
    const contextualTags: string[] = []
    const visit = (node: unknown, parentKey = '') => {
        if (Array.isArray(node)) { node.forEach(item => visit(item, parentKey)); return }
        if (!node || typeof node !== 'object') return
        const record = node as Record<string, unknown>
        for (const [childKey, child] of Object.entries(record)) {
            if (typeof child === 'string' && /^#?[0289PYLQGRJCUV]{5,15}$/i.test(child.trim())) {
                if (/^(playerTag|player_tag)$/i.test(childKey)) playerTags.push(child.trim().replace(/^#/, '').toUpperCase())
                else if (/^tag$/i.test(childKey) && /^(player|profile|account|root)$/i.test(parentKey || 'root')) contextualTags.push(child.trim().replace(/^#/, '').toUpperCase())
            }
            visit(child, childKey)
        }
    }
    visit(value)
    const candidates = playerTags.length ? playerTags : contextualTags
    const unique = [...new Set(candidates)]
    return unique.length === 1 ? unique[0] : null
}

export function extractBuildingLevels(value: unknown): PlayerItemLevel[] {
    const found: PlayerItemLevel[] = []
    const instanceCounts = new Map<string, number>()
    const visit = (node: unknown, parentKey = '') => {
        if (Array.isArray(node)) { node.forEach(item => visit(item, parentKey)); return }
        if (!node || typeof node !== 'object') return
        const record = node as Record<string, unknown>
        // Dans l'export officiel, l'identifiant est `data` (numérique) et le niveau `lvl`.
        const rawId = record.dataId ?? record.buildingDataId ?? record.id ?? (typeof record.data === 'number' || (typeof record.data === 'string' && /^\d+$/.test(record.data)) ? record.data : undefined)
        const idKey = rawId !== undefined && rawId !== null ? String(rawId) : undefined
        const mappedName = idKey === undefined ? undefined : (lookup(BUILDING_DATA_IDS, idKey) ?? lookup(GUARDIAN_DATA_IDS, idKey))
        const rawName = mappedName ?? (typeof record.name === 'string' ? record.name
            : typeof record.buildingName === 'string' ? record.buildingName
                : typeof record.data === 'string' ? record.data
                    : typeof record.building === 'string' ? record.building : undefined)
        const level = typeof record.level === 'number' ? record.level
            : typeof record.buildingLevel === 'number' ? record.buildingLevel
                : typeof record.lvl === 'number' ? record.lvl
                    : typeof record.currentLevel === 'number' ? record.currentLevel : null
        if (rawName && level !== null && level > 0 && (mappedName || KNOWN_BUILDINGS.has(fold(rawName)))) {
            const quantity = Math.max(1, Math.min(100, Number(record.cnt) || 1))
            const identity = String(rawId ?? fold(rawName))
            for (let index = 0; index < quantity; index++) {
                const occurrence = instanceCounts.get(identity) ?? 0
                instanceCounts.set(identity, occurrence + 1)
                found.push({ name: rawName, level, village: parentKey === 'buildings2' || parentKey === 'traps2' ? 'builder-base' : 'home', instanceId: `import-${identity}-${occurrence}` })
            }
        }
        Object.entries(record).forEach(([key, child]) => {
            if (child && typeof child === 'object') visit(child, key)
        })
    }
    visit(value)
    // Ne pas dédupliquer : deux canons ou deux défenses identiques peuvent avoir des niveaux différents.
    return found
}

export function VillageImport({ expectedTag, onImport }: Props) {
    const [raw, setRaw] = useState('')
    const [message, setMessage] = useState('')
    const apply = (text: string) => {
        try {
            const parsed = JSON.parse(text) as unknown
            const jsonTag = extractPlayerTag(parsed)
            const normalizedExpected = expectedTag.trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
            if (jsonTag && jsonTag !== normalizedExpected) throw new Error(`Ce JSON appartient au joueur #${jsonTag}, pas au compte #${normalizedExpected}. Aucun changement effectué.`)
            if (!jsonTag) throw new Error('TAG du joueur introuvable dans ce JSON. Import bloqué pour éviter de modifier le mauvais village.')
            const levels = extractBuildingLevels(parsed)
            if (!levels.length) throw new Error('Aucun niveau de bâtiment reconnu. Vérifie que tu as copié l’export JSON du village depuis le jeu.')
            onImport(levels)
            setMessage(`${levels.length} niveaux de bâtiments importés pour #${jsonTag}. Les ouvriers et le laboratoire restent gérés par le dashboard.`)
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'JSON invalide.')
        }
    }
    const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const input = event.currentTarget
        const file = input.files?.[0]
        if (!file) return
        try { const text = await file.text(); setRaw(text); apply(text) } catch { setMessage('Impossible de lire ce fichier JSON.') } finally { input.value = '' }
    }
    return <section className="village-import-field">
        <label className="field"><span>Importer les niveaux du village (export JSON)</span><textarea rows={3} value={raw} onChange={event => setRaw(event.target.value)} placeholder="Colle ici le JSON copié dans Clash of Clans…" /></label>
        <div className="village-import-actions"><button className="btn btn-small" type="button" disabled={!raw.trim()} onClick={() => apply(raw)}>Importer le JSON</button><label className="btn btn-small village-file-button">Choisir un fichier JSON<input type="file" accept=".json,application/json" onChange={onFile}/></label></div>
        {message && <p className="helper-text" role="status">{message}</p>}
        <p className="helper-text">Dans le jeu : Paramètres → Plus de paramètres → Exporter les données du village. Le JSON est lu dans ton navigateur et n’est pas envoyé à un service externe. Le TAG doit être présent et correspondre exactement au compte sélectionné ; sinon l’import est bloqué.</p>
    </section>
}