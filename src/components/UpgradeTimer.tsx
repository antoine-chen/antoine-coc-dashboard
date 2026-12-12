import { memo, useEffect, useState } from 'react'
import { formatDate, formatRemaining } from '../utils/time'
import type { Upgrade } from '../types'

function UpgradeTimerComponent({ upgrade }: { upgrade: Upgrade }) {
  const [, refresh] = useState(0)

  useEffect(() => {
    // L'affichage est à la minute : un rafraîchissement chaque seconde est inutile.
    const update = () => {
      if (document.visibilityState === 'visible') refresh(value => value + 1)
    }
    const id = window.setInterval(update, 30_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  return <div className="mt-2"><div className="text-xl font-semibold tabular-nums">{formatRemaining(upgrade.endsAt)}</div><p className="text-xs text-slate-400">Fin estimée : {formatDate(upgrade.endsAt)}</p></div>
}

// Le minuteur garde son rafraîchissement local, sans être remonté par le parent.
export const UpgradeTimer = memo(UpgradeTimerComponent)
