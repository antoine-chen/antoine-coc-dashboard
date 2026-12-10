import { useState } from 'react'
import { upgradeImageCandidates } from '../data/assets'
import type { UpgradeCategory } from '../types'

type Props = { name: string; category: UpgradeCategory; className?: string; alt?: string; fallback: string }
export function UpgradeImage({ name, category, className, alt = '', fallback }: Props) {
    const candidates = [...upgradeImageCandidates(name, category), fallback]
    const [index, setIndex] = useState(0)
    return <img className={className} src={candidates[Math.min(index, candidates.length - 1)]} alt={alt} onError={() => setIndex(current => Math.min(current + 1, candidates.length - 1))} />
}
