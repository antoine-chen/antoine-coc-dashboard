import { useEffect, useRef, useState } from 'react'
import type { AppData } from '../types'
import { loadData, saveData } from '../services/storage'
import { normalizePlayerTag } from '../data/defaults'

export function useAppData() {
  const [data, setData] = useState<AppData>({ accounts: [] })
  const [ready, setReady] = useState(false)
  // Si la lecture échoue, on n'écrit JAMAIS par-dessus les données existantes.
  const [loadFailed, setLoadFailed] = useState(false)

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    loadData()
        .then(saved => {
          if (!saved || !Array.isArray(saved.accounts)) {
            setLoadFailed(true)
            return
          }

          const seen = new Set<string>()

          const accounts = saved.accounts
              .filter(account => {
                const tag = normalizePlayerTag(account?.profile?.tag ?? '')

                if (!tag || seen.has(tag)) return false

                seen.add(tag)
                return true
              })
              .map(account => {
                if (account.profile?.name !== 'Nouveau joueur') {
                  return account
                }

                return {
                  ...account,
                  profile: {
                    ...account.profile,
                    name: 'Profil à synchroniser',
                    townHallLevel: null,
                    xpLevel: null,
                    trophies: null,
                    league: null,
                    clanName: null,
                  },
                }
              })

          setData({ ...saved, accounts })
        })
        .catch(() => setLoadFailed(true))
        .finally(() => setReady(true))
  }, [])

  // Regroupe les sauvegardes rapprochées.
  useEffect(() => {
    if (!ready || loadFailed) return

    if (saveTimer.current) {
      clearTimeout(saveTimer.current)
    }

    saveTimer.current = setTimeout(() => {
      saveTimer.current = null
      void saveData(data)
    }, 250)

    return () => {
      if (saveTimer.current) {
        clearTimeout(saveTimer.current)
      }
    }
  }, [data, ready, loadFailed])

  // Sauvegarde la dernière modification avant de quitter la page.
  useEffect(() => {
    const flush = () => {
      if (loadFailed) return
      if (saveTimer.current) {
        clearTimeout(saveTimer.current)
        saveTimer.current = null
        void saveData(data)
      }
    }

    window.addEventListener('pagehide', flush)

    return () => {
      window.removeEventListener('pagehide', flush)
    }
  }, [data, loadFailed])

  return { data, setData, ready, loadFailed }
}