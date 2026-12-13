// Applique le thème mémorisé avant le premier affichage (évite le flash blanc au chargement).
// Fichier externe : la CSP du site (script-src 'self') interdit les scripts inline.
try {
    var theme = localStorage.getItem('coc-theme')
    if (theme) document.documentElement.setAttribute('data-theme', theme)
} catch (e) { /* stockage indisponible */ }