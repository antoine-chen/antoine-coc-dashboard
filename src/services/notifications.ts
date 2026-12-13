import type { Account } from '../types'
import { projectUpgradeEndAt } from '../utils/upgradeTiming'

const SUBSCRIPTION_KEY = 'coc-web-push-subscription'
const INSTALLATION_KEY = 'coc-push-installation-id'
const PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

type PushSubscriptionJSON = ReturnType<PushSubscription['toJSON']>

// Cache de la dernière synchronisation réussie.
let lastSyncedPayload: string | null = null

function getInstallationId(): string {
  let id = localStorage.getItem(INSTALLATION_KEY)

  if (!id || !/^[a-f0-9-]{36}$/i.test(id)) {
    id = crypto.randomUUID()
    localStorage.setItem(INSTALLATION_KEY, id)
  }

  return id
}

export async function enablePushNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (
      !('serviceWorker' in navigator) ||
      !('PushManager' in window) ||
      !('Notification' in window)
  ) {
    return 'unsupported'
  }

  if (!PUBLIC_KEY) {
    throw new Error(
        'La clé publique VAPID VITE_VAPID_PUBLIC_KEY manque dans la configuration (elle doit être définie avant le build, puis redéployer).'
    )
  }

  const permission = await Notification.requestPermission()

  if (permission !== 'granted') return permission

  const registration = await navigator.serviceWorker.ready

  let subscription = await registration.pushManager.getSubscription()

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(PUBLIC_KEY),
    })
  }

  localStorage.setItem(
      SUBSCRIPTION_KEY,
      JSON.stringify(subscription.toJSON())
  )

  getInstallationId()
  // Force une nouvelle synchronisation après (ré)enregistrement de l'appareil.
  lastSyncedPayload = null

  return 'granted'
}

/** Désactive les notifications sur cet appareil : désabonnement Push + oubli de l'abonnement local. */
export async function disablePushNotifications(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription()
      await subscription?.unsubscribe()
    }
  } finally {
    localStorage.removeItem(SUBSCRIPTION_KEY)
    lastSyncedPayload = null
  }
}

/** Extrait le message d'erreur renvoyé par le serveur, s'il existe. */
async function serverError(response: Response, fallback: string): Promise<string> {
  const payload = await response.json().catch(() => null) as { error?: string } | null
  return payload?.error ?? `${fallback} (HTTP ${response.status})`
}

/** Envoie immédiatement une notification de test à cet appareil. */
export async function sendTestPush(): Promise<void> {
  const raw = localStorage.getItem(SUBSCRIPTION_KEY)
  if (!raw) throw new Error('Appareil non enregistré : clique d’abord sur « Activer ».')

  const response = await fetch('/api/push-sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      installationId: getInstallationId(),
      subscription: JSON.parse(raw),
      test: true,
    }),
  })

  if (!response.ok) throw new Error(await serverError(response, 'Échec du test'))
}

export async function syncPushSchedules(accounts: Account[]): Promise<void> {
  const raw = localStorage.getItem(SUBSCRIPTION_KEY)

  if (
      !raw ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
  ) {
    return
  }

  const subscription = JSON.parse(raw) as PushSubscriptionJSON

  const payload = accounts.map(account => {
    const settings = account.notifications ?? {
      enabled: false,
      beforeEnabled: true,
      beforeMinutes: 15,
      endEnabled: true,
      remindersEnabled: true,
      reminderCount: 5,
      reminderIntervalMinutes: 5,
    }

    const upgrades = [
      ...account.workers.flatMap((upgrade, slot) =>
          upgrade ? [{ upgrade, group: 'worker' as const, slot: slot as number | null }] : []
      ),
      ...(account.laboratory
          ? [{ upgrade: account.laboratory, group: 'lab' as const, slot: null as number | null }]
          : []),
    ]
        .filter(item => item.upgrade.status === 'active')
        .map(({ upgrade, group, slot }) => ({
          id: upgrade.id,
          name: upgrade.name,
          // Niveau affiché dans la notification : « 4→5 ».
          level: upgrade.levelFrom ? `${upgrade.levelFrom}→${upgrade.levelTo ?? '?'}` : undefined,
          // Fin réelle : potions et apprenti inclus (même modèle que l'affichage).
          endsAt: projectUpgradeEndAt(upgrade, account, group, slot),
        }))

    return {
      id: account.id,
      name: account.profile.name,
      tag: account.profile.tag,
      enabled: settings.enabled,
      settings,
      upgrades,
    }
  })

  const body = JSON.stringify({
    installationId: getInstallationId(),
    subscription,
    accounts: payload,
  })

  // Aucun POST si les données sont identiques.
  if (body === lastSyncedPayload) return

  const response = await fetch('/api/push-sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body,
  })

  if (!response.ok) {
    throw new Error(
        response.status === 429
            ? 'Trop de synchronisations. Réessaie dans une minute.'
            : await serverError(response, 'Impossible de synchroniser les notifications avec le serveur')
    )
  }

  // Diagnostic : nombre de tâches réellement programmées côté serveur.
  const result = await response.json().catch(() => null) as { jobs?: number } | null
  console.info('[push] tâches programmées côté serveur :', result?.jobs)

  // On mémorise uniquement après une synchronisation réussie.
  lastSyncedPayload = body
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - base64String.length % 4) % 4)

  const base64 = (base64String + padding)
      .replace(/-/g, '+')
      .replace(/_/g, '/')

  const raw = atob(base64)

  return Uint8Array.from(
      [...raw].map(char => char.charCodeAt(0))
  )
}