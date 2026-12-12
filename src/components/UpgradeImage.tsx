import { memo, useEffect, useMemo, useState } from 'react'
import { upgradeImageCandidates } from '../data/assets'
import type { UpgradeCategory } from '../types'

type Props = {
    name: string
    category: UpgradeCategory
    className?: string
    alt?: string
}

function UpgradeImageComponent({ name, category, className, alt = '' }: Props) {
    const candidates = useMemo(
        () => upgradeImageCandidates(name, category),
        [name, category],
    )
    const [index, setIndex] = useState(0)
    const [failed, setFailed] = useState(candidates.length === 0)

    useEffect(() => {
        setIndex(0)
        setFailed(candidates.length === 0)
    }, [candidates])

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
            src={candidates[index]}
            alt={alt}
            loading="lazy"
            decoding="async"
            onError={() => {
                if (index < candidates.length - 1) {
                    setIndex(current => current + 1)
                } else {
                    setFailed(true)
                }
            }}
        />
    )
}

// Les props étant primitives, React peut conserver l'image entre deux ticks
// de l'horloge globale sans recalculer ses candidats.
export const UpgradeImage = memo(UpgradeImageComponent)
