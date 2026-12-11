import type { Account, Upgrade } from '../types'

const SUBSCRIPTION_KEY = 'coc-web-push-subscription'
const SYNC_TOKEN_KEY = 'coc-web-push-sync-token'
const PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

type PushSubscriptionJSON = ReturnType<PushSubscription['toJSON']>

export async function enablePushNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  if (!PUBLIC_KEY) throw new Error('La clé publique VAPID VITE_VAPID_PUBLIC_KEY manque dans la configuration.')
  let syncToken = localStorage.getItem(SYNC_TOKEN_KEY)
  if (!syncToken) {
    syncToken = window.prompt('Colle le jeton PUSH_SYNC_TOKEN configuré dans Vercel (à faire une seule fois sur cet appareil).')?.trim() || null
    if (!syncToken) throw new Error('Le jeton de synchronisation Push est requis.')
    localStorage.setItem(SYNC_TOKEN_KEY, syncToken)
  }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission
  const registration = await navigator.serviceWorker.ready
  let subscription = await registration.pushManager.getSubscription()
  if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(PUBLIC_KEY) })
  const value = subscription.toJSON()
  localStorage.setItem(SUBSCRIPTION_KEY, JSON.stringify(value))
  return 'granted'
}

export async function syncPushSchedules(accounts: Account[]): Promise<void> {
  // Un appareil sans données locales ne doit pas effacer les échéances envoyées par l'appareil source.
  if (accounts.length === 0) return
  const raw = localStorage.getItem(SUBSCRIPTION_KEY)
  if (!raw) return
  const subscription = JSON.parse(raw) as PushSubscriptionJSON
  const payload = accounts.map(account => {
    const settings = account.notifications ?? { enabled: false, beforeEnabled: true, beforeMinutes: 15, endEnabled: true, remindersEnabled: true, reminderCount: 5, reminderIntervalMinutes: 5 }
    const upgrades = [...account.workers.filter((item): item is Upgrade => Boolean(item)), ...(account.laboratory ? [account.laboratory] : [])]
        .filter(upgrade => upgrade.status === 'active')
        .map(upgrade => ({ id: upgrade.id, name: upgrade.name, endsAt: upgrade.endsAt }))
    return { id: account.id, name: account.profile.name, enabled: settings.enabled, settings, upgrades }
  })
  const token = localStorage.getItem(SYNC_TOKEN_KEY)
  if (!token) return
  await postSync(subscription, payload, token)
}

async function postSync(subscription: PushSubscriptionJSON, accounts: unknown[], token: string): Promise<void> {
  const response = await fetch('/api/push-sync', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ subscription, accounts }) })
  if (!response.ok) throw new Error('Impossible de synchroniser les notifications avec le serveur.')
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - base64String.length % 4) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  return Uint8Array.from([...raw].map(char => char.charCodeAt(0)))
}
