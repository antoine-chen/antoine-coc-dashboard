export const formatRemaining = (endsAt:number) => {
  const ms = Math.max(0, endsAt-Date.now())
  const days = Math.floor(ms/86400000), hours = Math.floor(ms%86400000/3600000)
  const minutes = Math.floor(ms%3600000/60000), seconds = Math.floor(ms%60000/1000)
  return [days ? `${days}j` : '', `${hours}h`, `${minutes}m`, `${seconds}s`].filter(Boolean).join(' ')
}
export const formatDate = (timestamp:number) => new Date(timestamp).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})

/** Compte à rebours compact des guerres : minutes et secondes, sans secondes isolées en heures/jours. */
export const formatWarCountdown = (endsAt: number) => {
  const totalSeconds = Math.max(0, Math.floor((endsAt - Date.now()) / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes} min ${String(seconds).padStart(2, '0')} s`
}
