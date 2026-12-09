/**
 * Tous les visuels du jeu sont centralisés ici.
 * Dépose tes images dans public/images/ puis modifie les chemins si nécessaire.
 * Formats conseillés : PNG/WebP avec fond transparent, noms simples en minuscules.
 */
export const ASSETS = {
  app: '/icon.svg',
  townHall: '/images/town-hall.png',
  workers: '/images/builder.png',
  clanBanner: '/images/clan-banner.png',
  laboratory: '/images/laboratory.png',
  categories: {
    building: '/images/categories/building.png',
    hero: '/images/categories/hero.png',
    troop: '/images/categories/troop.png',
    spell: '/images/categories/spell.png',
    siege: '/images/categories/siege.png',
    brigade: '/images/categories/brigade.png',
  },
} as const
