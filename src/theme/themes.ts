/**
 * Liste des thèmes proposés dans Paramètres → Apparence.
 *
 * Pour ajouter un futur mode :
 *  1. ajouter une entrée ici (id, libellé, couleurs d'aperçu) ;
 *  2. créer un bloc `:root[data-theme="<id>"]` avec les variables `--t-*`
 *     (voir src/StyleThemes.css pour « dark », src/StyleThemeCoc.css pour « coc »).
 * Les règles de surcharge s'appliquent automatiquement à tout thème différent de « light ».
 */
export const THEMES = [
    {
        id: 'light',
        label: 'Clair',
        description: 'Fond gris clair, le style d’origine.',
        themeColor: '#e9ebed',
        preview: { bg: '#e9ebed', card: '#f7f8f8', text: '#b3bbc0', accent: '#e8b94f' },
    },
    {
        id: 'dark',
        label: 'Sombre',
        description: 'Gris ardoise doux, confortable le soir.',
        themeColor: '#23282d',
        preview: { bg: '#23282d', card: '#343b42', text: '#6f7a82', accent: '#e8b94f' },
    },
    {
        id: 'coc',
        label: 'Clash of Clans',
        description: 'Bois brun, boutons verts et bandeaux jaunes comme en jeu.',
        themeColor: '#3b2b1e',
        preview: { bg: '#3b2b1e', card: '#8a6845', text: '#ecdcbc', accent: '#9be040' },
    },
] as const

export type ThemeId = typeof THEMES[number]['id']
export const DEFAULT_THEME: ThemeId = 'light'
export const THEME_STORAGE_KEY = 'coc-theme'

export const isThemeId = (value: unknown): value is ThemeId => THEMES.some(theme => theme.id === value)