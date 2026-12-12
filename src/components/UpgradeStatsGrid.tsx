import type { ReactNode } from 'react'
import type { UpgradeStats } from '../services/upgradeStats'

const format = (value: number) => value.toLocaleString('fr-FR')
const delta = (value?: number) => value === undefined || value === 0 ? null : `${value > 0 ? '+' : ''}${format(value)}`

function StatCard({ icon, label, value, next, gain }: { icon: string; label: string; value: number; next?: number; gain?: number }) {
    const percent = next ? Math.min(100, Math.round(value / next * 100)) : 100
    const text = delta(gain)
    return <div className="uf-stat">
        <img src={icon} alt="" onError={event => { event.currentTarget.style.visibility = 'hidden' }} />
        <span>
            <small>{label}</small>
            <strong>{format(value)}{text && <em>{text}</em>}</strong>
            <i className="uf-bar"><i style={{ width: `${percent}%` }} /></i>
        </span>
    </div>
}

export function FactGrid({ items }: { items: { label: string; value: ReactNode }[] }) {
    if (!items.length) return null
    return <div className="uf-facts">
        {items.map(item => <div className="uf-fact" key={item.label}><small>{item.label}</small><strong>{item.value}</strong></div>)}
    </div>
}

/** Cases vie / dégâts (avec gain du prochain niveau) puis les autres données, comme l'écran du jeu. */
export function StatsGrid({ stats }: { stats: UpgradeStats | null }) {
    if (!stats) return null
    const hasCards = stats.hp !== undefined || stats.dps !== undefined
    return <>
        {hasCards && <div className="uf-stats">
            {stats.hp !== undefined && <StatCard icon="/images/ui/heart.webp" label="Points de vie" value={stats.hp} next={stats.hpNext} gain={stats.hpDelta} />}
            {stats.dps !== undefined && <StatCard icon="/images/ui/damage.webp" label="Dégâts par seconde" value={stats.dps} next={stats.dpsNext} gain={stats.dpsDelta} />}
        </div>}
        <FactGrid items={stats.details} />
    </>
}