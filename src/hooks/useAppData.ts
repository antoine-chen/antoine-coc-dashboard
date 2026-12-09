import { useEffect, useState } from 'react'
import type { AppData } from '../types'
import { loadData, saveData } from '../services/storage'
export function useAppData() {
  const [data,setData] = useState<AppData>({accounts:[]})
  const [ready,setReady] = useState(false)
  useEffect(()=>{loadData().then(setData).finally(()=>setReady(true))},[])
  useEffect(()=>{if(ready) void saveData(data)},[data,ready])
  return {data,setData,ready}
}
