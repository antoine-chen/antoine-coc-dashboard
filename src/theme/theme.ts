import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_THEME, THEMES, THEME_STORAGE_KEY, isThemeId } from './themes'
import type { ThemeId } from './themes'

export function readStoredTheme(): ThemeId {
    try {
        const stored = localStorage.getItem(THEME_STORAGE_KEY)
        return isThemeId(stored) ? stored : DEFAULT_THEME
    } catch {
        return DEFAULT_THEME
    }
}

export function applyTheme(id: ThemeId) {
    document.documentElement.setAttribute('data-theme', id)
    // Colore aussi la barre du navigateur / de la PWA.
    const color = THEMES.find(theme => theme.id === id)?.themeColor
    if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color)
}

/** À appeler une fois au démarrage, avant le premier rendu React. */
export function initTheme() {
    applyTheme(readStoredTheme())
}

export function useTheme() {
    const [theme, setThemeState] = useState<ThemeId>(readStoredTheme)

    const setTheme = useCallback((id: ThemeId) => {
        setThemeState(id)
        applyTheme(id)
        try { localStorage.setItem(THEME_STORAGE_KEY, id) } catch { /* stockage indisponible */ }
    }, [])

    // Garde plusieurs onglets ouverts synchronisés.
    useEffect(() => {
        const onStorage = (event: StorageEvent) => {
            if (event.key !== THEME_STORAGE_KEY) return
            const next = readStoredTheme()
            setThemeState(next)
            applyTheme(next)
        }
        window.addEventListener('storage', onStorage)
        return () => window.removeEventListener('storage', onStorage)
    }, [])

    return { theme, setTheme }
}