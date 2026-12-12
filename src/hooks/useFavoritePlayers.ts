import { useCallback, useEffect, useState } from 'react'
import type { PlayerProfile } from '../types'
import { normalizePlayerTag } from '../data/defaults'

export type FavoritePlayer = {
    tag: string
    name: string
    clanName: string | null
    clanBadgeUrl: string | null
    rankedLeague: string | null
    leagueIconUrl: string | null
    townHallLevel: number | null
}

const KEY = 'coc-stats-favorites'

function toFavorite(profile: PlayerProfile): FavoritePlayer {
    return {
        tag: profile.tag.startsWith('#') ? profile.tag : `#${profile.tag}`,
        name: profile.name,
        clanName: profile.clanName,
        clanBadgeUrl: profile.clanBadgeUrl ?? null,
        rankedLeague: profile.rankedLeague ?? null,
        leagueIconUrl: profile.leagueIconUrl ?? null,
        townHallLevel: profile.townHallLevel,
    }
}

function load(): FavoritePlayer[] {
    try {
        const parsed = JSON.parse(localStorage.getItem(KEY) || '[]')
        return Array.isArray(parsed) ? parsed.filter(item => item && typeof item.tag === 'string') : []
    } catch { return [] }
}

export function useFavoritePlayers() {
    const [favorites, setFavorites] = useState<FavoritePlayer[]>(load)

    useEffect(() => {
        try { localStorage.setItem(KEY, JSON.stringify(favorites)) } catch { /* stockage indisponible */ }
    }, [favorites])

    const isFavorite = useCallback((tag: string) => {
        const normalized = normalizePlayerTag(tag)
        return favorites.some(item => normalizePlayerTag(item.tag) === normalized)
    }, [favorites])

    const toggleFavorite = useCallback((profile: PlayerProfile) => {
        const normalized = normalizePlayerTag(profile.tag)
        setFavorites(current => current.some(item => normalizePlayerTag(item.tag) === normalized)
            ? current.filter(item => normalizePlayerTag(item.tag) !== normalized)
            : [...current, toFavorite(profile)])
    }, [])

    const removeFavorite = useCallback((tag: string) => {
        const normalized = normalizePlayerTag(tag)
        setFavorites(current => current.filter(item => normalizePlayerTag(item.tag) !== normalized))
    }, [])

    /** Met à jour pseudo / clan / ligue d'un favori existant après une recherche. */
    const updateFavorite = useCallback((profile: PlayerProfile) => {
        const normalized = normalizePlayerTag(profile.tag)
        setFavorites(current => current.some(item => normalizePlayerTag(item.tag) === normalized)
            ? current.map(item => normalizePlayerTag(item.tag) === normalized ? toFavorite(profile) : item)
            : current)
    }, [])

    return { favorites, isFavorite, toggleFavorite, removeFavorite, updateFavorite }
}