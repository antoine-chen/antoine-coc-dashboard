import { memo, useEffect, useMemo, useState } from 'react'
import { upgradeImageCandidates } from '../data/assets'
import { getCachedImage, markImageFailed, markImageLoaded } from '../data/imageCache'
import type { UpgradeCategory } from '../types'

type Props = {
    name: string
    category: UpgradeCategory
    level?: number | null
    className?: string
    alt?: string
}

function UpgradeImageComponent({ name, category, level, className, alt = '' }: Props) {
    const candidates = useMemo(
        () => upgradeImageCandidates(name, category, level),
        [name, category, level],
    )
    const cacheKey = candidates[0] ?? ''
    const [index, setIndex] = useState(() => getCachedImage(cacheKey).index)
    const [failed, setFailed] = useState(() => candidates.length === 0 || getCachedImage(cacheKey).failed)

    useEffect(() => {
        const cached = getCachedImage(cacheKey)
        setIndex(cached.index)
        setFailed(candidates.length === 0 || cached.failed)
    }, [candidates, cacheKey])

    const fallback = (
        <span
            className={`${className ?? ''} worker-image-fallback`}
            aria-hidden="true"
        />
    )

    if (failed || candidates.length === 0) return fallback

    return (
        <img
            className={className}
            src={candidates[index] ?? candidates[0]}
            alt={alt}
            loading="lazy"
            decoding="async"
            onLoad={() => markImageLoaded(cacheKey, index)}
            onError={() => {
                if (index < candidates.length - 1) {
                    setIndex(current => current + 1)
                } else {
                    markImageFailed(cacheKey)
                    setFailed(true)
                }
            }}
        />
    )
}

// Les props étant primitives, React peut conserver l'image entre deux ticks
// de l'horloge globale sans recalculer ses candidats.
export const UpgradeImage = memo(UpgradeImageComponent)