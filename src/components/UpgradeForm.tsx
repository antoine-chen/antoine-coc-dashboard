import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { PlayerItemLevel, Upgrade, UpgradeCategory } from '../types'
import { UPGRADE_CATALOG } from '../data/catalog'
import { upgradeImageCandidates } from '../data/assets'
import { getCachedImage, markImageFailed, markImageLoaded } from '../data/imageCache'
import { findUpgradeGameInfo, getLoadedGameData, hasGameDataEntry, loadGameData } from '../services/gameData'
import type { GameDataEntry, GameDataFile, GameDataKind } from '../services/gameData'
import { fold } from '../utils/Fold'
import { getUpgradeStats } from '../services/upgradeStats'
import { FactGrid, StatsGrid } from './UpgradeStatsGrid'

type Props = { initial?: Upgrade | null; mode: 'worker' | 'laboratory'; townHallLevel?: number | null; playerLevels?: PlayerItemLevel[]; hasVillageImport?: boolean; onSave: (upgrade: Upgrade) => void; onCancel: () => void }
type Filter = UpgradeCategory | 'all' | 'defense' | 'buildings' | 'traps'
const WORKER_CATEGORIES: UpgradeCategory[] = ['building', 'hero']
const LAB_CATEGORIES: UpgradeCategory[] = ['troop', 'spell', 'siege', 'brigade']
const WORKER_KINDS: GameDataKind[] = ['buildings', 'traps', 'heroes', 'guardians']
const LAB_KINDS: GameDataKind[] = ['troops', 'spells', 'squads']
const WORKER_FILTERS: { value: Filter; label: string }[] = [{ value: 'all', label: 'Tout' }, { value: 'defense', label: 'Défenses' }, { value: 'hero', label: 'Héros' }, { value: 'buildings', label: 'Bâtiments' }, { value: 'traps', label: 'Pièges' }]
const LAB_FILTERS: { value: Filter; label: string }[] = [{ value: 'all', label: 'Tout' }, { value: 'troop', label: 'Troupes' }, { value: 'spell', label: 'Sorts' }, { value: 'siege', label: 'Siège' }, { value: 'brigade', label: 'Brigades' }]
const EMPTY_LEVELS: PlayerItemLevel[] = []
const MAX_ROWS = 40

function isGuardian(name: string) { return ['artilleuse', 'destructeur', 'bucheur'].includes(fold(name)) }

const CatalogImage = memo(function CatalogImage({ name, category, level }: { name: string; category: UpgradeCategory; level?: number | null }) {
  const candidates = useMemo(() => upgradeImageCandidates(name, category, level), [name, category, level])
  const cacheKey = candidates[0] ?? ''
  const [imageIndex, setImageIndex] = useState(() => getCachedImage(cacheKey).index)
  const [failed, setFailed] = useState(() => candidates.length === 0 || getCachedImage(cacheKey).failed)
  return <span className="suggestion-image-wrap">
    {failed ? <span className="unknown-image">?</span> : <img src={candidates[imageIndex] ?? candidates[0]} alt="" loading="lazy" decoding="async" fetchPriority="low" onLoad={() => markImageLoaded(cacheKey, imageIndex)} onError={() => { if (imageIndex < candidates.length - 1) setImageIndex(current => current + 1); else { markImageFailed(cacheKey); setFailed(true) } }} />}
    </span>
})

// 12 = 12 jours ; 12.23 = 12 j 23 h ; 12.23.40 = 12 j 23 h 40 min ; 0.6 = 6 h.
function durationToMinutes(raw: string): number {
  const value = raw.trim().replace(',', '.')
  if (!/^\d{1,3}(?:\.\d{1,2}){0,2}$/.test(value)) return NaN
  const [daysText, hoursText, minutesText] = value.split('.')
  const days = Number(daysText)
  const hours = hoursText === undefined ? 0 : Number(hoursText)
  const minutes = minutesText === undefined ? 0 : Number(minutesText)
  if (days > 365 || hours > 23 || minutes > 59) return NaN
  return (days * 24 + hours) * 60 + minutes
}
export function minutesToDuration(minutes?: number | null) {
  if (!minutes || minutes <= 0) return ''
  const total = Math.round(minutes)
  if (total < 1) return ''
  const days = Math.floor(total / 1440)
  const hours = Math.floor((total % 1440) / 60)
  const mins = total % 60
  const pad = (value: number) => String(value).padStart(2, '0')
  if (mins) return `${days}.${pad(hours)}.${pad(mins)}`
  if (days) return hours ? `${days}.${pad(hours)}` : String(days)
  return `0.${hours}`
}
export function durationLabelOf(duration: string) {
  const total = durationToMinutes(duration)
  if (!Number.isFinite(total) || total <= 0) return '—'
  const days = Math.floor(total / 1440)
  const hours = Math.floor((total % 1440) / 60)
  const mins = total % 60
  return [days ? `${days}j` : '', hours ? `${hours}h` : '', mins ? `${mins}min` : ''].filter(Boolean).join(' ')
}

