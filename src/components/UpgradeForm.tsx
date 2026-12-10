import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { PlayerItemLevel, Upgrade, UpgradeCategory } from '../types'
import { UPGRADE_CATALOG } from '../data/catalog'
import { categoryFallback, upgradeImageCandidates } from '../data/assets'
import { findUpgradeGameInfo, hasGameDataEntry, loadGameData } from '../services/gameData'
import type { GameDataFile, GameDataKind } from '../services/gameData'

type Props = { initial?: Upgrade | null; mode: 'worker' | 'laboratory'; townHallLevel?: number | null; playerLevels?: PlayerItemLevel[]; onSave: (upgrade: Upgrade) => void; onCancel: () => void }
const WORKER_CATEGORIES: UpgradeCategory[] = ['building', 'hero']
const LAB_CATEGORIES: UpgradeCategory[] = ['troop', 'spell', 'siege', 'brigade']

function CatalogImage({ name, category, fallback }: { name: string; category: UpgradeCategory; fallback: string }) {
  const candidates = [...upgradeImageCandidates(name, category), fallback]
  const [loading, setLoading] = useState(true)
  const [imageIndex, setImageIndex] = useState(0)
  const [failed, setFailed] = useState(false)
  return <span className="suggestion-image-wrap">
    {loading && !failed && <span className="image-spinner"/>}
    {failed ? <span className="unknown-image">?</span> : <img src={candidates[Math.min(imageIndex, candidates.length - 1)]} alt="" onLoad={() => setLoading(false)} onError={() => { if (imageIndex < candidates.length - 1) setImageIndex(current => current + 1); else { setLoading(false); setFailed(true) } }} />}
    </span>
}

// 3 = 3 jours ; 3.14 = 3 jours et 14 heures ; 0.6 = 6 heures.
function durationToMinutes(raw: string): number {
  const value = raw.trim().replace(',', '.')
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return NaN
  const [daysText, hoursText] = value.split('.')
  const days = Number(daysText)
  const hours = hoursText === undefined ? 0 : Number(hoursText)
  if (hours > 23) return NaN
  return (days * 24 + hours) * 60
}
function minutesToDuration(minutes?: number | null) {
  if (!minutes || minutes <= 0) return ''
  const totalHours = Math.round(minutes / 60)
  const days = Math.floor(totalHours / 24)
  const hours = totalHours % 24
  return days ? (hours ? `${days}.${String(hours).padStart(2, '0')}` : String(days)) : `0.${hours}`
}

