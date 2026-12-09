import type { UpgradeCategory } from '../types'

export const CATEGORY_LABELS: Record<UpgradeCategory, string> = {
  building: 'Bâtiment', hero: 'Héros', troop: 'Troupe', spell: 'Sort',
  siege: 'Engin de siège', brigade: 'Brigade',
}

export const CATEGORY_OPTIONS = Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label }))

/** Noms proposés dans les formulaires. Les durées restent saisies par le joueur. */
export const UPGRADE_CATALOG: { name: string; category: UpgradeCategory }[] = [
  ...['Canon','Tour d’archers','Mortier','Défense antiaérienne','Tesla camouflée','Tour de sorciers','Tour de l’enfer','Arc-X','Aigle artilleur','Catapulte erratique','Monolithe','Tour à sorts','Rempart','Hôtel de ville','Réserve d’or','Réserve d’élixir','Réserve d’élixir noir','Mine d’or','Extracteur d’élixir','Foreuse d’élixir noir','Camp militaire','Caserne','Caserne noire','Usine de sorts','Usine de sorts noirs','Château de clan','Atelier','Forge'].map(name => ({ name, category: 'building' as const })),
  ...['Roi des barbares','Reine des archers','Gardien éternel','Championne royale','Prince gargouille'].map(name => ({ name, category: 'hero' as const })),
  ...['Barbare','Archer','Géant','Gobelin','Sapeur','Ballon','Sorcier','Guérisseuse','Dragon','P.E.K.K.A','Bébé dragon','Mineur','Dragon électrique','Yéti','Chevaucheur de cochon','Valkyrie','Golem','Sorcière','Chien de lave','Bowler','Golem de glace','Chasseur de têtes','Électro-dragon','Yéti','Titanide électrique','Dragon rider','Apprentie gardienne','Lancier'].map(name => ({ name, category: 'troop' as const })),
  ...['Éclair','Guérison','Rage','Saut','Gel','Clone','Invisibilité','Rappel','Poison','Séisme','Hâte','Squelettes',' chauve-souris'].map(name => ({ name: name.trim(), category: 'spell' as const })),
  ...['Bélier de combat','Dirigeable de combat','Lance-bûches','Casernes de siège','Broyeur de pierres','Catapulte'].map(name => ({ name, category: 'siege' as const })),
  ...['Brigade'].map(name => ({ name, category: 'brigade' as const })),
]
