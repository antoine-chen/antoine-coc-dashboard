import { openDB } from 'idb'
import { normalizePlayerTag } from '../data/defaults'

const DB_NAME = 'coc-dashboard'
const DB_VERSION = 2
const APP_STORE = 'app'
const STORE = 'ranked-battles'

type RankedBattleRecord = {
    tag: string
    cycleStart: number
    battleKeys: string[]
    updatedAt: number
}

let databasePromise: ReturnType<typeof openDB> | null = null

async function getDatabase() {
    if (!databasePromise) {
        databasePromise = openDB(DB_NAME, DB_VERSION, {
            upgrade(database) {
                if (!database.objectStoreNames.contains(APP_STORE)) database.createObjectStore(APP_STORE)
                if (!database.objectStoreNames.contains(STORE)) database.createObjectStore(STORE)
            },
        }).catch(error => {
            databasePromise = null
            throw error
        })
    }
    return databasePromise
}

/**
 * Fusionne les attaques observées pendant le cycle en cours avec celles déjà
 * enregistrées sur cet appareil. Les clés sont dédupliquées pour ne jamais
 * compter deux fois une attaque déjà vue.
 */
export async function saveAndCountRankedBattles(tag: string, cycleStart: number, newBattleKeys: string[]): Promise<number> {
    const normalizedTag = normalizePlayerTag(tag)
    if (!normalizedTag) return 0

    const database = await getDatabase()
    const key = `${normalizedTag}:${cycleStart}`
    const transaction = database.transaction(STORE, 'readwrite')
    const store = transaction.objectStore(STORE)
    const previous = await store.get(key) as RankedBattleRecord | undefined
    const battleKeys = new Set(previous?.battleKeys ?? [])

    for (const battleKey of newBattleKeys) {
        if (typeof battleKey === 'string' && battleKey.trim()) battleKeys.add(battleKey)
    }

    const record: RankedBattleRecord = {
        tag: normalizedTag,
        cycleStart,
        battleKeys: [...battleKeys],
        updatedAt: Date.now(),
    }

    await store.put(record, key)
    await transaction.done
    return record.battleKeys.length
}