const apiNames: Record<string, string> = {
  Barbarian:'Barbare', Archer:'Archère', Giant:'Géant', Goblin:'Gobelin', 'Wall Breaker':'Sapeur', Balloon:'Ballon', Wizard:'Sorcier', Healer:'Guérisseuse', Dragon:'Dragon', 'P.E.K.K.A':'P.E.K.K.A', 'Baby Dragon':'Bébé dragon', Miner:'Mineur', 'Electro Dragon':'Électro-dragon', Yeti:'Yéti', 'Hog Rider':'Chevaucheur de cochon', Valkyrie:'Valkyrie', Golem:'Golem', Witch:'Sorcière', 'Lava Hound':'Molosse de lave', Minion:'Gargouille', Bowler:'Bouliste', 'Ice Golem':'Golem de glace', Headhunter:'Chasseuse de tête', 'Electro Titan':'Électro-titanide', 'Apprentice Warden':'Apprenti gardien', 'Root Rider':'Lancier', 'Dragon Rider':'Chevaucheur de dragon', Druid:'Druide', Thrower:'Cyclope', Cyclops:'Cyclope', 'Meteor Golem':'Golem météorique', 'Ruin Witch':'Sorcière des ruines', 'Sky Wagon':'Fourgon céleste', 'Rubble Riser':'Rubble Riser', Furnace:'Fournaise',
  'Lightning Spell':'Sort de foudre', 'Healing Spell':'Guérison', 'Rage Spell':'Rage', 'Jump Spell':'Saut', 'Freeze Spell':'Gel', 'Clone Spell':'Clone', 'Invisibility Spell':'Invisibilité', 'Recall Spell':'Rappel', 'Poison Spell':'Poison', 'Earthquake Spell':'Séisme', 'Haste Spell':'Précipitation', 'Skeleton Spell':'Squelettes', 'Bat Spell':'Chauve-souris', 'Overgrowth Spell':'Surcroissance', 'Revive Spell':'Résurrection', 'Totem Spell':'Totem', Totem:'Totem', 'Bloom Spell':'Floraison', 'Ice Block Spell':'Bloc de glace squelettique',
  'Barbarian King':'Roi des barbares', 'Archer Queen':'Reine des archers', 'Grand Warden':'Gardien éternel', 'Royal Champion':'Championne royale', 'Minion Prince':'Prince gargouille', 'Dragon Duke':'Duc draconique',
  Cannon:'Canon', 'Ricochet Cannon':'Canon à ricochet', 'Multi-Archer Tower':'Tour multi-archères', 'Multi Gear Tower':'Tour multi-équipée', 'Multi-Gear Tower':'Tour multi-équipée', 'Inferno Artillery':'Artillerie infernale', 'Super Wizard Tower':'Tour de super sorciers', 'Firecracker Tower':'Tour artificière', Firespitter:'Cracheur de feu', 'Revenge Tower':'Tour vengeuse', 'Spiky Tower':'Tour à piques', 'Spell Tower':'Tour runique', 'Archer Tower':'Tour d’archers', Mortar:'Mortier', 'Air Defense':'Défense antiaérienne', 'Hidden Tesla':'Tesla camouflée', 'Wizard Tower':'Tour de sorciers', 'Inferno Tower':'Tour de l’enfer', 'X-Bow':'Arc-X', 'Eagle Artillery':'Aigle artilleur', Scattershot:'Catapulte erratique', Monolith:'Monolithe', Wall:'Rempart', 'Town Hall':'Hôtel de ville', 'Clan Castle':'Château de clan', 'Army Camp':'Camp militaire', 'Gold Storage':'Réserve d’or', 'Elixir Storage':'Réserve d’élixir', 'Dark Elixir Storage':'Réserve d’élixir noir', 'Gold Mine':'Mine d’or', 'Elixir Collector':'Extracteur d’élixir', 'Dark Elixir Drill':'Foreuse d’élixir noir', 'Pet House':'Maison des animaux', 'Bomb Tower':'Tour à bombes', 'Air Sweeper':'Propulseur d’air', Barracks:'Caserne', 'Dark Barracks':'Caserne noire', 'Spell Factory':'Usine de sorts', 'Dark Spell Factory':'Usine de sorts noirs', Workshop:'Atelier', Forge:'Forge', Blacksmith:'Forge', 'Hero Hall':'Bâtiment de héros', 'Builder Hut':'Cabane d’ouvrier', "Builder's Hut":'Cabane d’ouvrier', 'Squad Barracks':'Caserne des brigades', 'Crafting Station':'Établi de défenses', 'Guardian Building':'Autel des gardiens', 'Giant Bomb':'Bombe géante', 'Air Bomb':'Bombe aérienne', 'Seeking Air Mine':'Mine chercheuse', 'Spring Trap':'Piège à ressort', 'Skeleton Trap':'Piège squelettique', 'Goblin Trap':'Cabane de gobelin', 'Tornado Trap':'Piège tornade', 'Giga Bomb':'Bombe giga', Bomb:'Bombe', 'Crafted Defense':'Défense artisanale', 'Rocket Balloon':'Ballon à propulsion', 'Inferno Dragon':'Dragon de l’enfer', 'Ice Hound':'Molosse de glace', 'Wall Wrecker':'Démolisseur', 'Battle Blimp':'Dirigeable de combat', 'Log Launcher':'Lance-bûches', 'Siege Barracks':'Casernes de siège', 'Stone Slammer':'Broyeur de pierres', 'Flame Flinger':'Catapulte d’esprits', 'Battle Drill':'Foreuse de combat', 'Troop Launcher':'Lance-troupes', 'Siege Machine':'Engin de siège'
}
const brigadeNames: Record<string, string> = {
  'Brigade Barbares et archères':'Barch Squad', 'Brigade Géants et sorciers':'Giant Wizard Squad', 'Brigade Sapeurs':'Wall Breaker Squad', 'Brigade Gargouilles':'Minion Squad', 'Brigade Ballons':'Balloon Squad', 'Brigade Golems et sorcières':'Golem Witch Squad', 'Brigade Chevaucheurs de cochon':'Hog Rider Squad', 'Brigade Mineurs':'Miner Squad', 'Brigade Guérisseuses':'Healer Squad', 'Brigade P.E.K.K.A titanide':'P.E.K.K.A Titan Squad', 'Brigade Dragons':'Dragon Squad', 'Brigade Bébés dragons':'Baby Dragon Squad'
}
function fold(value: string) { return value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '') }
function getLevel(itemName: string, levels: PlayerItemLevel[], category?: UpgradeCategory) {
  const englishName = category ? dataName(itemName, category) : itemName
  return levels.find(level => fold(apiNames[level.name] ?? level.name) === fold(itemName) || fold(level.name) === fold(englishName))
}
function dataKind(category: UpgradeCategory, name?: string): GameDataKind {
  if (category === 'building' && name && ['Bombe', 'Bombe géante', 'Bombe aérienne', 'Mine chercheuse', 'Piège à ressort', 'Piège squelettique', 'Piège tornade', 'Bombe giga', 'Cabane de gobelin'].includes(name)) return 'traps'
  if (category === 'building') return 'buildings'
  if (category === 'hero') return 'heroes'
  if (category === 'spell') return 'spells'
  if (category === 'brigade') return 'squads'
  return 'troops'
}
function dataName(name: string, category: UpgradeCategory): string {
  if (category === 'brigade') return brigadeNames[name] ?? name
  const preferred: Record<string, string> = {
    'Cabane d’ouvrier': "Builder's Hut", 'Tour multi-équipée': 'Multi-Gear Tower', 'Précipitation': 'Haste Spell', 'Surcroissance': 'Overgrowth Spell', 'Bloc de glace squelettique': 'Ice Block Spell', 'Floraison': 'Bloom Spell', 'Totem': 'Totem Spell', 'Cyclope': 'Thrower', 'Sort héroïque': 'Heroic Spell',
    'Catapulte d’esprits': 'Flame Flinger', 'Fourgon céleste': 'Sky Wagon',
    'Lance-troupes': 'Troop Launcher', 'Caserne des brigades': 'Squad Barracks',
    'Démolisseur': 'Wall Wrecker', 'Molosse de lave': 'Lava Hound',
  }
  return preferred[name] ?? Object.entries(apiNames).find(([, french]) => fold(french) === fold(name))?.[0] ?? name
}

