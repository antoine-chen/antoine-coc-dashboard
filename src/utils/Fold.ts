const cache = new Map<string, string>()

/** Normalise un nom (minuscules, sans accents ni symboles). Résultat mis en cache : appelé des milliers de fois pendant la recherche. */
export function fold(value: string): string {
    const cached = cache.get(value)
    if (cached !== undefined) return cached
    const result = value.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
    if (cache.size > 5000) cache.clear()
    cache.set(value, result)
    return result
}