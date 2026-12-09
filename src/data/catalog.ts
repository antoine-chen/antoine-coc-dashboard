import type { UpgradeCategory } from '../types'
export const CATEGORY_LABELS: Record<UpgradeCategory, string> = {
  building: 'Bâtiment', hero: 'Héros', troop: 'Troupe', spell: 'Sort',
  siege: 'Engin de siège', brigade: 'Brigade',
}
export const CATEGORY_OPTIONS = Object.entries(CATEGORY_LABELS).map(([value,label]) => ({value, label}))
/** Catalogue volontairement éditable : complète les noms et durées selon tes données de jeu. */
export const UPGRADE_CATALOG: {name:string; category:UpgradeCategory; levels?:Record<number,number>}[] = [
  {name:'Barbare',category:'troop'}, {name:'Archer',category:'troop'},
  {name:'Géant',category:'troop'}, {name:'Gobelin',category:'troop'},
  {name:'Boule de feu',category:'spell'}, {name:'Sort de rage',category:'spell'},
  {name:'Machine de siège',category:'siege'}, {name:'Brigade',category:'brigade'},
  {name:'Roi des barbares',category:'hero'}, {name:'Reine des archers',category:'hero'},
]
