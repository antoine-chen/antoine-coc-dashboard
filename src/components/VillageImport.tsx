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
    '1000079': 'Multi Gear Tower', '1000084': 'Multi-Archer Tower', '1000085': 'Ricochet Cannon', '1000089': 'Firespitter', '1000097': 'Crafting Station',
    '12000000': 'Bomb', '12000001': 'Spring Trap', '12000002': 'Giant Bomb', '12000005': 'Air Bomb', '12000006': 'Seeking Air Mine', '12000008': 'Skeleton Trap', '12000016': 'Tornado Trap', '12000020': 'Giga Bomb',
}
const ENGLISH_BUILDING_NAMES: Record<string, string> = {
    'Cannon': 'Canon', 'Archer Tower': 'Tour d’archers', 'Wizard Tower': 'Tour de sorciers', 'Air Defense': 'Défense antiaérienne',
    'Mortar': 'Mortier', 'Clan Castle': 'Château de clan', 'Builder Hut': 'Cabane d’ouvrier', "Builder's Hut": 'Cabane d’ouvrier',
    'Hidden Tesla': 'Tesla camouflée', 'Spell Factory': 'Usine de sorts', 'X-Bow': 'Arc-X', 'Dark Elixir Drill': 'Foreuse d’élixir noir',
    'Dark Elixir Storage': 'Réserve d’élixir noir', 'Dark Barracks': 'Caserne noire', 'Inferno Tower': 'Tour de l’enfer',
    'Air Sweeper': 'Propulseur d’air', 'Eagle Artillery': 'Aigle artilleur', 'Bomb Tower': 'Tour à bombes',
    'Workshop': 'Atelier', 'Scattershot': 'Catapulte erratique', 'Pet House': 'Maison des animaux', 'Blacksmith': 'Forge',
    'Hero Hall': 'Bâtiment de héros', 'Spell Tower': 'Tour runique', 'Monolith': 'Monolithe', 'Multi Gear Tower': 'Tour multi-équipée',
    'Multi-Gear Tower': 'Tour multi-équipée', 'Multi-Archer Tower': 'Tour multi-archères', 'Ricochet Cannon': 'Canon à ricochet',
    'Firespitter': 'Cracheur de feu', 'Crafting Station': 'Établi de défenses', 'Firecracker Tower': 'Tour artificière',
    'Revenge Tower': 'Tour vengeuse', 'Super Wizard Tower': 'Tour de super sorciers', 'Spiky Tower': 'Tour à piques',
    'Inferno Artillery': 'Artillerie infernale', 'Army Camp': 'Camp militaire', 'Town Hall': 'Hôtel de ville',
    'Elixir Collector': 'Extracteur d’élixir', 'Elixir Storage': 'Réserve d’élixir', 'Gold Mine': 'Mine d’or',
    'Gold Storage': 'Réserve d’or', 'Barracks': 'Caserne', 'Dark Spell Factory': 'Usine de sorts noirs',
    'Giant Bomb': 'Bombe géante', 'Air Bomb': 'Bombe aérienne', 'Seeking Air Mine': 'Mine chercheuse',
    'Spring Trap': 'Piège à ressort', 'Skeleton Trap': 'Piège squelettique', 'Tornado Trap': 'Piège tornade',
    'Giga Bomb': 'Bombe giga', 'Bomb': 'Bombe', 'Squad Barracks': 'Caserne des brigades', 'Spirit Launcher': 'Lance-troupes',
}
const KNOWN_BUILDINGS = new Set([...Object.values(BUILDING_DATA_IDS), ...Object.values(ENGLISH_BUILDING_NAMES), 'Multi Gear Tower', 'Multi-Gear Tower', 'Multi-Archer Tower', 'Ricochet Cannon', 'Firespitter', 'Crafting Station', 'Builder Hut', "Builder's Hut", 'Firecracker Tower', 'Revenge Tower', 'Super Wizard Tower', 'Spiky Tower', 'Inferno Artillery', 'Bomb', 'Giant Bomb', 'Air Bomb', 'Seeking Air Mine', 'Spring Trap', 'Skeleton Trap', 'Tornado Trap', 'Giga Bomb', ...UPGRADE_CATALOG.filter(item => item.category === 'building').map(item => item.name)].map(fold))

function fold(value: string) { return value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '') }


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
    const visit = (node: unknown) => {
        if (Array.isArray(node)) { node.forEach(visit); return }
        if (!node || typeof node !== 'object') return
        const record = node as Record<string, unknown>
        const rawId = record.dataId ?? record.buildingDataId ?? record.id
        const mappedName = rawId !== undefined && rawId !== null ? BUILDING_DATA_IDS[String(rawId)] : undefined
        const sourceName = mappedName ?? (typeof record.name === 'string' ? record.name
            : typeof record.buildingName === 'string' ? record.buildingName
                : typeof record.data === 'string' ? record.data
                    : typeof record.building === 'string' ? record.building : undefined)
        const rawName = sourceName ? (ENGLISH_BUILDING_NAMES[sourceName] ?? sourceName) : undefined
        const rawLevel = record.level ?? record.buildingLevel ?? record.lvl ?? record.currentLevel
        const level = typeof rawLevel === 'number' ? rawLevel
            : typeof rawLevel === 'string' && /^\d+$/.test(rawLevel.trim()) ? Number(rawLevel) : null
        if (rawName && level !== null && Number.isInteger(level) && level > 0 && (mappedName || KNOWN_BUILDINGS.has(fold(rawName)))) {
            found.push({ name: rawName, level })
        }
        Object.values(record).forEach(visit)
    }
    visit(value)
    return [...new Map(found.map(item => [fold(item.name), item])).values()]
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
            setMessage(`Import réussi : ${levels.length} niveaux de bâtiments reconnus pour #${jsonTag}. Tu peux maintenant sélectionner un bâtiment pour récupérer son niveau et sa durée.`)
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
        {message && <p className={`village-import-status ${message.startsWith('Import réussi') ? 'success' : 'error'}`} role="status">{message}</p>}
        <p className="helper-text">Dans le jeu : Paramètres → Plus de paramètres → Exporter les données du village. Le JSON est lu uniquement dans ton navigateur. Le TAG doit être présent et correspondre exactement au compte sélectionné ; sinon l’import est bloqué. Un nouvel import actualise les niveaux sans toucher aux améliorations ni aux timers en cours.</p>
    </section>
}
