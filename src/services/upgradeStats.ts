import { fold } from '../utils/Fold'
import type { GameDataEntry } from './gameData'

export type StatDetail = { label: string; value: string }
export type UpgradeStats = {
    hp?: number; hpNext?: number; hpDelta?: number
    dps?: number; dpsNext?: number; dpsDelta?: number
    details: StatDetail[]
}

/** Données connues, dans l'ordre d'affichage (comme l'écran d'amélioration du jeu). */
const KNOWN: { label: string; pattern: RegExp; unit?: string }[] = [
    { label: 'Portée', pattern: /^(range|portee|attackrange)$/, unit: 'cases' },
    { label: 'Cibles', pattern: /^(targets|target|cibles|cible)$/ },
    { label: 'Dégâts par attaque', pattern: /^(damageperhit|damageperattack|degatsparattaque|degatsparcoup|damage)$/ },
    { label: 'Vitesse d’attaque', pattern: /^(attackspeed|vitessedattaque)$/ },
    { label: 'Cible préférée', pattern: /^(favoritetarget|favouritetarget|preferredtarget|preferredtargets|ciblepreferee)$/ },
    { label: 'Rayon des dégâts', pattern: /^(damageradius|splashradius|rayondedegats)$/, unit: 'cases' },
    { label: 'Portée minimale', pattern: /^(minimumrange|minrange|porteeminimale)$/, unit: 'cases' },
    { label: 'Vitesse de déplacement', pattern: /^(movementspeed|movespeed|vitessededeplacement|speed)$/ },
    { label: 'Place occupée', pattern: /^(housingspace|housing|placeoccupee|placeoccupe)$/ },
    { label: 'Récupération de santé', pattern: /^(healthrecovery|recuperationdesante|healthregen)$/ },
    { label: 'Type de dégâts', pattern: /^(damagetype|typededegats|attacktype|typedattaque|damagestyle)$/ },
]
const HP = /^(hitpoints|hp|health|pointsdevie)$/
const DPS = /^(dps|damagepersecond|dpsoreffect|degatsparseconde)$/
/** Champs déjà montrés ailleurs (coût, durée, niveau…) : ils ne doivent pas apparaître dans « autres données ». */
const HIDDEN = /cost|price|cout|time|temps|unlock|deblocage|hitpoint|^hp|health|damagepersecond|dps|level|niveau|pointsdevie|degatsparseconde|townhall|hdv|^name|^nom|image|icon|description|resource|ressource|category|categorie|^size$|taille|width|height|largeur|hauteur|^type$|footprint/

function numeric(raw: unknown): number | undefined {
    if (raw === null || raw === undefined || typeof raw === 'object') return undefined
    const parsed = typeof raw === 'number' ? raw : Number(String(raw).replace(/[^0-9.,-]/g, '').replace(',', '.'))
    return Number.isFinite(parsed) ? parsed : undefined
}
function readNumber(entries: [string, unknown][], pattern: RegExp): number | undefined {
    for (const [key, raw] of entries) {
        if (!pattern.test(fold(key))) continue
        if (fold(key) === 'dpsoreffect' && typeof raw === 'string' && !/dps/i.test(raw)) continue
        const value = numeric(raw)
        if (value !== undefined) return value
    }
    return undefined
}

