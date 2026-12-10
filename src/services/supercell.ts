import type { PlayerItemLevel, PlayerProfile } from '../types'

interface SupercellPlayer {
  name: string
  tag: string
  townHallLevel?: number
  expLevel?: number
  trophies?: number
  league?: { name?: string; iconUrls?: { small?: string; medium?: string; large?: string } }
  leagueTier?: { name?: string; iconUrls?: { small?: string; medium?: string; large?: string } }
  rankedLeague?: { name?: string; iconUrls?: { small?: string; medium?: string; large?: string } }
  clan?: { name?: string; tag?: string; badgeUrls?: { small?: string; medium?: string; large?: string } }
  troops?: PlayerItemLevel[]
  heroes?: PlayerItemLevel[]
  spells?: PlayerItemLevel[]
  squads?: PlayerItemLevel[]
  [key: string]: unknown
}

/** Le navigateur appelle notre fonction serveur : la clé Supercell ne doit jamais être exposée au client. */
export async function fetchPlayerProfile(tag: string): Promise<PlayerProfile> {
  const normalized = tag.trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
  if (!normalized) throw new Error('Saisis un TAG de joueur.')

  const response = await fetch(`/api/player?tag=${encodeURIComponent(`#${normalized}`)}`)
  const payload = await response.json().catch(() => null) as SupercellPlayer | { error?: string } | null

  if (!response.ok) {
    const message = payload && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : `Impossible de récupérer le joueur (HTTP ${response.status}).`
    throw new Error(message)
  }
  if (!payload || !('tag' in payload) || !payload.tag) {
    throw new Error('La réponse de Supercell est invalide.')
  }

  const player = payload as SupercellPlayer
  const returnedTag = player.tag.trim().replace(/^#/, '').replace(/\s+/g, '').toUpperCase()
  if (returnedTag !== normalized) throw new Error(`Supercell a renvoyé le joueur #${returnedTag}, alors que le compte demandé est #${normalized}.`)
  return {
    name: player.name,
    tag: player.tag,
    townHallLevel: typeof player.townHallLevel === 'number' ? player.townHallLevel : null,
    xpLevel: typeof player.expLevel === 'number' ? player.expLevel : null,
    trophies: typeof player.trophies === 'number' ? player.trophies : null,
    league: player.leagueTier?.name ?? player.rankedLeague?.name ?? player.league?.name ?? null,
    rankedLeague: player.leagueTier?.name ?? player.rankedLeague?.name ?? null,
    leagueIconUrl: player.leagueTier?.iconUrls?.small ?? player.rankedLeague?.iconUrls?.small ?? player.league?.iconUrls?.small ?? null,
    clanName: player.clan?.name ?? null,
    clanTag: player.clan?.tag ?? null,
    clanBadgeUrl: player.clan?.badgeUrls?.large ?? player.clan?.badgeUrls?.medium ?? player.clan?.badgeUrls?.small ?? null,
    troops: Array.isArray(player.troops) ? player.troops.filter(item => item.village !== 'builderBase') : [],
    heroes: Array.isArray(player.heroes) ? player.heroes.filter(item => item.village !== 'builderBase') : [],
    spells: Array.isArray(player.spells) ? player.spells.filter(item => item.village !== 'builderBase') : [],
    squads: [
      ...(Array.isArray(player.squads) ? player.squads.filter(item => item.village !== 'builderBase') : []),
      ...(Array.isArray(player.troops) ? player.troops.filter(item => item.village !== 'builderBase' && /squad/i.test(item.name)) : []),
    ],
  }
}
