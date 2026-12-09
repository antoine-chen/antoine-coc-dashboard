import { useState } from 'react'
import type { PlayerProfile } from '../types'
export function ProfileForm({profile,workerCount,onSave,onClose}:{profile:PlayerProfile;workerCount:number;onSave:(p:PlayerProfile,n:number)=>void;onClose:()=>void}) {
 const [p,setP]=useState(profile),[count,setCount]=useState(workerCount)
 const field=(key:keyof PlayerProfile,label:string,type='text')=><label className="field">{label}<input type={type} value={String(p[key])} onChange={e=>setP({...p,[key]:type==='number'?Number(e.target.value):e.target.value})}/></label>
 return <form className="space-y-3" onSubmit={e=>{e.preventDefault();onSave(p,count);onClose()}}>
  <div className="grid grid-cols-2 gap-3">{field('name','Pseudo')}{field('tag','TAG')}</div>
  <div className="grid grid-cols-2 gap-3">{field('townHallLevel','Niveau HDV','number')}{field('xpLevel','Niveau XP','number')}</div>
  <div className="grid grid-cols-2 gap-3">{field('trophies','Trophées','number')}{field('league','Ligue')}</div>{field('clanName','Nom du clan')}
  <label className="field">Nombre d'ouvriers<select value={count} onChange={e=>setCount(Number(e.target.value))}>{[2,3,4,5,6].map(n=><option key={n} value={n}>{n} ouvriers</option>)}</select></label>
  <p className="text-xs text-slate-400">Le nombre d'ouvriers est propre à ce compte. Les emplacements masqués restent enregistrés si tu réduis temporairement leur nombre.</p>
  <div className="flex gap-2"><button className="btn-primary">Enregistrer</button><button type="button" className="btn" onClick={onClose}>Fermer</button></div>
 </form>
}
