import type { Upgrade } from '../types'
export async function requestNotificationPermission() {
  if (!('Notification' in window)) throw new Error('Notifications non prises en charge par ce navigateur.')
  return Notification.requestPermission()
}
export function notifyUpgrade(upgrade: Upgrade, kind: 'before'|'end'|'reminder') {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const title = kind === 'before' ? 'Amélioration bientôt terminée' : kind === 'end' ? 'Amélioration terminée' : 'Amélioration en attente'
  new Notification(title, {body:`${upgrade.name} — pense à valider dans COC Dashboard`, icon:'/icon.svg', tag:`${upgrade.id}-${kind}`})
}