const apiNames: Record<string, string> = {
  Barbarian:'Barbare', Archer:'Archère', Giant:'Géant', Goblin:'Gobelin', 'Wall Breaker':'Sapeur', Balloon:'Ballon', Wizard:'Sorcier', Healer:'Guérisseuse', Dragon:'Dragon', 'P.E.K.K.A':'P.E.K.K.A', 'Baby Dragon':'Bébé dragon', Miner:'Mineur', 'Electro Dragon':'Électro-dragon', Yeti:'Yéti', 'Hog Rider':'Chevaucheur de cochon', Valkyrie:'Valkyrie', Golem:'Golem', Witch:'Sorcière', 'Lava Hound':'Molosse de lave', Minion:'Gargouille', Bowler:'Bouliste', 'Ice Golem':'Golem de glace', Headhunter:'Chasseuse de tête', 'Electro Titan':'Électro-titanide', 'Apprentice Warden':'Apprenti gardien', 'Root Rider':'Lancier', 'Dragon Rider':'Chevaucheur de dragon', Druid:'Druide', Thrower:'Cyclope', Cyclops:'Cyclope', 'Meteor Golem':'Golem météorique', 'Ruin Witch':'Sorcière des ruines', 'Sky Wagon':'Fourgon céleste', 'Rubble Riser':'Rubble Riser', Furnace:'Fournaise',
  'Lightning Spell':'Sort de foudre', 'Healing Spell':'Guérison', 'Rage Spell':'Rage', 'Jump Spell':'Saut', 'Freeze Spell':'Gel', 'Clone Spell':'Clone', 'Invisibility Spell':'Invisibilité', 'Recall Spell':'Rappel', 'Poison Spell':'Poison', 'Earthquake Spell':'Séisme', 'Haste Spell':'Précipitation', 'Skeleton Spell':'Squelettes', 'Bat Spell':'Chauve-souris', 'Overgrowth Spell':'Floraison', 'Revive Spell':'Résurrection', 'Totem Spell':'Totem', Totem:'Totem', 'Ice Block Spell':'Bloc de glace squelettique',
  'Barbarian King':'Roi des barbares', 'Archer Queen':'Reine des archers', 'Grand Warden':'Gardien éternel', 'Royal Champion':'Championne royale', 'Minion Prince':'Prince gargouille', 'Dragon Duke':'Duc draconique', Longshot:'Artilleuse', Smasher:'Destructeur', Logger:'Bûcheur',
  Cannon:'Canon', 'Ricochet Cannon':'Canon à ricochet', 'Multi-Archer Tower':'Tour multi-archères', 'Multi Gear Tower':'Tour multi-équipée', 'Multi-Gear Tower':'Tour multi-équipée', 'Inferno Artillery':'Artillerie infernale', 'Super Wizard Tower':'Tour de super sorciers', 'Firecracker Tower':'Tour artificière', Firespitter:'Cracheur de feu', 'Revenge Tower':'Tour vengeuse', 'Spiky Tower':'Tour à piques', 'Spell Tower':'Tour runique', 'Archer Tower':'Tour d’archers', Mortar:'Mortier', 'Air Defense':'Défense antiaérienne', 'Hidden Tesla':'Tesla camouflée', 'Wizard Tower':'Tour de sorciers', 'Inferno Tower':'Tour de l’enfer', 'X-Bow':'Arc-X', 'Eagle Artillery':'Aigle artilleur', Scattershot:'Catapulte erratique', Monolith:'Monolithe', Wall:'Rempart', 'Town Hall':'Hôtel de ville', 'Clan Castle':'Château de clan', 'Army Camp':'Camp militaire', 'Gold Storage':'Réserve d’or', 'Elixir Storage':'Réserve d’élixir', 'Dark Elixir Storage':'Réserve d’élixir noir', 'Gold Mine':'Mine d’or', 'Elixir Collector':'Extracteur d’élixir', 'Dark Elixir Drill':'Foreuse d’élixir noir', 'Pet House':'Maison des animaux', 'Bomb Tower':'Tour à bombes', 'Air Sweeper':'Propulseur d’air', Barracks:'Caserne', 'Dark Barracks':'Caserne noire', 'Spell Factory':'Usine de sorts', 'Dark Spell Factory':'Usine de sorts noirs', Workshop:'Atelier', Forge:'Forge', Blacksmith:'Forge', 'Hero Hall':'Bâtiment de héros', 'Builder Hut':'Cabane d’ouvrier', "Builder's Hut":'Cabane d’ouvrier', 'Squad Barracks':'Caserne des brigades', 'Crafting Station':'Établi de défenses', 'Guardian Building':'Autel des gardiens', 'Giant Bomb':'Bombe géante', 'Air Bomb':'Bombe aérienne', 'Seeking Air Mine':'Mine chercheuse', 'Spring Trap':'Piège à ressort', 'Skeleton Trap':'Piège squelettique', 'Goblin Trap':'Cabane de gobelin', 'Tornado Trap':'Piège tornade', 'Giga Bomb':'Bombe giga', Bomb:'Bombe', 'Crafted Defense':'Défense artisanale', 'Rocket Balloon':'Ballon à propulsion', 'Inferno Dragon':'Dragon de l’enfer', 'Ice Hound':'Molosse de glace', 'Wall Wrecker':'Démolisseur', 'Battle Blimp':'Dirigeable de combat', 'Log Launcher':'Lance-bûches', 'Siege Barracks':'Casernes de siège', 'Stone Slammer':'Broyeur de pierres', 'Flame Flinger':'Catapulte d’esprits', 'Battle Drill':'Foreuse de combat', 'Troop Launcher':'Lance-troupes', 'Siege Machine':'Engin de siège'
}
const brigadeNames: Record<string, string> = {
  'Brigade Barbares et archères':'Barch Squad', 'Brigade Géants et sorciers':'Giant Wizard Squad', 'Brigade Sapeurs':'Wall Breaker Squad', 'Brigade Gargouilles':'Minion Squad', 'Brigade Ballons':'Balloon Squad', 'Brigade Golems et sorcières':'Golem Witch Squad', 'Brigade Chevaucheurs de cochon':'Hog Rider Squad', 'Brigade Mineurs':'Miner Squad', 'Brigade Guérisseuses':'Healer Squad', 'Brigade P.E.K.K.A titanide':'P.E.K.K.A Titan Squad', 'Brigade Dragons':'Dragon Squad', 'Brigade Bébés dragons':'Baby Dragon Squad'
}