export function UpgradeForm({ initial, mode, townHallLevel, playerLevels = [], onSave, onCancel }: Props) {
  const allowed = mode === 'worker' ? WORKER_CATEGORIES : LAB_CATEGORIES
  const [search, setSearch] = useState(initial?.name ?? '')
  const [selected, setSelected] = useState<UpgradeCategory | null>(initial?.category ?? null)
  const [duration, setDuration] = useState(minutesToDuration(initial?.durationMinutes))
  const [durationEdited, setDurationEdited] = useState(Boolean(initial?.manualDuration))
  const [selectedLevels, setSelectedLevels] = useState<{ from?: number; to?: number }>({ from: initial?.levelFrom, to: initial?.levelTo })
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [gameData, setGameData] = useState<Partial<Record<GameDataKind, GameDataFile>>>({})
  const selectWrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => { if (!selectWrapRef.current?.contains(event.target as Node)) setOpen(false) }
    const closeEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeEscape)
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeEscape) }
  }, [open])

  useEffect(() => {
    let cancelled = false
    const kinds: GameDataKind[] = mode === 'worker' ? ['buildings', 'traps', 'heroes'] : ['troops', 'spells', 'squads']
    Promise.all(kinds.map(async kind => { try { return [kind, await loadGameData(kind)] as const } catch { return null } })).then(results => {
      if (cancelled) return
      setGameData(current => ({ ...current, ...Object.fromEntries(results.filter((item): item is NonNullable<typeof item> => Boolean(item))) }))
    })
    return () => { cancelled = true }
  }, [mode])

  const suggestions = useMemo(() => UPGRADE_CATALOG.filter(item => {
    if (!allowed.includes(item.category) || !item.name.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))) return false
    if (item.name === 'Rempart' || item.name === 'Sorcier de glace' || item.name === 'Tour de bombardier') return false
    // Les brigades/squads se débloquent de TH8 à TH19, mais leurs améliorations labo commencent uniquement à TH19.
    if (item.category === 'brigade' && (townHallLevel ?? 0) < 19) return false
    // Les super troupes partagent le niveau de leur troupe de base : elles ne sont pas des améliorations séparées.
    if (/^Super /.test(item.name)) return false
    const known = getLevel(item.name, playerLevels, item.category)
    if (item.category === 'troop' || item.category === 'siege') {
      const categoryHasProfileData = UPGRADE_CATALOG.some(candidate => candidate.category === item.category && Boolean(getLevel(candidate.name, playerLevels, candidate.category)))
      if (categoryHasProfileData && !known) return false
    }
    const kind = dataKind(item.category, item.name)
    const englishName = dataName(item.name, item.category)
    if ((item.category === 'troop' || item.category === 'siege') && gameData[kind] && !hasGameDataEntry(gameData[kind], englishName)) return false
    const info = known ? findUpgradeGameInfo(gameData[kind], englishName, known.level) : null
    const maxLevel = known?.maxLevel ?? info?.maxLevel
    if (maxLevel && known && known.level >= maxLevel) return false
    if (info?.townHallRequired && townHallLevel && info.townHallRequired > townHallLevel) return false
    if (item.name === 'Hôtel de ville' && (townHallLevel ?? 0) >= 19) return false
    // Conditions de déblocage confirmées des bâtiments fusionnés et défenses HDV.
    if (item.name === 'Aigle artilleur' && ((townHallLevel ?? 0) < 11 || (townHallLevel ?? 0) >= 17)) return false
    if ((item.name === 'Tour d’archers' || item.name === 'Catapulte erratique') && (townHallLevel ?? 0) >= 19) return false
    if (item.name === 'Établi de défenses') return false
    if (item.name === 'Canon' && (townHallLevel ?? 0) >= 17) return false
    if (item.name === 'Canon à ricochet' && (townHallLevel ?? 0) < 16) return false
    if (item.name === 'Tour multi-archères' && (townHallLevel ?? 0) < 16) return false
    if (item.name === 'Tour multi-équipée' && (townHallLevel ?? 0) < 17) return false
    if (item.name === 'Artillerie infernale' && (townHallLevel ?? 0) !== 17) return false
    if (item.name === 'Tour de super sorciers' && (townHallLevel ?? 0) < 18) return false
    if (item.name === 'Tour artificière' && (townHallLevel ?? 0) < 19) return false
    if (item.name === 'Cracheur de feu' && (townHallLevel ?? 0) < 17) return false
    if (item.name === 'Tour vengeuse' && (townHallLevel ?? 0) < 18) return false
    if (item.name === 'Tour à piques' && (townHallLevel ?? 0) < 19) return false
    if (item.name === 'Tour runique' && (townHallLevel ?? 0) < 15) return false
    if (item.name === 'Monolithe' && (townHallLevel ?? 0) < 15) return false
    if (item.name === 'Tour à sorts' && (townHallLevel ?? 0) < 15) return false
    return true
  }), [allowed, search, townHallLevel, playerLevels, mode, gameData])

  async function selectItem(item: typeof UPGRADE_CATALOG[number]) {
    setSearch(item.name)
    setSelected(item.category)
    setOpen(false)
    setError('')
    const known = getLevel(item.name, playerLevels, item.category)
    const kind = dataKind(item.category, item.name)
    let file = gameData[kind]
    if (!file) { try { const loaded = await loadGameData(kind); file = loaded; setGameData(current => ({ ...current, [kind]: loaded })) } catch { /* La durée reste modifiable manuellement si la source est indisponible. */ } }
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
    const item = UPGRADE_CATALOG.find(entry => entry.name === search && entry.category === selected) ?? (search === 'Bâtiment non trouvé' && selected === 'building' ? { name: search, category: 'building' as const } : search === 'Élément de labo non trouvé' && selected === 'troop' ? { name: search, category: 'troop' as const } : undefined)
    const minutes = durationToMinutes(duration)
    if (!item) { setError('Choisis un élément dans la liste ou « élément non trouvé ».'); return }
    if (!Number.isFinite(minutes) || minutes < 1) { setError('Durée invalide. Exemple : 3 = 3 jours, 3.14 = 3 jours et 14 h, 0.6 = 6 h (maximum 23 h après le point).'); return }
    const now = Date.now()
    onSave({ id: initial?.id ?? crypto.randomUUID(), name: item.name, category: item.category, levelFrom: selectedLevels.from, levelTo: selectedLevels.to, durationMinutes: minutes, startedAt: initial?.startedAt ?? now, endsAt: now + minutes * 60000, status: 'active', manualDuration: durationEdited })
  }

  const fallback = mode === 'worker' ? '/images/unknown-building.svg' : '/images/unknown-lab.svg'
  return <form className="upgrade-form inline-upgrade-form compact-two-field-form" onSubmit={submit}>
    <div className="upgrade-two-fields">
      <div className="field upgrade-search-field">
        <label htmlFor={`upgrade-search-${mode}`}>{mode === 'worker' ? 'Bâtiment à améliorer' : 'Troupe / sort à améliorer'}</label>
        <div className="search-select-wrap" ref={selectWrapRef}>
          <input id={`upgrade-search-${mode}`} autoComplete="off" role="combobox" aria-expanded={open} aria-controls={`upgrade-options-${mode}`} value={search} onFocus={() => setOpen(true)} onChange={event => { setSearch(event.target.value); setSelected(null); setSelectedLevels({}); setOpen(true); setError('') }} placeholder={mode === 'worker' ? 'Rechercher un bâtiment…' : 'Rechercher une troupe, un sort…'} />
          <button type="button" className="search-select-toggle" aria-label="Afficher la liste" onClick={() => setOpen(value => !value)}><span>▾</span></button>
          {open && <div className="suggestion-list compact-suggestion-list" id={`upgrade-options-${mode}`} role="listbox">
            <button type="button" className="not-found-option" onClick={() => { const name = mode === 'worker' ? 'Bâtiment non trouvé' : 'Élément de labo non trouvé'; setSearch(name); setSelected(mode === 'worker' ? 'building' : 'troop'); setSelectedLevels({}); setOpen(false); setError('') }}><img className="unknown-option-image" src={fallback} alt="?"/><span>{mode === 'worker' ? 'Bâtiment non trouvé' : 'Élément de labo non trouvé'}</span></button>
            {suggestions.length ? <>{suggestions.slice(0, 40).map(item => {
              const known = getLevel(item.name, playerLevels, item.category)
              const info = known ? findUpgradeGameInfo(gameData[dataKind(item.category, item.name)], dataName(item.name, item.category), known.level) : null
              const max = known?.maxLevel ?? info?.maxLevel
              return <button type="button" className="upgrade-option" role="option" aria-selected={selected === item.category && search === item.name} key={`${item.category}-${item.name}`} onClick={() => { void selectItem(item) }}>
                <span className="catalog-level-image"><CatalogImage name={item.name} category={item.category} fallback={categoryFallback(item.category, item.name) || fallback}/>{known ? <b>{known.level}/{max ?? '—'}</b> : null}</span><span className="upgrade-option-name">{item.name}</span>
              </button>
            })}</> : <span>Aucun résultat. Essaie un autre nom.</span>}

          </div>}
        </div>
      </div>
      <label className="field duration-field"><span>Durée (jours.heures)</span><input required inputMode="decimal" value={duration} onChange={event => { setDuration(event.target.value); setDurationEdited(true) }} placeholder="3.14 = 3j14h" /></label>
    </div>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="inline-form-actions"><button className="btn-primary" type="submit">{initial ? 'Enregistrer' : 'Démarrer'}</button><button className="btn" type="button" onClick={onCancel}>Fermer</button></div>
  </form>
}