import { useState } from 'react'
import type { ChangeEvent } from 'react'
import type { PlayerItemLevel, Upgrade, UpgradeCategory } from '../types'

type VillageImportResult = {
    levels: { buildings: PlayerItemLevel[]; heroes: PlayerItemLevel[]; troops: PlayerItemLevel[]; spells: PlayerItemLevel[]; siege: PlayerItemLevel[]; pets: PlayerItemLevel[] }
    active: { workers: Upgrade[]; laboratory: Upgrade | null; workerHelperIndex: number; labAssistantAssigned: boolean }
    helpers: { builderLevel?: number; labLevel?: number; builderCooldownEndsAt?: number; labCooldownEndsAt?: number }
    exportedAt: number
}
type Props = { expectedTag: string; onImport: (result: VillageImportResult) => void }

const BUILDING_DATA_IDS: Record<string, string> = {
    '1000000': 'Camp militaire', '1000001': 'Hôtel de ville', '1000002': 'Extracteur d’élixir', '1000003': 'Réserve d’élixir',
    '1000004': 'Mine d’or', '1000005': 'Réserve d’or', '1000006': 'Caserne', '1000007': 'Laboratoire', '1000008': 'Canon',
    '1000009': 'Tour d’archers', '1000011': 'Tour de sorciers', '1000012': 'Défense antiaérienne', '1000013': 'Mortier',
    '1000014': 'Château de clan', '1000015': 'Cabane d’ouvrier', '1000019': 'Tesla camouflée', '1000020': 'Usine de sorts', '1000021': 'Arc-X',
    '1000023': 'Foreuse d’élixir noir', '1000024': 'Réserve d’élixir noir', '1000026': 'Caserne noire', '1000027': 'Tour de l’enfer',
    '1000028': 'Propulseur d’air', '1000029': 'Usine de sorts noirs', '1000031': 'Aigle artilleur', '1000032': 'Tour à bombes',
    '1000059': 'Atelier', '1000067': 'Catapulte erratique', '1000068': 'Maison des animaux', '1000070': 'Forge', '1000071': 'Bâtiment de héros',
    '1000072': 'Tour runique', '1000077': 'Monolithe', '1000079': 'Tour multi-équipée', '1000084': 'Tour multi-archères',
    '1000085': 'Canon à ricochet', '1000086': 'Tour vengeuse', '1000089': 'Cracheur de feu', '1000093': 'Cabane d’ouvrier',
    '1000097': 'Atelier de création', '1000102': 'Tour de super sorciers', '1000106': 'Caserne des brigades', '1000107': 'Tour à piques', '1000108': 'Tour artificière',
    '12000000': 'Bombe', '12000001': 'Piège à ressort', '12000002': 'Bombe géante', '12000005': 'Bombe aérienne',
    '12000006': 'Mine chercheuse', '12000008': 'Piège squelettique', '12000016': 'Piège tornade', '12000020': 'Bombe giga',
}
const HERO_IDS: Record<string, string> = { '28000000': 'Roi des barbares', '28000001': 'Reine des archers', '28000002': 'Gardien éternel', '28000004': 'Championne royale', '28000006': 'Prince gargouille', '28000007': 'Duc draconique' }
const GUARDIAN_IDS: Record<string, string> = { '107000000': 'Artilleuse', '107000001': 'Destructeur', '107000008': 'Bûcheur' }
const TROOP_IDS: Record<string, string> = {
    '4000000': 'Barbare', '4000001': 'Archère', '4000002': 'Gobelin', '4000003': 'Géant', '4000004': 'Sapeur', '4000005': 'Ballon',
    '4000006': 'Sorcier', '4000007': 'Guérisseuse', '4000008': 'Dragon', '4000009': 'P.E.K.K.A', '4000010': 'Gargouille',
    '4000011': 'Chevaucheur de cochon', '4000012': 'Valkyrie', '4000013': 'Golem', '4000015': 'Sorcière', '4000017': 'Molosse de lave',
    '4000022': 'Bouliste', '4000023': 'Bébé dragon', '4000024': 'Mineur', '4000053': 'Yéti', '4000058': 'Golem de glace',
    '4000059': 'Électro-dragon', '4000065': 'Chevaucheur de dragon', '4000082': 'Chasseuse de tête', '4000095': 'Électro-titanide',
    '4000097': 'Apprenti gardien', '4000109': 'Sorcière des ruines', '4000110': 'Cavalier de racines', '4000123': 'Druide',
    '4000132': 'Lancier', '4000150': 'Fournaise', '4000177': 'Golem météorique',
}
const SIEGE_IDS: Record<string, string> = { '4000051': 'Démolisseur', '4000052': 'Dirigeable de combat', '4000062': 'Broyeur de pierres', '4000075': 'Casernes de siège', '4000087': 'Lance-bûches', '4000091': 'Catapulte d’esprits', '4000092': 'Foreuse de combat', '4000135': 'Lance-troupes', '4000188': 'Fourgon céleste' }
const SPELL_IDS: Record<string, string> = {
    '26000000': 'Sort de foudre', '26000001': 'Guérison', '26000002': 'Rage', '26000003': 'Saut', '26000005': 'Gel', '26000009': 'Poison',
    '26000010': 'Séisme', '26000011': 'Précipitation', '26000016': 'Clone', '26000017': 'Squelettes', '26000028': 'Chauve-souris',
    '26000035': 'Invisibilité', '26000053': 'Rappel', '26000070': 'Floraison', '26000098': 'Résurrection', '26000109': 'Bloc de glace squelettique',
    '26000120': 'Totem', '26000123': 'Sort héroïque', '26000153': 'Sort héroïque',
}
const PET_IDS: Record<string, string> = { '73000000': 'L.A.S.S.I', '73000001': 'Yack puissant', '73000002': 'Chouette électrique', '73000003': 'Licorne', '73000004': 'Phénix', '73000007': 'Lézard empoisonné', '73000008': 'Diggy', '73000009': 'Frosty', '73000010': 'Renard spirituel', '73000011': 'Gelée furieuse', '73000016': 'Sneezy', '73000017': 'Corbeau cupide' }
const HELPER_IDS = { builder: '93000000', lab: '93000001' }

