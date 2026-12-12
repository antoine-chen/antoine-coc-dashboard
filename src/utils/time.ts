export const formatRemaining = (endsAt: number) => {
  if (!Number.isFinite(endsAt)) return '—'
  const ms = Math.max(0, endsAt - Date.now())
  const days = Math.floor(ms / 86400000)
  const hours = Math.floor((ms % 86400000) / 3600000)
  const minutes = Math.floor((ms % 3600000) / 60000)
  return [days ? `${days}j` : '', `${hours}h`, `${minutes}min`].filter(Boolean).join(' ')
}

/** Durée d'une attaque Clash of Clans, fournie en secondes : mm:ss. */
export const formatAttackDuration = (seconds: number) => {
  const safeSeconds = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(safeSeconds / 60)
  const remainder = safeSeconds % 60
  return `${minutes}:${String(remainder).padStart(2, '0')}`
}

export const formatDate = (timestamp: number) => Number.isFinite(timestamp) ? new Date(timestamp).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—'
