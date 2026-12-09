import { useEffect, useState } from 'react'
import { formatDate, formatRemaining } from '../utils/time'
import type { Upgrade } from '../types'
export function UpgradeTimer({upgrade}:{upgrade:Upgrade}) {
  const [,refresh] = useState(0)
  useEffect(()=>{const id=window.setInterval(()=>refresh(v=>v+1),1000);return()=>clearInterval(id)},[])
  return <div className="mt-2"><div className="text-xl font-semibold tabular-nums">{formatRemaining(upgrade.endsAt)}</div><p className="text-xs text-slate-400">Fin estimée : {formatDate(upgrade.endsAt)}</p></div>
}