function lookup(table: Record<string, string>, key: string): string | undefined { return Object.hasOwn(table, key) ? table[key] : undefined }
function numeric(value: unknown): number | undefined { return typeof value === 'number' && Number.isFinite(value) ? value : undefined }

export function extractPlayerTag(value: unknown): string | null {
    const tags: string[] = []
    const visit = (node: unknown, parentKey = '') => {
        if (Array.isArray(node)) { node.forEach(item => visit(item, parentKey)); return }
        if (!node || typeof node !== 'object') return
        for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
            if (typeof child === 'string' && /^#?[0289PYLQGRJCUV]{5,15}$/i.test(child.trim())) {
                if (/^(playerTag|player_tag)$/i.test(key) || (/^tag$/i.test(key) && /^(player|profile|account|root)$/i.test(parentKey || 'root'))) tags.push(child.trim().replace(/^#/, '').toUpperCase())
            }
            visit(child, key)
        }
    }
    visit(value)
    const unique = [...new Set(tags)]
    return unique.length === 1 ? unique[0] : null
}

function readItems(root: Record<string, unknown>, key: string, ids: Record<string, string>, category: UpgradeCategory, village: string, exportedAt: number, active: Upgrade[]) {
    const output: PlayerItemLevel[] = []
    const records = Array.isArray(root[key]) ? root[key] as Record<string, unknown>[] : []
    records.forEach((record, recordIndex) => {
        if (!record || typeof record !== 'object') return
        const id = String(record.data ?? '')
        const name = lookup(ids, id)
        const level = numeric(record.lvl)
        if (!name || level === undefined || level <= 0) return
        const count = Math.max(1, Math.min(100, numeric(record.cnt) ?? 1))
        for (let index = 0; index < count; index++) output.push({ name, level, village, instanceId: `${key}-${id}-${recordIndex}-${index}` })
        const timer = numeric(record.timer)
        const importedAt = Date.now()
        const endsAt = timer !== undefined && timer > 0 ? (exportedAt + timer) * 1000 : 0
        if (timer !== undefined && timer > 0 && endsAt > importedAt) {
            const item: Upgrade = {
                id: `import-${key}-${id}-${recordIndex}`, name, category, levelFrom: level, levelTo: level + 1,
                playerItemId: output[output.length - count]?.instanceId,
                durationMinutes: (endsAt - importedAt) / 60000, startedAt: importedAt, endsAt,
                status: 'active', manualDuration: false,
                ...(numeric(record.helper_timer) !== undefined ? { helperTimerSeconds: numeric(record.helper_timer), ...(numeric(record.helper_timer)! > 0 ? { helperTimerEndsAt: (exportedAt + numeric(record.helper_timer)!) * 1000 } : {}) } : {}),
                ...(typeof record.helper_recurrent === 'boolean' ? { helperRecurrent: record.helper_recurrent } : {}),
            }
            active.push(item)
        }
    })
    return output
}

export function extractVillageImport(value: unknown): VillageImportResult {
    if (!value || typeof value !== 'object') throw new Error('Le JSON doit contenir un objet.')
    const root = value as Record<string, unknown>
    const exportedAt = numeric(root.timestamp)
    if (!exportedAt) throw new Error('Timestamp de l’export introuvable.')
    const active: Upgrade[] = []
    const buildings = readItems(root, 'buildings', BUILDING_DATA_IDS, 'building', 'home', exportedAt, active)
    const traps = readItems(root, 'traps', BUILDING_DATA_IDS, 'building', 'home', exportedAt, active)
    const heroes = readItems(root, 'heroes', HERO_IDS, 'hero', 'home', exportedAt, active)
    const guardians = readItems(root, 'guardians', GUARDIAN_IDS, 'hero', 'home', exportedAt, active)
    const troops = readItems(root, 'units', TROOP_IDS, 'troop', 'home', exportedAt, active)
    const spells = readItems(root, 'spells', SPELL_IDS, 'spell', 'home', exportedAt, active)
    const siege = readItems(root, 'siege_machines', SIEGE_IDS, 'siege', 'home', exportedAt, active)
    const pets = readItems(root, 'pets', PET_IDS, 'hero', 'home', exportedAt, [])
    // Les bâtiments/pièges/héros occupent les ouvriers ; les recherches (troupes/sorts/siège) le laboratoire.
    const workerItems = active.filter(item => item.category === 'building' || item.category === 'hero')
    const labItems = active.filter(item => item.category === 'troop' || item.category === 'spell' || item.category === 'siege')
    const helperRecords = Array.isArray(root.helpers) ? root.helpers as Record<string, unknown>[] : []
    const helperById = new Map(helperRecords.map(helper => [String(helper.data ?? ''), helper]))
    const builder = helperById.get(HELPER_IDS.builder)
    const lab = helperById.get(HELPER_IDS.lab)
    const helperReadyAt = (helper: Record<string, unknown> | undefined) => {
        const cooldown = numeric(helper?.helper_cooldown)
        return cooldown !== undefined ? (exportedAt + Math.max(0, cooldown)) * 1000 : undefined
    }
    return {
        levels: { buildings: [...buildings, ...traps], heroes: [...heroes, ...guardians], troops, spells, siege, pets },
        active: { workers: workerItems, laboratory: labItems[0] ?? null, workerHelperIndex: workerItems.findIndex(item => item.helperRecurrent || (item.helperTimerEndsAt ?? 0) > Date.now()), labAssistantAssigned: Boolean(labItems[0] && (labItems[0].helperRecurrent || (labItems[0].helperTimerEndsAt ?? 0) > Date.now())) },
        helpers: { builderLevel: numeric(builder?.lvl), labLevel: numeric(lab?.lvl), builderCooldownEndsAt: helperReadyAt(builder), labCooldownEndsAt: helperReadyAt(lab) },
        exportedAt,
    }
}

export function VillageImport({ expectedTag, onImport }: Props) {
    const [raw, setRaw] = useState('')
    const [message, setMessage] = useState('')
    const apply = (text: string) => {
        try {
            const parsed = JSON.parse(text) as unknown
            const jsonTag = extractPlayerTag(parsed)
            const normalizedExpected = expectedTag.trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
            if (!jsonTag) throw new Error('TAG du joueur introuvable dans ce JSON. Import bloqué pour éviter de modifier le mauvais village.')
            if (jsonTag !== normalizedExpected) throw new Error(`Ce JSON appartient au joueur #${jsonTag}, pas au compte #${normalizedExpected}. Aucun changement effectué.`)
            const result = extractVillageImport(parsed)
            const total = Object.values(result.levels).reduce((sum, items) => sum + items.length, 0)
            if (!total) throw new Error('Aucun niveau reconnu dans cet export JSON.')
            onImport(result)
            const helpers = [result.helpers.builderLevel ? `apprenti niv. ${result.helpers.builderLevel}` : '', result.helpers.labLevel ? `assistant labo niv. ${result.helpers.labLevel}` : ''].filter(Boolean).join(' · ')
            setMessage(`${total} niveaux importés pour #${jsonTag}${helpers ? ` · ${helpers}` : ''} · ${result.active.workers.length + (result.active.laboratory ? 1 : 0)} amélioration(s) en cours détectée(s).`)
        } catch (error) { setMessage(error instanceof Error ? error.message : 'JSON invalide.') }
    }
    const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const input = event.currentTarget
        const file = input.files?.[0]
        if (!file) return
        try { const text = await file.text(); setRaw(text); apply(text) } catch { setMessage('Impossible de lire ce fichier JSON.') } finally { input.value = '' }
    }
    return <section className="village-import-field">
        <label className="field"><span>Importer les niveaux et les améliorations du village (export JSON)</span><textarea rows={3} value={raw} onChange={event => setRaw(event.target.value)} placeholder="Colle ici le JSON copié dans Clash of Clans…" /></label>
        <div className="village-import-actions"><button className="btn btn-small" type="button" disabled={!raw.trim()} onClick={() => apply(raw)}>Importer le JSON</button><label className="btn btn-small village-file-button">Choisir un fichier JSON<input type="file" accept=".json,application/json" onChange={onFile}/></label></div>
        {message && <p className="helper-text" role="status">{message}</p>}
        <p className="helper-text">Le TAG doit correspondre au compte sélectionné. Les niveaux absents du fichier ne sont pas inventés ; les informations de base des ouvriers ne sont pas importées.</p>
    </section>
}

export type { VillageImportResult }