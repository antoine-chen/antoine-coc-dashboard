import type { PlayerProfile } from '../types'
/**
 * L'API officielle Supercell nécessite une clé secrète et un proxy serveur.
 * Ne place JAMAIS cette clé dans le navigateur. Cette fonction est un point
 * d'intégration prêt pour une future route backend sécurisée.
 */
export async function fetchPlayerProfile(_tag: string): Promise<PlayerProfile> {
  throw new Error("Connexion Supercell non configurée : ajoute une API backend sécurisée avant d'activer l'import.")
}
