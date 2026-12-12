/**
 * Images Clash of Clans fournies par ClashKing Assets.
 * Référence des chemins : https://github.com/ClashKingInc/ClashKingAssets
 * Les icônes sont résolues par identifiant anglais canonique, jamais par le libellé français.
 */
const CDN = 'https://assets.clashk.ing'
type AssetCategory = 'building' | 'hero' | 'troop' | 'spell' | 'siege' | 'brigade'

const aliases: Record<string, string> = {
  // Troupes
  barbare:'barbarian', archere:'archer', geant:'giant', gobelin:'goblin', sapeur:'wall_breaker', ballon:'balloon', sorcier:'wizard', guerisseuse:'healer', dragon:'dragon', pekka:'pekka', bebe_dragon:'baby_dragon', mineur:'miner', electro_dragon:'electro_dragon', yeti:'yeti', chevaucheur_de_cochon:'hog_rider', valkyrie:'valkyrie', golem:'golem', sorciere:'witch', molosse_de_lave:'lava_hound', gargouille:'minion', chasseur_de_tetes:'headhunter', chasseuse_de_tete:'headhunter', bouliste:'bowler', golem_de_glace:'ice_golem', electro_titanide:'electro_titan', apprenti_gardien:'apprentice_warden', lancier:'root_rider', chevaucheur_de_dragon:'dragon_rider', druide:'druid', lanceur:'thrower', cyclope:'thrower', golem_meteorique:'meteor_golem', sorciere_des_ruines:'ruin_witch', fourgon_celeste:'sky_wagon', rubble_riser:'rubble_riser', fournaise:'furnace',
  // Héros et gardiens
  artilleuse:'longshot', destructeur:'smasher', bucheur:'logger',
  roi_des_barbares:'barbarian_king', reine_des_archers:'archer_queen', gardien_eternel:'grand_warden', championne_royale:'royal_champion', prince_gargouille:'minion_prince', duc_draconique:'dragon_duke',
  // Sorts : les variantes *_spell servent de repli pour les nouvelles icônes.
  sort_de_foudre:'lightning', guerison:'healing', rage:'rage', saut:'jump', gel:'freeze', clone:'clone', invisibilite:'invisibility', rappel:'recall', poison:'poison', seisme:'earthquake', precipitation:'haste', hate:'haste', sort_de_hate:'haste', sort_de_precipitation:'haste', squelettes:'skeleton', sort_squelettique:'skeleton', chauve_souris:'bat', surcroissance:'overgrowth', floraison:'overgrowth', sort_de_floraison:'overgrowth', bucher:'overgrowth', resurrection:'revive', totem:'totem', sort_de_totem:'totem', bloom:'overgrowth', bloom_spell:'overgrowth', blooming_spell:'overgrowth', bloc_de_glace_squelettique:'ice_block', sort_heroique:'heroic_spell', bloc_de_glace:'ice_block', sort_bloc_de_glace:'ice_block',
  // Bâtiments et défenses
  canon:'cannon', canon_a_ricochet:'ricochet_cannon', tour_multi_archeres:'multi_archer_tower', tour_multi_equipee:'multi_gear_tower', artillerie_infernale:'inferno_artillery', tour_de_super_sorciers:'super_wizard_tower', tour_artificiere:'firecracker_tower', cracheur_de_feu:'firespitter', tour_vengeuse:'revenge_tower', tour_a_piques:'spiky_tower', autel_des_gardiens:'guardian_shrine', sanctuaire_des_gardiens:'guardian_shrine', caserne_des_brigades:'squad_barracks', batiment_de_heros:'hero_hall', tour_runique:'spell_tower', tour_d_archers:'archer_tower', tour_darchers:'archer_tower', mortier:'mortar', defense_antiaerienne:'air_defense', tesla_camouflee:'hidden_tesla', tour_de_sorciers:'wizard_tower', tour_de_lenfer:'inferno_tower', arc_x:'arc_x', aigle_artilleur:'eagle_artillery', catapulte_erratique:'scattershot', monolithe:'monolith', rempart:'wall', hotel_de_ville:'town_hall', reserve_d_or:'gold_storage', reserve_dor:'gold_storage', reserve_delixir:'elixir_storage', reserve_delixir_noir:'dark_elixir_storage', mine_d_or:'gold_mine', mine_dor:'gold_mine', extracteur_delixir:'elixir_collector', foreuse_delixir_noir:'dark_elixir_drill', camp_militaire:'army_camp', caserne:'barracks', caserne_noire:'dark_barracks', usine_de_sorts:'spell_factory', usine_de_sorts_noirs:'dark_spell_factory', chateau_de_clan:'clan_castle', atelier:'workshop', forge:'forge', maison_des_animaux:'pet_house', tour_a_bombes:'bomb_tower', tour_de_bombardier:'bomb_tower', propulseur_d_air:'air_sweeper', propulseur_dair:'air_sweeper', cabane_d_ouvrier:'builder_hut', cabane_douvrier:'builder_hut',
  // Pièges : les noms canoniques des assets peuvent être publiés dans /traps ou /buildings.
  bombe:'bomb', bombe_geante:'giant_bomb', bombe_aerienne:'air_bomb', mine_chercheuse:'seeking_air_mine', piege_a_ressort:'spring_trap', piege_squelettique:'skeleton_trap', cabane_de_gobelin:'goblin_trap', piege_tornade:'tornado_trap', bombe_giga:'giga_bomb',
  // Engins de siège
  demolisseur:'wall_wrecker', dirigeable_de_combat:'battle_blimp', broyeur_de_pierres:'stone_slammer', casernes_de_siege:'siege_barracks', lance_buches:'log_launcher', catapulte_d_esprits:'flame_flinger', catapulte_desprits:'flame_flinger', foreuse_de_combat:'battle_drill', lance_troupes:'troop_launcher',
  // Brigades (squads) : ce sont des icônes d'unités, pas des bâtiments.
  brigade_barbares_et_archeres:'barch_squad', brigade_geants_et_sorciers:'giant_wizard_squad', brigade_sapeurs:'wall_breaker_squad', brigade_gargouilles:'minion_squad', brigade_ballons:'balloon_squad', brigade_golems_et_sorcieres:'golem_witch_squad', brigade_chevaucheurs_de_cochon:'hog_rider_squad', brigade_mineurs:'miner_squad', brigade_guerisseuses:'healer_squad', brigade_pekka_titanide:'pekka_titan_squad', brigade_p_e_k_k_a_titanide:'pekka_titan_squad', brigade_pekka_titan:'pekka_titan_squad', brigade_dragons:'dragon_squad', brigade_bebes_dragons:'baby_dragon_squad',
}
function slug(value: string) {
  const key = value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[.’']/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  return aliases[key] ?? key
}
export const ASSETS = {
  app:'/icon.svg', workers:'/images/helpers/builder.webp', labAssistant:'/images/helpers/lab-assistant.webp', clanBanner:'/images/clan-banner.webp',
  boosts:{ builderPotion:'/images/boosts/builder-potion.webp', builderSnack:'/images/boosts/builder-snack.webp', builderHelper:'/images/boosts/builder-helper.webp', researchPotion:'/images/boosts/research-potion.webp', researchSnack:'/images/boosts/research-snack.webp', labHelper:'/images/boosts/lab-helper.webp' },
} as const
const trapNames = new Set([
  'Bombe', 'Bombe géante', 'Bombe aérienne', 'Mine chercheuse', 'Piège à ressort',
  'Piège squelettique', 'Piège tornade', 'Bombe giga', 'Cabane de gobelin',
])

// Aucun SVG de remplacement : si ClashKing ne fournit pas l'image, l'interface affiche « ? ».
export function upgradeImageCandidates(name: string, category: AssetCategory): string[] {
  if (name === 'Bâtiment non trouvé' || name === 'Élément de labo non trouvé') return []
  const key = slug(name)
  let candidates: string[]

  if (category === 'spell') {
    const spellKey = key.endsWith('_spell') ? key.slice(0, -6) : key
    candidates = [...new Set([spellKey, `${spellKey}_spell`, key])].flatMap(name => [
      `${CDN}/spells/${name}.webp`, `${CDN}/spells/${name}.png`,
      `${CDN}/spells/${name}/icon.webp`, `${CDN}/spells/${name}/level_1.webp`,
    ])
  } else if (category === 'hero') {
    candidates = [`${CDN}/heroes/${key}/icon.webp`, `${CDN}/heroes/${key}.webp`]
  } else if (category === 'brigade') {
    // Illustrations complètes des brigades, jamais un assemblage d'icônes de troupes.
    // Les deux premières URL ont été ouvertes et vérifiées sur les fiches squads.
    const squadArtwork: Record<string, string> = {
      barch_squad: 'barch',
      giant_wizard_squad: 'giant-wizard',
      wall_breaker_squad: 'wall-breaker',
      minion_squad: 'minion',
      balloon_squad: 'balloon',
      golem_witch_squad: 'golem-witch',
      hog_rider_squad: 'hog-rider',
      miner_squad: 'miner',
      healer_squad: 'healer',
      pekka_titan_squad: 'pekka-titan',
      dragon_squad: 'dragon',
      baby_dragon_squad: 'baby-dragon',
    }
    const artwork = squadArtwork[key]
    candidates = artwork ? [`https://cocwiki.com/images/game/squads/${artwork}.webp`] : []
  } else if (category === 'troop' || category === 'siege') {
    candidates = [`${CDN}/troops/${key}/icon.webp`, `${CDN}/troops/${key}.webp`]
  } else if (trapNames.has(name)) {
    candidates = [
      `${CDN}/traps/${key}/icon.webp`, `${CDN}/traps/${key}.webp`,
      `${CDN}/traps/home-village/${key}/level_1.webp`,
      `${CDN}/buildings/home-village/${key}/level_1.webp`, `${CDN}/buildings/home-village/${key}/icon.webp`,
    ]
  } else {
    // Les noms ClashKing conservent les tirets : x-bow, multi-archer_tower, multi-gear_tower.
    const specialSlugs: Record<string, string[]> = {
      forge: ['forge', 'blacksmith'],
      blacksmith: ['blacksmith', 'forge'],
      arc_x: ['x-bow', 'x_bow'],
      x_bow: ['x-bow', 'x_bow'],
      multi_archer_tower: ['multi-archer_tower', 'multi_archer_tower'],
      multi_gear_tower: ['multi-gear_tower', 'multi_gear_tower'],
    }
    const variants = specialSlugs[key] ?? [key]
    candidates = [...(key === 'builder_hut' ? [`${CDN}/buildings/home-village/builder_hut/level_1.webp`, `${CDN}/buildings/home-village/builder_hut/icon.webp`, `${CDN}/buildings/builder_hut.webp`] : []), ...variants.flatMap(slugName => [
      `${CDN}/buildings/home-village/${slugName}/level_1.webp`,
      `${CDN}/buildings/home-village/${slugName}/icon.webp`,
      `${CDN}/buildings/${slugName}/icon.webp`, `${CDN}/buildings/${slugName}.webp`,
    ])]
  }
  return [...new Set(candidates)]
}
export function upgradeImage(name: string, category: AssetCategory): string { return upgradeImageCandidates(name, category)[0] }

