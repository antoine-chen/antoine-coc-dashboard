import type { Account, AppData } from '../types'
export const createAccount = (tag = ''): Account => ({
  id: crypto.randomUUID(),
  profile: {name:'Nouveau joueur',tag, townHallLevel:19,xpLevel:1,trophies:0,league:'Non classé',clanName:''},
  workerCount:6, workers:Array.from({length:6},()=>null), laboratory:null,
  builderApprenticeLevel:0,labAssistantLevel:0,expanded:true,
})
export const DEFAULT_DATA: AppData = { accounts: [] }