/** Traduction française des valeurs renvoyées par les données du jeu (anglais). */
const VALUES: Record<string, string> = {
    ground: 'Sol', air: 'Air', groundandair: 'Sol et air', airandground: 'Sol et air', groundair: 'Sol et air',
    singletarget: 'Cible unique', areadamage: 'Dégâts de zone', splashdamage: 'Dégâts de zone', area: 'Zone', splash: 'Zone',
    all: 'Toutes', any: 'Toutes', alltargets: 'Toutes', defenses: 'Défenses', defense: 'Défenses', resources: 'Ressources',
    walls: 'Remparts', none: 'Aucune', melee: 'Mêlée', ranged: 'Distance', fast: 'Rapide', veryfast: 'Très rapide',
    medium: 'Moyenne', slow: 'Lente', veryslow: 'Très lente', buildings: 'Bâtiments', troops: 'Troupes', heroes: 'Héros',
    groundtroops: 'Troupes terrestres', airtroops: 'Troupes aériennes', nearestbuilding: 'Bâtiment le plus proche',
    random: 'Aléatoire', yes: 'Oui', no: 'Non', true: 'Oui', false: 'Non', normal: 'Normal', high: 'Élevé', low: 'Faible',
    veryhigh: 'Très élevé', verylow: 'Très faible', instant: 'Instantané', physical: 'Physique', magic: 'Magique',
    fire: 'Feu', ice: 'Glace', poison: 'Poison', lightning: 'Foudre', explosive: 'Explosif', defensivebuildings: 'Bâtiments défensifs',
    resourcebuildings: 'Bâtiments de ressources', armybuildings: 'Bâtiments militaires', solid: 'Solide',
}
const WORDS: Record<string, string> = {
    ground: 'sol', air: 'air', and: 'et', or: 'ou', single: 'unique', target: 'cible', targets: 'cibles', area: 'zone',
    damage: 'dégâts', defenses: 'défenses', defense: 'défense', resources: 'ressources', all: 'toutes', any: 'toutes',
    buildings: 'bâtiments', building: 'bâtiment', walls: 'remparts', troops: 'troupes', troop: 'troupe', heroes: 'héros', tiles: 'cases', tile: 'case',
    seconds: 's', second: 's', sec: 's', minutes: 'min', minute: 'min', hours: 'h', hour: 'h', days: 'j', day: 'j',
    only: 'uniquement', none: 'aucune', fast: 'rapide', slow: 'lente', medium: 'moyenne', very: 'très', melee: 'mêlée', ranged: 'distance',
    per: 'par', of: 'de', the: 'le', with: 'avec', to: 'à', in: 'dans', on: 'sur', up: 'jusqu’à', nearest: 'le plus proche',
    random: 'aléatoire', high: 'élevé', low: 'faible', normal: 'normal', instant: 'instantané', stun: 'étourdissement',
}
function translateValue(text: string): string {
    const exact = VALUES[fold(text)]
    if (exact) return exact
    const out = text.replace(/[A-Za-z]+/g, word => WORDS[word.toLowerCase()] ?? word)
    return out === text ? text : out.charAt(0).toUpperCase() + out.slice(1)
}

/** Libellés français des champs « autres données ». */
const LABELS: Record<string, string> = {
    radius: 'Rayon', attackradius: 'Rayon d’attaque', hitspeed: 'Cadence de tir', attackcooldown: 'Délai entre attaques',
    capacity: 'Capacité', storagecapacity: 'Capacité de stockage', goldcapacity: 'Capacité d’or', elixircapacity: 'Capacité d’élixir',
    darkelixircapacity: 'Capacité d’élixir noir', production: 'Production', productionperhour: 'Production par heure',
    hourlyproduction: 'Production par heure', troopcapacity: 'Capacité de troupes', spellcapacity: 'Capacité de sorts',
    numberofunits: 'Nombre d’unités', unitcount: 'Nombre d’unités', amount: 'Quantité', count: 'Nombre', duration: 'Durée',
    effectduration: 'Durée de l’effet', boost: 'Bonus', size: 'Taille', width: 'Largeur', height: 'Hauteur', lifetime: 'Durée de vie',
    healingpersecond: 'Soins par seconde', healingradius: 'Rayon de soins', heal: 'Soins', healing: 'Soins', stun: 'Étourdissement',
    spelldamage: 'Dégâts du sort', ammo: 'Munitions', numberofshots: 'Nombre de tirs', shots: 'Nombre de tirs', burstsize: 'Salve',
    damagereduction: 'Réduction des dégâts', damageincrease: 'Augmentation des dégâts', speedincrease: 'Bonus de vitesse',
    attackspeedincrease: 'Bonus de vitesse d’attaque', unitsspawned: 'Unités invoquées', spawnedunits: 'Unités invoquées',
    triggerradius: 'Rayon de déclenchement', triggerrange: 'Portée de déclenchement', damageperhit: 'Dégâts par attaque',
}
/** Repli : traduit mot par mot les clés inconnues au lieu de les afficher en anglais. */
const KEY_WORDS: Record<string, string> = {
    damage: 'dégâts', dmg: 'dégâts', hit: 'coup', hits: 'coups', speed: 'vitesse', range: 'portée', minimum: 'minimale', min: 'min',
    maximum: 'maximale', max: 'max', radius: 'rayon', attack: 'attaque', attacks: 'attaques', movement: 'déplacement', move: 'déplacement',
    health: 'santé', hitpoints: 'points de vie', regen: 'régénération', regeneration: 'régénération', recovery: 'récupération',
    per: 'par', second: 'seconde', seconds: 'secondes', sec: 's', minute: 'minute', hour: 'heure', hourly: 'par heure', day: 'jour',
    time: 'temps', training: 'entraînement', upgrade: 'amélioration', build: 'construction', cost: 'coût', level: 'niveau', levels: 'niveaux',
    spawn: 'invocation', spawned: 'invoquées', spawns: 'invocations', unit: 'unité', units: 'unités', number: 'nombre', count: 'nombre',
    capacity: 'capacité', storage: 'stockage', production: 'production', wall: 'rempart', walls: 'remparts', bonus: 'bonus', stun: 'étourdissement',
    freeze: 'gel', duration: 'durée', delay: 'délai', trigger: 'déclenchement', target: 'cible', targets: 'cibles', preferred: 'préférée',
    favorite: 'préférée', splash: 'zone', area: 'zone', space: 'place', housing: 'logement', heal: 'soins', healing: 'soins',
    rate: 'cadence', interval: 'intervalle', shield: 'bouclier', charge: 'charge', boost: 'bonus', effect: 'effet', increase: 'augmentation',
    reduction: 'réduction', troop: 'troupe', troops: 'troupes', spell: 'sort', spells: 'sorts', hero: 'héros', ability: 'capacité',
    projectile: 'projectile', blast: 'explosion', tiles: 'cases', tile: 'case', cooldown: 'récupération', percent: 'pourcentage',
    total: 'total', resource: 'ressource', resources: 'ressources', loot: 'butin', gold: 'or', elixir: 'élixir', dark: 'noir', ammo: 'munitions',
    shots: 'tirs', shot: 'tir', rage: 'rage', jump: 'saut', size: 'taille', width: 'largeur', height: 'hauteur', lifetime: 'durée de vie',
    life: 'vie', ground: 'sol', air: 'air', and: 'et', or: 'ou', of: 'de', the: 'le', min_: 'min', first: 'premier', second_: 'second',
    speedup: 'accélération', multiplier: 'multiplicateur', limit: 'limite', limits: 'limites', capacities: 'capacités', slots: 'emplacements',
    slot: 'emplacement', weight: 'poids', stats: 'statistiques', info: 'infos', type: 'type', mode: 'mode', value: 'valeur',
}
function pretty(key: string) {
    const words = key.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase().split(/\s+/)
    const text = words.map(word => KEY_WORDS[word] ?? word).join(' ')
    return text.charAt(0).toUpperCase() + text.slice(1)
}
function toText(raw: unknown, unit?: string): string | null {
    if (raw === null || raw === undefined || typeof raw === 'object') return null
    const text = typeof raw === 'number' ? raw.toLocaleString('fr-FR') : translateValue(String(raw).trim())
    if (!text || text.length > 40) return null
    return unit && /^[\d.,]+$/.test(text) ? `${text} ${unit}` : text
}

