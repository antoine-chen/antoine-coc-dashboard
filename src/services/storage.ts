import { openDB } from 'idb'
import type { AppData } from '../types'

const DB_NAME = 'coc-dashboard'
const STORE = 'app'

type Database = Awaited<ReturnType<typeof openDB>>
let database: Database | null = null
let databasePromise: Promise<Database> | null = null

/** Réutilise la même connexion IndexedDB au lieu de la rouvrir à chaque sauvegarde. */
async function db(): Promise<Database> {
  if (database) return database

  if (!databasePromise) {
    databasePromise = openDB(DB_NAME, 1, {
      upgrade(connection) {
        if (!connection.objectStoreNames.contains(STORE)) {
          connection.createObjectStore(STORE)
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

export async function loadData(): Promise<AppData> {
  try {
    const connection = await db()
    return (await connection.get(STORE, 'state')) ?? { accounts: [] }
  } catch {
    try {
      return JSON.parse(localStorage.getItem('coc-dashboard-fallback') || '{"accounts":[]}') as AppData
    } catch {
      return { accounts: [] }
    }
  }
}

export async function saveData(data: AppData): Promise<void> {
  try {
    const connection = await db()
    await connection.put(STORE, data, 'state')
  } catch {
    // Le fallback reste disponible si IndexedDB est bloqué ou indisponible.
    try {
      localStorage.setItem('coc-dashboard-fallback', JSON.stringify(data))
    } catch {
      // Certains contextes privés/interdits bloquent également localStorage.
    }
  }
}
