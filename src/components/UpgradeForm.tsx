import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { PlayerItemLevel, Upgrade, UpgradeCategory } from '../types'
import { UPGRADE_CATALOG, CATEGORY_LABELS } from '../data/catalog'
import { upgradeImage, ASSETS } from '../data/assets'

type Props = { initial?: Upgrade | null; mode: 'worker' | 'laboratory'; townHallLevel?: number | null; playerLevels?: PlayerItemLevel[]; onSave: (upgrade: Upgrade) => void; onCancel: () => void }
const WORKER_CATEGORIES: UpgradeCategory[] = ['building', 'hero']
const LAB_CATEGORIES: UpgradeCategory[] = ['troop', 'spell', 'siege', 'brigade']

function CatalogImage({ src, fallback }: { src: string; fallback: string }) {
  const [loading, setLoading] = useState(true)
  const [image, setImage] = useState(src)
  return <span className="suggestion-image-wrap">{loading && <span className="image-spinner"/>}<img src={image} alt="" onLoad={() => setLoading(false)} onError={() => { if (image !== fallback) setImage(fallback); else setLoading(false) }}/></span>
}

// Saisie demandée : 3.14 = 3 jours et 14 heures ; 0.6 = 6 heures ; 3 = 3 jours.
function durationToMinutes(raw: string): number {
  const value = raw.trim().replace(',', '.')
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return NaN
  const [daysText, hoursText] = value.split('.')
  const days = Number(daysText)
  const hours = hoursText === undefined ? 0 : Number(hoursText)
  if (hours > 23) return NaN
  return (days * 24 + hours) * 60
}
function minutesToDuration(minutes?: number) {
  if (!minutes || minutes <= 0) return ''
  const totalHours = Math.round(minutes / 60)
  const days = Math.floor(totalHours / 24)
  const hours = totalHours % 24
  return days ? (hours ? `${days}.${String(hours).padStart(2, '0')}` : String(days)) : `0.${hours}`
}

const apiNames: Record<string, string> = {
  'Barbarian':'Barbare','Archer':'Archère','Giant':'Géant','Goblin':'Gobelin','Wall Breaker':'Sapeur','Balloon':'Ballon','Wizard':'Sorcier','Healer':'Guérisseuse','Dragon':'Dragon','P.E.K.K.A':'P.E.K.K.A','Baby Dragon':'Bébé dragon','Miner':'Mineur','Electro Dragon':'Dragon électrique','Yeti':'Yéti','Hog Rider':'Chevaucheur de cochon','Valkyrie':'Valkyrie','Golem':'Golem','Witch':'Sorcière','Lava Hound':'Chien de lave','Bowler':'Bouliste','Ice Golem':'Golem de glace','Headhunter':'Chasseuse de tête','Electro Titan':'Électro-titanide','Apprentice Warden':'Apprenti gardien','Root Rider':'Lancier','Druid':'Druide','Thrower':'Frappeur',
  'Lightning Spell':'Éclair','Healing Spell':'Guérison','Rage Spell':'Rage','Jump Spell':'Saut','Freeze Spell':'Gel','Clone Spell':'Clone','Invisibility Spell':'Invisibilité','Recall Spell':'Rappel','Poison Spell':'Poison','Earthquake Spell':'Séisme','Haste Spell':'Hâte','Skeleton Spell':'Squelettes','Bat Spell':'Chauve-souris','Overgrowth Spell':'Bûcher','Revive Spell':'Résurrection','Totem Spell':'Sort de totem','Totem':'Totem','Bloom Spell':'Sort de floraison','Ice Block Spell':'Sort bloc de glace',
  'Barbarian King':'Roi des barbares','Archer Queen':'Reine des archers','Grand Warden':'Gardien éternel','Royal Champion':'Championne royale','Minion Prince':'Prince gargouille','Dragon Duke':'Duc draconique','Guardian Shrine':'Sanctuaire des gardiens','Squad Barracks':'Caserne des brigades','Hero Hall':'Salle des héros',
  'Cannon':'Canon','Builder Hut':'Cabane d’ouvrier','Ricochet Cannon':'Canon à ricochet','Multi-Archer Tower':'Tour multi-archères','Multi Gear Tower':'Tour multi-équipée','Inferno Artillery':'Artillerie infernale','Super Wizard Tower':'Tour de super sorciers','Firecracker Tower':'Tour artificière','Firespitter':'Cracheur de feu','Revenge Tower':'Tour vengeuse','Spiky Tower':'Tour à piques','Spell Tower':'Tour runique','Archer Tower':'Tour d’archers','Mortar':'Mortier','Air Defense':'Défense antiaérienne','Hidden Tesla':'Tesla camouflée','Wizard Tower':'Tour de sorciers','Inferno Tower':'Tour de l’enfer','X-Bow':'Arc-X','Eagle Artillery':'Aigle artilleur','Scattershot':'Catapulte erratique','Monolith':'Monolithe','Wall':'Rempart','Town Hall':'Hôtel de ville','Clan Castle':'Château de clan','Army Camp':'Camp militaire','Gold Storage':'Réserve d’or','Elixir Storage':'Réserve d’élixir','Dark Elixir Storage':'Réserve d’élixir noir','Gold Mine':'Mine d’or','Elixir Collector':'Extracteur d’élixir','Dark Elixir Drill':'Foreuse d’élixir noir','Pet House':'Maison des animaux','Bomb Tower':'Tour à bombes','Air Sweeper':'Propulseur d’air','Giant Bomb':'Bombe géante','Seeking Air Mine':'Mine chercheuse','Spring Trap':'Piège à ressort','Skeleton Trap':'Piège squelettique','Goblin Hut':'Cabane de gobelin','Rocket Balloon':'Ballon à propulsion','Inferno Dragon':'Dragon de l’enfer','Ice Hound':'Molosse de glace','Battle Ram':'Bélier de combat','Battle Blimp':'Dirigeable de combat','Log Launcher':'Lance-bûches','Siege Barracks':'Casernes de siège','Stone Slammer':'Broyeur de pierres','Flame Flinger':'Lance-flammes','Siege Machine':'Engin de siège'
}
function fold(value: string) { return value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '') }
function getLevel(itemName: string, levels: PlayerItemLevel[]) {
  const found = levels.find(level => fold(apiNames[level.name] ?? level.name) === fold(itemName))
  return found
}