/** Statistiques d'un élément au niveau donné, avec le gain vers le niveau suivant. */
export function getUpgradeStats(entry: GameDataEntry | undefined, level: number, maxDetails = 10): UpgradeStats | null {
    if (!entry) return null
    const records = (entry.tables ?? []).flatMap(table => table.records ?? []) as unknown as Record<string, unknown>[]
    const current = records.find(record => Number(record.level) === level)
    const next = records.find(record => Number(record.level) === level + 1)
    const currentEntries = Object.entries(current ?? {})
    const nextEntries = Object.entries(next ?? {})
    const factEntries = Object.entries(entry.facts ?? {}) as [string, unknown][]
    // Les valeurs du niveau passent avant les faits généraux de l'élément.
    const sources = [...currentEntries, ...factEntries]

    const hp = readNumber(sources, HP)
    const hpNext = readNumber(nextEntries, HP)
    const dps = readNumber(sources, DPS)
    const dpsNext = readNumber(nextEntries, DPS)

    const used = new Set<string>()
    const details: StatDetail[] = []
    for (const known of KNOWN) {
        const found = sources.find(([key]) => !used.has(key) && known.pattern.test(fold(key)))
        if (!found) continue
        const text = toText(found[1], known.unit)
        if (!text) continue
        used.add(found[0])
        details.push({ label: known.label, value: text })
    }
    for (const [key, raw] of sources) {
        if (details.length >= maxDetails) break
        if (used.has(key) || HIDDEN.test(fold(key)) || HP.test(fold(key)) || DPS.test(fold(key))) continue
        const text = toText(raw)
        if (!text) continue
        used.add(key)
        details.push({ label: LABELS[fold(key)] ?? pretty(key), value: text })
    }
    return {
        hp, hpNext, hpDelta: hp !== undefined && hpNext !== undefined ? hpNext - hp : undefined,
        dps, dpsNext, dpsDelta: dps !== undefined && dpsNext !== undefined ? dpsNext - dps : undefined,
        details: details.slice(0, maxDetails),
    }
}
