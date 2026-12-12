import { useState } from 'react'
import { upgradeImageCandidates } from '../data/assets'
import type { UpgradeCategory } from '../types'

type Props = { name: string; category: UpgradeCategory; className?: string; alt?: string; fallback?: string }
export function UpgradeImage({ name, category, className, alt = '' }: Props) {
    const candidates = upgradeImageCandidates(name, category)
    const [index, setIndex] = useState(0)
    const [failed, setFailed] = useState(candidates.length === 0)
    if (failed) return <span className={`${className ?? ''} worker-image-fallback`} aria-hidden="true" />
    return <img className={className} src={candidates[index]} alt={alt} loading="lazy" decoding="async" onError={() => { if (index < candidates.length - 1) setIndex(current => current + 1); else setFailed(true) }} />
}