export function UpgradeForm({ initial, mode, townHallLevel, playerLevels = [], onSave, onCancel }: Props) {
  const allowed = mode === 'worker' ? WORKER_CATEGORIES : LAB_CATEGORIES
  const [search, setSearch] = useState(initial?.name ?? '')
  const [selected, setSelected] = useState<UpgradeCategory | null>(initial?.category ?? null)
  const [duration, setDuration] = useState(minutesToDuration(initial?.durationMinutes))
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [selectedPlayerLevel, setSelectedPlayerLevel] = useState<number | undefined>(initial?.levelFrom)
  const suggestions = useMemo(() => UPGRADE_CATALOG.filter(item => {
    if (!allowed.includes(item.category) || !item.name.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))) return false
    const known = getLevel(item.name, playerLevels)
    if (known?.maxLevel && known.level >= known.maxLevel) return false
    // Les niveaux de brigades ne s'améliorent qu'à l'HDV 19.
    if (item.category === 'brigade' && (townHallLevel ?? 0) < 19) return false
    // Défenses indisponibles avant leur HDV de déblocage : on masque seulement les cas sûrs.
    if (item.name === 'Aigle artilleur' && ((townHallLevel ?? 0) < 11 || (townHallLevel ?? 0) >= 17)) return false
    // Les canons classiques sont tous absorbés par les fusions au plus tard à l’HDV17.
    if (item.name === 'Canon' && (townHallLevel ?? 0) >= 17) return false
    if (item.name === 'Canon à ricochet' && (townHallLevel ?? 0) < 16) return false
    if (item.name === 'Tour multi-archères' && (townHallLevel ?? 0) < 16) return false
    if (item.name === 'Tour multi-équipée' && (townHallLevel ?? 0) < 17) return false
    if (item.name === 'Artillerie infernale' && (townHallLevel ?? 0) < 17) return false
    if (item.name === 'Tour de super sorciers' && (townHallLevel ?? 0) < 18) return false
    if (item.name === 'Tour artificière' && (townHallLevel ?? 0) < 19) return false
    if (item.name === 'Tour d’archers' && (townHallLevel ?? 0) >= 19) return false
    if (item.name === 'Catapulte erratique' && (townHallLevel ?? 0) >= 19) return false
    if (item.name === 'Sanctuaire des gardiens' && (townHallLevel ?? 0) < 19) return false
    if (item.name === 'Cracheur de feu' && (townHallLevel ?? 0) < 17) return false
    if (item.name === 'Tour vengeuse' && (townHallLevel ?? 0) < 18) return false
    if (item.name === 'Tour à piques' && (townHallLevel ?? 0) < 19) return false
    if (item.name === 'Tour runique' && (townHallLevel ?? 0) < 15) return false
    if (item.name === 'Monolithe' && (townHallLevel ?? 0) < 15) return false
    if (item.name === 'Tour à sorts' && (townHallLevel ?? 0) < 15) return false
    return true
  }), [allowed, search, townHallLevel, playerLevels, mode])

  function submit(event: FormEvent) {
    event.preventDefault()
    const item = UPGRADE_CATALOG.find(entry => entry.name === search && entry.category === selected) ?? (search === 'Bâtiment non trouvé' && selected === 'building' ? { name: search, category: 'building' as const } : search === 'Élément de labo non trouvé' && selected === 'troop' ? { name: search, category: 'troop' as const } : undefined)
    const minutes = durationToMinutes(duration)
    if (!item) { setError('Choisis un élément dans la liste ou « élément non trouvé ».'); return }
    if (!Number.isFinite(minutes) || minutes < 1) { setError('Durée invalide. Exemple : 3 = 3 jours, 3.14 = 3 jours et 14 h, 0.6 = 6 h (maximum 23 h après le point).'); return }
    const now = Date.now()
    const currentLevel = getLevel(item.name, playerLevels)?.level ?? selectedPlayerLevel
    onSave({ id: initial?.id ?? crypto.randomUUID(), name: item.name, category: item.category, ...(currentLevel !== undefined ? { levelFrom: currentLevel, levelTo: currentLevel + 1 } : {}), durationMinutes: minutes, startedAt: initial?.startedAt ?? now, endsAt: now + minutes * 60000, status: 'active', manualDuration: true })
  }

  return <form className="upgrade-form inline-upgrade-form compact-two-field-form" onSubmit={submit}>
    <div className="upgrade-two-fields">
      <div className="field upgrade-search-field">
        <label htmlFor={`upgrade-search-${mode}`}>{mode === 'worker' ? 'Bâtiment à améliorer' : 'Troupe / sort à améliorer'}</label>
        <div className="search-select-wrap">
          <input id={`upgrade-search-${mode}`} autoComplete="off" role="combobox" aria-expanded={open} aria-controls={`upgrade-options-${mode}`} value={search} onFocus={() => setOpen(true)} onChange={event => { setSearch(event.target.value); setSelected(null); setSelectedPlayerLevel(undefined); setOpen(true); setError('') }} placeholder={mode === 'worker' ? 'Rechercher un bâtiment…' : 'Rechercher une troupe, un sort…'} />
          <button type="button" className="search-select-toggle" aria-label="Afficher la liste" onClick={() => setOpen(value => !value)}><span>▾</span></button>
          {open && <div className="suggestion-list compact-suggestion-list" id={`upgrade-options-${mode}`} role="listbox">
            {suggestions.length ? suggestions.slice(0, 40).map(item => {
              return <button type="button" role="option" aria-selected={selected === item.category && search === item.name} key={`${item.category}-${item.name}`} onClick={() => { setSearch(item.name); setSelected(item.category); setSelectedPlayerLevel(getLevel(item.name, playerLevels)?.level); setOpen(false); setError('') }}>
                <CatalogImage src={upgradeImage(item.name, item.category)} fallback={ASSETS.categories[item.category]}/><span>{item.name}</span><small>{(() => { const level = getLevel(item.name, playerLevels); return level ? `Niv. ${level.level}${level.maxLevel ? ` / ${level.maxLevel}` : ''}` : CATEGORY_LABELS[item.category] })()}</small>
              </button>
            }) : <span>Aucun résultat. Essaie un autre nom.</span>}
            <button type="button" className="not-found-option" onClick={() => { const name = mode === 'worker' ? 'Bâtiment non trouvé' : 'Élément de labo non trouvé'; setSearch(name); setSelected(mode === 'worker' ? 'building' : 'troop'); setSelectedPlayerLevel(undefined); setOpen(false); setError('') }}><img className="unknown-option-image" src={mode === 'worker' ? '/images/unknown-building.svg' : '/images/unknown-lab.svg'} alt="?"/><span>{mode === 'worker' ? 'Bâtiment non trouvé' : 'Élément de labo non trouvé'}</span><small>Introuvable</small></button>
          </div>}
        </div>
      </div>
      <label className="field duration-field"><span>Durée (jours.heures)</span><input required inputMode="decimal" value={duration} onChange={event => setDuration(event.target.value)} placeholder="Ex. 3 = 3j · 3.14 = 3j14h · 0.6 = 6h" /></label>
    </div>
    <p className="helper-text duration-hint">Saisis les jours avant le point et les heures après : 3 = 3 jours · 3.14 = 3 jours 14 h · 0.6 = 6 h. Les niveaux affichés viennent du profil Supercell ; les durées restent modifiables.</p>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="inline-form-actions"><button className="btn-primary" type="submit">{initial ? 'Enregistrer' : 'Démarrer'}</button><button className="btn" type="button" onClick={onCancel}>Fermer</button></div>
  </form>
}
