import { openDB } from 'idb'
import type { AppData } from '../types'
const DB_NAME = 'coc-dashboard'
const STORE = 'app'
async function db() {
  return openDB(DB_NAME, 1, {upgrade(database) { database.createObjectStore(STORE) }})
}
export async function loadData(): Promise<AppData> {
  try { const database = await db(); return (await database.get(STORE,'state')) ?? {accounts:[]} }
  catch { return JSON.parse(localStorage.getItem('coc-dashboard-fallback') || '{"accounts":[]}') as AppData }
}
export async function saveData(data: AppData): Promise<void> {
  try { const database = await db(); await database.put(STORE,data,'state') }
  catch { localStorage.setItem('coc-dashboard-fallback',JSON.stringify(data)) }
}
