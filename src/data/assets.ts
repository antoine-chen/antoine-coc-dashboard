/**
 * Images Clash of Clans.
 * Les icônes des unités, sorts et bâtiments sont servies par ClashKing Assets.
 * Crédit : https://github.com/ClashKingInc/ClashKingAssets
 * Documentation des chemins : https://github.com/ClashKingInc/ClashKingAssets#readme
 *
 * Les images d'interface spécifiques au dashboard restent dans public/images/.
 */
const CDN = 'https://assets.clashk.ing'

type AssetCategory = 'building' | 'hero' | 'troop' | 'spell' | 'siege' | 'brigade'

/** Correspondance entre les noms français du catalogue et les identifiants du CDN. */
const aliases: Record<string, string> = {
  // Troupes
  barbare: 'barbarian', archer: 'archer', archere: 'archer', geant: 'giant', gobelin: 'goblin',
  sapeur: 'wall_breaker', ballon: 'balloon', sorcier: 'wizard', guerisseuse: 'healer',
  dragon: 'dragon', pekka: 'pekka', bebe_dragon: 'baby_dragon', mineur: 'miner',
  dragon_electrique: 'electro_dragon', electro_dragon: 'electro_dragon', yeti: 'yeti',
  chevaucheur_de_cochon: 'hog_rider', valkyrie: 'valkyrie', golem: 'golem',
  sorciere: 'witch', molosse_de_lave: 'lava_hound', chien_de_lave: 'lava_hound', bowler: 'bowler',
  golem_de_glace: 'ice_golem', gargouille: 'minion', chasseur_de_tetes: 'headhunter', chasseuse_de_tete: 'headhunter',
  electro_titanide: 'electro_titan', titanide_electrique: 'electro_titan', dragon_rider: 'dragon_rider', chevaucheur_de_dragon: 'dragon_rider', druide: 'druid', lanceur: 'cyclops', cyclope: 'cyclops', golem_meteorique: 'meteor_golem', sorciere_des_ruines: 'ruin_witch', rubble_riser: 'rubble_riser', fournaise: 'furnace',
  apprentie_gardienne: 'apprentice_warden', lancier: 'root_rider',

  // Héros
  roi_des_barbares: 'barbarian_king', reine_des_archers: 'archer_queen',
  gardien_eternel: 'grand_warden', championne_royale: 'royal_champion',
  prince_gargouille: 'minion_prince', duc_draconique: 'dragon_duke',

  // Sorts
  sort_de_foudre: 'lightning', eclair: 'lightning', guerison: 'healing', sort_de_guerison: 'healing', rage: 'rage', saut: 'jump',
  gel: 'freeze', clone: 'clone', invisibilite: 'invisibility', rappel: 'recall',
  poison: 'poison', seisme: 'earthquake', sort_de_hate: 'haste', hate: 'haste', chauve_souris: 'bat', bucher: 'overgrowth', surcroissance: 'overgrowth', sort_heroique: 'heroic_spell', sort_de_floraison: 'bloom', floraison: 'bloom', totem: 'totem', sort_de_totem: 'totem', sort_bloc_de_glace: 'ice_block', sort_squelettique: 'skeleton',

  // Bâtiments
  canon: 'cannon', canon_a_ricochet: 'ricochet_cannon', tour_multi_archeres: 'multi_archer_tower', tour_multi_equipee: 'multi_gear_tower', artillerie_infernale: 'inferno_artillery', tour_de_super_sorciers: 'super_wizard_tower', tour_artificiere: 'firecracker_tower', cracheur_de_feu: 'firespitter', tour_vengeuse: 'revenge_tower', tour_a_piques: 'spiky_tower', sanctuaire_des_gardiens: 'guardian_shrine', caserne_des_brigades: 'squad_barracks', salle_des_heros: 'hero_hall', tour_runique: 'spell_tower', tour_d_archers: 'archer_tower', mortier: 'mortar',
  defense_antiaerienne: 'air_defense', tesla_camouflee: 'hidden_tesla',
  tour_de_sorciers: 'wizard_tower', tour_de_lenfer: 'inferno_tower', arc_x: 'x_bow',
  aigle_artilleur: 'eagle_artillery', catapulte_erratique: 'scattershot',
  monolithe: 'monolith', tour_a_sorts: 'spell_tower', rempart: 'wall',
  hotel_de_ville: 'town_hall', reserve_d_or: 'gold_storage',
  reserve_delixir: 'elixir_storage', reserve_delixir_noir: 'dark_elixir_storage',
  mine_d_or: 'gold_mine', extracteur_delixir: 'elixir_collector',
  foreuse_delixir_noir: 'dark_elixir_drill', camp_militaire: 'army_camp',
  caserne: 'barracks', caserne_noire: 'dark_barracks', usine_de_sorts: 'spell_factory',
  usine_de_sorts_noirs: 'dark_spell_factory', chateau_de_clan: 'clan_castle',
  atelier: 'workshop', forge: 'forge', maison_des_animaux: 'pet_house',
  tour_de_bombardier: 'bomb_tower', tour_a_bombes: 'bomb_tower',
  propulseur_d_air: 'air_sweeper',

  // Engins de siège
  demolisseur: 'wall_wrecker', belier_de_combat: 'battle_ram', dirigeable_de_combat: 'battle_blimp', broyeur_de_pierres: 'stone_slammer',
  lance_buches: 'log_launcher', casernes_de_siege: 'siege_barracks',
  catapulte_d_esprits: 'flame_flinger', foreuse_de_combat: 'battle_drill', lance_troupes: 'troop_launcher', fourgon_celeste: 'sky_wagon',
}

function slug(value: string): string {
  const key = value
      .toLocaleLowerCase('fr')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/œ/g, 'oe')
      .replace(/æ/g, 'ae')
      .replace(/[’']/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')

  return aliases[key] ?? key
}

export const ASSETS = {
  app: '/icon.svg',
  townHall: '/images/categories/town-hall.svg',
  workers: '/images/helpers/builder.webp',
  labAssistant: '/images/helpers/lab-assistant.webp',
  clanBanner: '/images/clan-banner.webp',
  laboratory: '/images/categories/spell.svg',
  boosts: {
    builderPotion: '/images/boosts/builder-potion.webp',
    builderSnack: '/images/boosts/builder-snack.webp',
    builderHelper: '/images/boosts/builder-helper.webp',
    researchPotion: '/images/boosts/research-potion.webp',
    researchSnack: '/images/boosts/research-snack.webp',
    labHelper: '/images/boosts/lab-helper.webp',
  },
  categories: {
    building: '/images/categories/building.svg',
    hero: '/images/categories/hero.svg',
    troop: '/images/categories/troop.svg',
    spell: '/images/categories/spell.svg',
    siege: '/images/categories/siege.svg',
    brigade: '/images/categories/brigade.svg',
  },
} as const

/** Retourne l'icône distante du contenu en cours d'amélioration. */
export function upgradeImage(name: string, category: AssetCategory): string {
  if (name === 'Bâtiment non trouvé') return '/images/unknown-building.svg'
  if (name === 'Élément de labo non trouvé') return '/images/unknown-lab.svg'
  const key = slug(name)

  switch (category) {
    case 'troop':
    case 'brigade':
      return `${CDN}/troops/${key}/icon.webp`
    case 'spell':
      return `${CDN}/spells/${key}.webp`
    case 'hero':
      return `${CDN}/heroes/${key}/icon.webp`
    case 'siege':
      return `${CDN}/troops/${key}/icon.webp`
    case 'building':
    default:
      return `${CDN}/buildings/home-village/${key}/level_1.webp`
  }
}