// Traduction français → anglais indexée une seule fois (avant : parcours de ~300 entrées avec fold() à chaque appel).
const frenchToEnglish = new Map<string, string>()
for (const [english, french] of Object.entries(apiNames)) {
  const key = fold(french)
  if (!frenchToEnglish.has(key)) frenchToEnglish.set(key, english)
}
const preferredNames: Record<string, string> = {
  'Cabane d’ouvrier': "Builder's Hut", 'Tour multi-équipée': 'Multi-Gear Tower', 'Précipitation': 'Haste Spell', 'Surcroissance': 'Overgrowth Spell', 'Floraison': 'Overgrowth Spell', 'Bloc de glace squelettique': 'Ice Block Spell', 'Totem': 'Totem Spell', 'Cyclope': 'Thrower', 'Sort héroïque': 'Heroic Spell',
  'Catapulte d’esprits': 'Flame Flinger', 'Fourgon céleste': 'Sky Wagon',
  'Lance-troupes': 'Troop Launcher', 'Caserne des brigades': 'Squad Barracks',
  'Démolisseur': 'Wall Wrecker', 'Molosse de lave': 'Lava Hound',
}

// Index des niveaux du joueur : recherche O(1) au lieu de filtrer des centaines de niveaux pour chaque élément du catalogue.
type LevelIndex = { levels: PlayerItemLevel[]; byDisplay: Map<string, number[]>; byRaw: Map<string, number[]>; cache: Map<string, PlayerItemLevel[]> }
function pushIndex(map: Map<string, number[]>, key: string, value: number) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}
function buildLevelIndex(levels: PlayerItemLevel[]): LevelIndex {
  const byDisplay = new Map<string, number[]>()
  const byRaw = new Map<string, number[]>()
  levels.forEach((level, position) => {
    pushIndex(byDisplay, fold(apiNames[level.name] ?? level.name), position)
    pushIndex(byRaw, fold(level.name), position)
  })
  return { levels, byDisplay, byRaw, cache: new Map() }
}
function sameItems(a: PlayerItemLevel[] | undefined, b: PlayerItemLevel[] | undefined) {
  if (a === b) return true
  if (!a || !b || a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}
function getLevels(itemName: string, index: LevelIndex, category?: UpgradeCategory) {
  const cacheKey = `${category ?? ''}|${itemName}`
  const cached = index.cache.get(cacheKey)
  if (cached) return cached
  const englishName = category ? dataName(itemName, category) : itemName
  const positions = new Set<number>([...(index.byDisplay.get(fold(itemName)) ?? []), ...(index.byRaw.get(fold(englishName)) ?? [])])
  const result = [...positions].sort((a, b) => a - b).map(position => index.levels[position])
      .filter(level => category !== 'building' || level.village !== 'builder-base')
      .sort((a, b) => b.level - a.level)
  index.cache.set(cacheKey, result)
  return result
}
function getLevel(itemName: string, index: LevelIndex, category?: UpgradeCategory) {
  return getLevels(itemName, index, category)[0]
}
function isBuildingAvailableAtTownHall(name: string, level?: number | null): boolean {
  if (!level) return true
  if (name === 'Aigle artilleur') return level >= 11 && level <= 16
  if (name === 'Artillerie infernale') return level === 17
  const requirements: Record<string, number> = {
    'Canon à ricochet': 16, 'Tour multi-archères': 16, 'Tour multi-équipée': 17,
    'Tour artificière': 19, 'Tour vengeuse': 18, 'Tour de super sorciers': 18,
    'Cracheur de feu': 17, 'Tour à piques': 19, 'Tour runique': 15,
    'Monolithe': 15, 'Artillerie infernale': 17,
  }
  return level >= (requirements[name] ?? 1)
}
const DEFENSE_NAMES = new Set(['Canon','Canon à ricochet','Tour d’archers','Tour multi-archères','Tour multi-équipée','Mortier','Défense antiaérienne','Tesla camouflée','Tour de sorciers','Tour de super sorciers','Tour de l’enfer','Arc-X','Aigle artilleur','Artillerie infernale','Catapulte erratique','Tour artificière','Cracheur de feu','Tour vengeuse','Tour à piques','Monolithe','Tour runique','Tour à bombes','Propulseur d’air'])
const TRAP_NAMES = new Set(['Bombe','Bombe géante','Bombe aérienne','Mine chercheuse','Piège à ressort','Piège squelettique','Piège tornade','Bombe giga','Cabane de gobelin'])
function buildingGroup(name: string): 'defense' | 'building' | 'trap' { return TRAP_NAMES.has(name) ? 'trap' : DEFENSE_NAMES.has(name) ? 'defense' : 'building' }
const entryIndexes = new WeakMap<GameDataFile, Map<string, GameDataEntry>>()
function findEntry(file: GameDataFile | undefined, englishName: string): GameDataEntry | undefined {
  if (!file) return undefined
  let index = entryIndexes.get(file)
  if (!index) { index = new Map(file.entries.map(entry => [fold(entry.name), entry])); entryIndexes.set(file, index) }
  return index.get(fold(englishName))
}
export function getCostFact(file: GameDataFile | undefined, englishName: string): { label: string; value: string; resource: 'gold' | 'elixir' | 'dark-elixir' | null } | null {
  const entry = findEntry(file, englishName)
  const pair = Object.entries(entry?.facts ?? {}).find(([key]) => /cost|price|co[uû]t/i.test(key))
  if (!pair) return null
  const key = pair[0].toLowerCase()
  const resource = /dark|black|noir/i.test(key) ? 'dark-elixir' : /elixir/i.test(key) ? 'elixir' : /gold|or/i.test(key) ? 'gold' : null
  return { label: pair[0], value: pair[1], resource }
}
export function getGameEntry(file: GameDataFile | undefined, englishName: string): GameDataEntry | undefined {
  return findEntry(file, englishName)
}
const townHallFactCache = new WeakMap<GameDataFile, Map<string, number | null>>()
function requiredTownHallFromFacts(file: GameDataFile | undefined, englishName: string): number | undefined {
  if (!file) return undefined
  let perFile = townHallFactCache.get(file)
  if (!perFile) { perFile = new Map(); townHallFactCache.set(file, perFile) }
  const cached = perFile.get(englishName)
  if (cached !== undefined) return cached ?? undefined
  const entry = getGameEntry(file, englishName)
  const unlocked = Object.entries(entry?.facts ?? {}).find(([key]) => /unlockedat|deblocage/i.test(fold(key)))?.[1]
  const match = unlocked?.match(/(\d+)/)
  const value = match ? Number(match[1]) : undefined
  perFile.set(englishName, value ?? null)
  return value
}
const MIN_TOWN_HALL: Record<string, number> = {
  'Aigle artilleur': 11, 'Artilleuse': 18, 'Destructeur': 18, 'Bûcheur': 18, 'Canon à ricochet': 16, 'Tour multi-archères': 16,
  'Tour multi-équipée': 17, 'Artillerie infernale': 17, 'Tour de super sorciers': 18,
  'Cracheur de feu': 17, 'Tour artificière': 19, 'Tour vengeuse': 18,
  'Tour à piques': 19, 'Tour runique': 15, 'Monolithe': 15,
}

export function dataKind(category: UpgradeCategory, name?: string): GameDataKind {
  if (category === 'building' && name && TRAP_NAMES.has(name)) return 'traps'
  if (category === 'building') return 'buildings'
  if (category === 'hero') return name && isGuardian(name) ? 'guardians' : 'heroes'
  if (category === 'spell') return 'spells'
  if (category === 'brigade') return 'squads'
  return 'troops'
}
export function dataName(name: string, category: UpgradeCategory): string {
  if (category === 'brigade') return brigadeNames[name] ?? name
  return preferredNames[name] ?? frenchToEnglish.get(fold(name)) ?? name
}
export function resourceOf(name: string | undefined, fallback: 'gold' | 'elixir' | 'dark-elixir' | null) {
  const value = (name ?? '').toLowerCase()
  return /dark|black|noir/.test(value) ? 'dark-elixir' : /elixir/.test(value) ? 'elixir' : /gold|or/.test(value) ? 'gold' : fallback
}
const RESOURCE_LABEL = { gold: 'Or', elixir: 'Élixir', 'dark-elixir': 'Élixir noir' } as const

type CatalogRow = {
  key: string
  item: typeof UPGRADE_CATALOG[number]
  known: PlayerItemLevel | undefined
  isMax: boolean
  unavailable: boolean
  costValue: string | null
  resourceImage: 'gold' | 'elixir' | 'dark-elixir' | null
  durationLabel: string | null
}

function UpgradeFormComponent({ initial, mode, townHallLevel, playerLevels = EMPTY_LEVELS, hasVillageImport = false, onSave, onCancel }: Props) {
  const allowed = mode === 'worker' ? WORKER_CATEGORIES : LAB_CATEGORIES
  const filters = mode === 'worker' ? WORKER_FILTERS : LAB_FILTERS
  const [search, setSearch] = useState(initial?.name ?? '')
  // Garde la saisie instantanée et décale le recalcul du catalogue, plus coûteux sur mobile.
  const deferredSearch = useDeferredValue(search)
  const [selectedItem, setSelectedItem] = useState<{ name: string; category: UpgradeCategory; playerItemId?: string } | null>(initial ? { name: initial.name, category: initial.category, playerItemId: initial.playerItemId } : null)
  const [categoryFilter, setCategoryFilter] = useState<Filter>('all')
  const [duration, setDuration] = useState(minutesToDuration(initial?.durationMinutes))
  const [durationEdited, setDurationEdited] = useState(Boolean(initial?.manualDuration))
  const [selectedLevels, setSelectedLevels] = useState<{ from?: number; to?: number }>({ from: initial?.levelFrom, to: initial?.levelTo })
  const [error, setError] = useState('')
  // Les données déjà téléchargées (préchargement) sont disponibles dès le premier rendu : plus de double calcul.
  const [gameData, setGameData] = useState<Partial<Record<GameDataKind, GameDataFile>>>(() => {
    const ready: Partial<Record<GameDataKind, GameDataFile>> = {}
    for (const kind of mode === 'worker' ? WORKER_KINDS : LAB_KINDS) {
      const file = getLoadedGameData(kind)
      if (file) ready[kind] = file
    }
    return ready
  })

  // Le parent recrée le tableau de niveaux à chaque rendu : on garde la même référence tant que son contenu est identique.
  const levelsRef = useRef(playerLevels)
  if (levelsRef.current !== playerLevels && !sameItems(levelsRef.current, playerLevels)) levelsRef.current = playerLevels
  const stableLevels = levelsRef.current
  const levelIndex = useMemo(() => buildLevelIndex(stableLevels), [stableLevels])

  useEffect(() => {
    let cancelled = false
    for (const kind of mode === 'worker' ? WORKER_KINDS : LAB_KINDS) {
      if (getLoadedGameData(kind)) continue
      // Chaque fichier est appliqué dès qu'il arrive, sans attendre le plus lent.
      loadGameData(kind).then(file => {
        if (!cancelled) setGameData(current => current[kind] === file ? current : { ...current, [kind]: file })
      }).catch(() => undefined)
    }
    return () => { cancelled = true }
  }, [mode])

  const suggestions = useMemo(() => {
    const query = fold(deferredSearch)
    return UPGRADE_CATALOG.filter(item => {
      if (!allowed.includes(item.category) || (categoryFilter === 'defense' && !(item.category === 'building' && buildingGroup(item.name) === 'defense')) || (categoryFilter === 'buildings' && !(item.category === 'building' && buildingGroup(item.name) === 'building')) || (categoryFilter === 'traps' && !(item.category === 'building' && buildingGroup(item.name) === 'trap')) || (['hero','troop','spell','siege','brigade','building'].includes(categoryFilter) && item.category !== categoryFilter) || !fold(item.name).includes(query)) return false
      if (item.name === 'Rempart' || item.name === 'Sorcier de glace' || item.name === 'Tour de bombardier') return false
      // Masquer les défenses absorbées par les fusions, au lieu de les proposer comme améliorations inexistantes.
      if (mode === 'worker' && townHallLevel) {
        if (item.name === 'Aigle artilleur' && townHallLevel >= 17) return false
        if (!hasVillageImport && item.name === 'Canon' && townHallLevel >= 17) return false
        if (!hasVillageImport && (item.name === 'Tour d’archers' || item.name === 'Catapulte erratique') && townHallLevel >= 19) return false
        if (item.name === 'Artillerie infernale' && townHallLevel >= 18) return false
      }
      if (mode === 'worker' && item.category === 'building' && !isBuildingAvailableAtTownHall(item.name, townHallLevel)) return false
      const minTownHall = MIN_TOWN_HALL[item.name] ?? requiredTownHallFromFacts(gameData[dataKind(item.category, item.name)], dataName(item.name, item.category))
      if (townHallLevel && minTownHall && townHallLevel < minTownHall) return false
      // Avec un village importé, le profil est la source de vérité : une défense absente a été fusionnée ou n'existe pas dans ce village.
      if (mode === 'worker' && hasVillageImport && item.category === 'building' && !getLevel(item.name, levelIndex, item.category)) return false
      // Les brigades/squads se débloquent de TH8 à TH19, mais leurs améliorations labo commencent uniquement à TH19.
      if (item.category === 'brigade' && (townHallLevel ?? 0) < 19) return false
      // Les super troupes partagent le niveau de leur troupe de base : elles ne sont pas des améliorations séparées.
      if (/^Super /.test(item.name)) return false
      const kind = dataKind(item.category, item.name)
      const englishName = dataName(item.name, item.category)
      if ((item.category === 'troop' || item.category === 'siege') && gameData[kind] && !hasGameDataEntry(gameData[kind], englishName)) return false
      // Les éléments max et non débloqués restent visibles, mais seront désactivés dans la liste.
      return true
    }).map((item, index) => {
      // Calculer une seule fois le statut max de chaque entrée : le recalculer
      // dans le comparateur de tri multipliait les recherches de niveaux par N log N.
      const level = getLevel(item.name, levelIndex, item.category)
      if (!level) return { item, index, isMax: false }
      const file = gameData[dataKind(item.category, item.name)]
      const max = level.maxLevel ?? findUpgradeGameInfo(file, dataName(item.name, item.category), level.level)?.maxLevel
      return { item, index, isMax: Boolean(max && level.level >= max) }
    }).sort((a, b) => Number(a.isMax) - Number(b.isMax) || a.index - b.index).map(({ item }) => item)
  }, [allowed, categoryFilter, deferredSearch, townHallLevel, levelIndex, mode, gameData, hasVillageImport])

  // Lignes visibles préparées une seule fois (40 maximum) : plus aucun calcul lourd pendant le rendu.
  const rows = useMemo(() => {
    const result: CatalogRow[] = []
    outer: for (const item of suggestions) {
      const instanceLevels = item.category === 'building' ? getLevels(item.name, levelIndex, item.category) : []
      const instances = item.category === 'building' ? Math.max(1, instanceLevels.length) : 1
      for (let instanceIndex = 0; instanceIndex < instances; instanceIndex++) {
        const known = item.category === 'building' ? instanceLevels[instanceIndex] ?? getLevel(item.name, levelIndex, item.category) : getLevel(item.name, levelIndex, item.category)
        const file = gameData[dataKind(item.category, item.name)]
        const englishName = dataName(item.name, item.category)
        const info = known ? findUpgradeGameInfo(file, englishName, known.level) : null
        const max = known?.maxLevel ?? info?.maxLevel
        const isMax = Boolean(known && max && known.level >= max)
        const unavailable = isMax || Boolean(info?.townHallRequired && townHallLevel && info.townHallRequired > townHallLevel)
        const cost = getCostFact(file, englishName)
        const resourceImage = resourceOf(info?.costResource, cost?.resource ?? null)
        const rawCost = info?.cost ?? cost?.value
        const costValue = rawCost !== undefined && Number.isFinite(Number(rawCost)) ? Number(rawCost).toLocaleString('fr-FR') : null
        const durationValue = info?.durationSeconds ? minutesToDuration(info.durationSeconds / 60) : ''
        const durationLabel = durationValue ? durationLabelOf(durationValue) : null
        result.push({ key: `${item.category}-${item.name}-${instanceIndex}`, item, known, isMax, unavailable, costValue, resourceImage, durationLabel })
        if (result.length >= MAX_ROWS) break outer
      }
    }
    return result
  }, [suggestions, levelIndex, gameData, townHallLevel])

  function selectItem(item: typeof UPGRADE_CATALOG[number], instance?: PlayerItemLevel) {
    // La sélection du catalogue ne modifie pas le texte de recherche.
    setSelectedItem({ name: item.name, category: item.category, playerItemId: instance?.instanceId })
    setError('')
    const known = instance ?? getLevel(item.name, levelIndex, item.category)
    const kind = dataKind(item.category, item.name)
    const file = gameData[kind]
    const info = known ? findUpgradeGameInfo(file, dataName(item.name, item.category), known.level) : null
    setSelectedLevels({ from: known?.level, to: known ? known.level + 1 : undefined })
    if (info?.durationSeconds) {
      setDuration(minutesToDuration(info.durationSeconds / 60))
      setDurationEdited(false)
    } else {
      setDuration('')
      setDurationEdited(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const item = selectedItem
    const minutes = durationToMinutes(duration)
    if (!item) { setError('Choisis un élément dans la liste ou « élément non trouvé ».'); return }
    if (!Number.isFinite(minutes) || minutes < 1) { setError('Durée invalide. Exemples : 12 = 12 jours, 12.23 = 12 j 23 h, 12.23.40 = 12 j 23 h 40 min, 0.6 = 6 h (max 23 h et 59 min).'); return }
    const now = Date.now()
    const sameItem = Boolean(initial) && initial!.name === item.name && initial!.category === item.category && initial!.playerItemId === item.playerItemId
    if (initial && sameItem) {
      // Modification d'une amélioration en cours : le timer ne repart pas de zéro.
      if (duration === minutesToDuration(initial.durationMinutes)) {
        // Durée inchangée : on garde tel quel endsAt (aides, boosts et potions déjà appliqués inclus).
        onSave({ ...initial, levelFrom: selectedLevels.from, levelTo: selectedLevels.to, manualDuration: durationEdited || initial.manualDuration })
      } else {
        // Durée modifiée : recalcul depuis le vrai début de l'amélioration.
        onSave({ ...initial, levelFrom: selectedLevels.from, levelTo: selectedLevels.to, durationMinutes: minutes, endsAt: initial.startedAt + minutes * 60000, manualDuration: durationEdited, notifiedBefore: false, notifiedEnd: false, lastReminderAt: undefined })
      }
      return
    }
    // Nouvelle amélioration (ou élément remplacé) : le timer démarre maintenant.
    onSave({ id: initial?.id ?? crypto.randomUUID(), name: item.name, category: item.category, playerItemId: item.playerItemId, levelFrom: selectedLevels.from, levelTo: selectedLevels.to, durationMinutes: minutes, startedAt: now, endsAt: now + minutes * 60000, status: 'active', manualDuration: durationEdited })
  }

  const selectedFile = selectedItem ? gameData[dataKind(selectedItem.category, selectedItem.name)] : undefined
  const selectedEntry = selectedItem ? getGameEntry(selectedFile, dataName(selectedItem.name, selectedItem.category)) : undefined
  const selectedStats = useMemo(() => selectedItem ? getUpgradeStats(selectedEntry, selectedLevels.from ?? 1) : null, [selectedItem, selectedEntry, selectedLevels.from])
  const selectedKnownLevel = selectedItem ? stableLevels.find(level => level.instanceId === selectedItem.playerItemId) ?? getLevel(selectedItem.name, levelIndex, selectedItem.category) : undefined
  const selectedUpgradeInfo = selectedItem && selectedKnownLevel ? findUpgradeGameInfo(selectedFile, dataName(selectedItem.name, selectedItem.category), selectedKnownLevel.level) : null
  const selectedCostFact = selectedItem ? getCostFact(selectedFile, dataName(selectedItem.name, selectedItem.category)) : null
  const selectedCostValue = selectedUpgradeInfo?.cost ?? selectedCostFact?.value
  const selectedResource = resourceOf(selectedUpgradeInfo?.costResource, selectedCostFact?.resource ?? null)
  const selectedCostLabel = selectedCostValue !== undefined && Number.isFinite(Number(selectedCostValue)) ? Number(selectedCostValue).toLocaleString('fr-FR') : '—'
  const selectedFacts: { label: string; value: string }[] = []
  if (selectedKnownLevel) selectedFacts.push({ label: 'Niveau actuel', value: selectedUpgradeInfo?.maxLevel ? `${selectedKnownLevel.level} / ${selectedUpgradeInfo.maxLevel}` : String(selectedKnownLevel.level) })
  if (selectedUpgradeInfo?.townHallRequired) selectedFacts.push({ label: 'HDV requis', value: `HDV ${selectedUpgradeInfo.townHallRequired}` })

  return <form className="uf" onSubmit={submit}>
    {/* Colonne gauche : liste façon écran d'amélioration du jeu */}
    <section className="uf-list">
      <div className="uf-list-head"><strong>Choisir une amélioration</strong><small>{Math.min(suggestions.length, MAX_ROWS)} / {suggestions.length}</small></div>
      <input className="uf-search" autoComplete="off" value={search} onChange={event => { setSearch(event.target.value); setSelectedItem(null); setSelectedLevels({}); setError('') }} placeholder={mode === 'worker' ? 'Rechercher un bâtiment…' : 'Rechercher une troupe, un sort…'} aria-label="Rechercher" />
      <div className="uf-filters" aria-label="Filtrer par catégorie">
        {filters.map(item => <button type="button" key={item.value} className={categoryFilter === item.value ? 'on' : ''} onClick={() => setCategoryFilter(item.value)}>{item.label}</button>)}
      </div>
      <div className="uf-rows" role="listbox">
        {rows.length ? rows.map(row => {
          const { item, known, isMax, unavailable, costValue, resourceImage, durationLabel } = row
          const selected = selectedItem?.category === item.category && selectedItem?.name === item.name && (selectedItem.playerItemId === known?.instanceId || !selectedItem.playerItemId)
          return <button type="button" disabled={unavailable} title={isMax ? 'Niveau maximum atteint' : ''} className={`uf-row ${selected ? 'is-selected' : ''} ${unavailable ? 'is-off' : ''}`} role="option" aria-selected={selected} key={row.key} onClick={() => selectItem(item, known)}>
            <span className="uf-thumb">
              <span className="uf-img"><CatalogImage name={item.name} category={item.category} level={known?.level} /></span>
              {known ? <b className={isMax ? 'is-max' : ''}>{known.level}</b> : null}
            </span>
            <span className="uf-row-name">{item.name}{isMax ? <small>Niveau maximum</small> : null}</span>
            <span className="uf-row-meta">
              <span className="uf-time">{durationLabel ?? '—'}</span>
              <span className="uf-cost">{costValue ? <>{costValue}{resourceImage && <img src={`/images/resources/${resourceImage}.webp`} alt="" />}</> : '—'}</span>
            </span>
          </button>
        }) : <p className="uf-empty">Aucun résultat. Essaie un autre nom.</p>}
        <button type="button" className="uf-row uf-row-unknown" onClick={() => { const name = mode === 'worker' ? 'Bâtiment non trouvé' : 'Élément de labo non trouvé'; const category = mode === 'worker' ? 'building' : 'troop'; setSelectedItem({ name, category }); setSelectedLevels({}); setError('') }}>
          <span className="uf-img"><span className="unknown-image">?</span></span>
          <span>{mode === 'worker' ? 'Bâtiment non trouvé' : 'Élément de labo non trouvé'}</span>
        </button>
      </div>
    </section>

    {/* Colonne droite : détail de l'élément choisi */}
    <section className="uf-detail">
      <div className="uf-head">
        <div className="uf-head-img">
          {selectedItem ? <span className="uf-img"><CatalogImage key={`${selectedItem.category}-${selectedItem.name}-${selectedLevels.from ?? 0}`} name={selectedItem.name} category={selectedItem.category} level={selectedLevels.from} /></span> : <span className="unknown-image">?</span>}
        </div>
        <div className="uf-head-text">
          <small>{mode === 'worker' ? 'Amélioration ouvrier' : 'Recherche laboratoire'}</small>
          <h3>{selectedItem?.name ?? (initial?.name || 'Sélectionne un élément')}</h3>
          {selectedLevels.from !== undefined && selectedItem && <span>Niveau {selectedLevels.from} → {selectedLevels.to ?? '?'}</span>}
          {selectedItem && <div className="uf-chips">
            <span><b>Temps</b>{durationLabelOf(duration)}</span>
            <span><b>Coût</b>{selectedCostLabel}{selectedResource && <img src={`/images/resources/${selectedResource}.webp`} alt={RESOURCE_LABEL[selectedResource]} />}</span>
          </div>}
        </div>
      </div>

      <label className="uf-duration">Durée (jours.heures.minutes)
        <div className="uf-duration-row">
          <button type="button" aria-label="Retirer une heure" onClick={() => { const minutes = durationToMinutes(duration); setDuration(minutesToDuration(Number.isFinite(minutes) ? Math.max(0, minutes - 60) : 0)); setDurationEdited(true) }}>−</button>
          <input required inputMode="decimal" value={duration} onChange={event => { setDuration(event.target.value); setDurationEdited(true) }} placeholder="12.23.40 = 12j 23h 40min" />
          <button type="button" aria-label="Ajouter une heure" onClick={() => { const minutes = durationToMinutes(duration); setDuration(minutesToDuration((Number.isFinite(minutes) ? minutes : 0) + 60)); setDurationEdited(true) }}>+</button>
        </div>
      </label>

      {selectedItem && <StatsGrid stats={selectedStats} />}
      {selectedItem && <FactGrid items={selectedFacts} />}
      {selectedItem && !selectedStats && selectedFacts.length === 0 && <p className="uf-hint">Aucune donnée détaillée disponible pour cet élément.</p>}

      {mode === 'worker' && !hasVillageImport && <p className="uf-hint">Village non importé : tu peux gérer tes améliorations manuellement. Les niveaux et les bâtiments débloqués ne sont pas vérifiables sans le JSON du village.</p>}
      <p className="uf-hint">La durée est calculée à partir des données du jeu lorsqu’elles sont disponibles.</p>
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="uf-actions"><button className="btn-primary" type="submit">Sauvegarder</button><button className="btn" type="button" onClick={onCancel}>Annuler</button></div>
    </section>
  </form>
}

// Le parent se re-rend toutes les 5 s (horloge) : le formulaire ne doit se recalculer que si ses vraies données changent.
// Les callbacks onSave/onCancel sont volontairement ignorés : ils ne dépendent que du compte/slot, fixes pour une instance (key).
export const UpgradeForm = memo(UpgradeFormComponent, (previous, next) =>
    previous.initial === next.initial
    && previous.mode === next.mode
    && previous.townHallLevel === next.townHallLevel
    && previous.hasVillageImport === next.hasVillageImport
    && sameItems(previous.playerLevels, next.playerLevels))