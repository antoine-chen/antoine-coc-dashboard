import { useEffect, useState } from 'react'
import type { AppData } from '../types'
import { loadData, saveData } from '../services/storage'
import { normalizePlayerTag } from '../data/defaults'
export function useAppData() {
  const [data,setData] = useState<AppData>({accounts:[]})
  const [ready,setReady] = useState(false)
  useEffect(()=>{loadData().then(saved=>{
    const seen = new Set<string>()
    const accounts = saved.accounts.filter(account=>{
      const tag = normalizePlayerTag(account.profile?.tag ?? '')
      if (!tag || seen.has(tag)) return false
      seen.add(tag)
      return true
    }).map(account=>{
      // Anciennes versions créaient un faux profil par défaut : ne plus afficher ces valeurs comme des données Supercell.
      if (account.profile?.name !== 'Nouveau joueur') return account
      return {...account, profile:{...account.profile, name:'Profil à synchroniser', townHallLevel:null, xpLevel:null, trophies:null, league:null, clanName:null}}
    })
    setData({...saved,accounts})
  }).finally(()=>setReady(true))},[])
  useEffect(()=>{if(ready) void saveData(data)},[data,ready])
  return {data,setData,ready}
}
