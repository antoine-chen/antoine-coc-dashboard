import { openDB } from 'idb'
import type { AppData } from '../types'

const DB_NAME = 'coc-dashboard'
const STORE = 'app'
const RANKED_STORE = 'ranked-battles'
const FALLBACK_KEY = 'coc-dashboard-fallback'

type Database = Awaited<ReturnType<typeof openDB>>
let database: Database | null = null
let databasePromise: Promise<Database> | null = null

/** Réutilise la même connexion IndexedDB au lieu de la rouvrir à chaque sauvegarde. */
async function db(): Promise<Database> {
  if (database) return database

  if (!databasePromise) {
    databasePromise = openDB(DB_NAME, 2, {
      upgrade(connection) {
        if (!connection.objectStoreNames.contains(STORE)) {
          connection.createObjectStore(STORE)
        }
        if (!connection.objectStoreNames.contains(RANKED_STORE)) {
          connection.createObjectStore(RANKED_STORE)
        }
      },
    }).then(connection => {
      database = connection
      return connection
    }).catch(error => {
      // Autorise une nouvelle tentative si l'ouverture échoue temporairement.
      databasePromise = null
      throw error
    })
  }

  return databasePromise
}

function readFallback(): AppData | null {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AppData
    return parsed && Array.isArray(parsed.accounts) ? parsed : null
  } catch {
    return null
  }
}

async function readIndexedDb(): Promise<AppData | undefined> {
  const connection = await db()
  return (await connection.get(STORE, 'state')) as AppData | undefined
}

/**
 * Renvoie :
 * - les données enregistrées ;
 * - un état vide UNIQUEMENT si la lecture a réussi et qu'il n'y a rien (première utilisation) ;
 * - `null` si la lecture a échoué : l'appelant ne doit alors surtout pas sauvegarder par-dessus.
 */
export async function loadData(): Promise<AppData | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const saved = await readIndexedDb()
      if (saved) return saved
      return readFallback() ?? { accounts: [] }
    } catch {
      // Deuxième tentative : l'échec d'ouverture peut être temporaire.
    }
  }
  return readFallback()
}

export async function saveData(data: AppData): Promise<void> {
  try {
    const connection = await db()
    await connection.put(STORE, data, 'state')
  } catch {
    // Le fallback reste disponible si IndexedDB est bloqué ou indisponible.
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(data))
    } catch {
      // Certains contextes privés/interdits bloquent également localStorage.
    }
  }
}