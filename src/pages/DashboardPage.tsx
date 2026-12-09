import { useState } from 'react'
import { ChevronDown, ChevronUp, Plus, Settings2, Swords } from 'lucide-react'
import type { Account, Upgrade } from '../types'
import { UpgradeCard } from '../components/UpgradeCard'
import { UpgradeForm } from '../components/UpgradeForm'
import { ProfileForm } from '../components/ProfileForm'
import { notifyUpgrade, requestNotificationPermission } from '../services/notifications'
import { formatDate } from '../utils/time'
export function DashboardPage({accounts,onChange,onAdd}:{accounts:Account[];onChange:(a:Account[])=>void;onAdd:()=>void}) {
 const [editing,setEditing]=useState<{accountId:string;slot:number|null;upgrade:Upgrade|null}|null>(null)
 const [profileId,setProfileId]=useState<string|null>(null)
 const update=(id:string,fn:(a:Account)=>Account)=>onChange(accounts.map(a=>a.id===id?fn(a):a))
 const saveUpgrade=(id:string,slot:number|null,u:Upgrade)=>update(id,a=>({...a,workers:slot===null?a.workers:a.workers.map((x,i)=>i===slot?u:x),laboratory:slot===null?u:a.laboratory}))
 const remove=(id:string,slot:number|null)=>update(id,a=>({...a,workers:slot===null?a.workers:a.workers.map((x,i)=>i===slot?null:x),laboratory:slot===null?null:a.laboratory}))
 const validate=(id:string,slot:number|null,u:Upgrade)=>{notifyUpgrade(u,'reminder');remove(id,slot)}
 return <div className="space-y-5">
  <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Gestion multi-comptes</p><h1 className="text-2xl font-bold">COC Dashboard</h1><p className="text-sm text-slate-400">Tes ouvriers et ton laboratoire au même endroit.</p></div><button className="btn-primary" onClick={onAdd}><Plus size={16}/> Ajouter un compte</button></header>
  {accounts.length===0&&<div className="panel py-12 text-center"><Swords className="mx-auto mb-3 text-amber-300" size={32}/><h2 className="text-lg font-semibold">Bienvenue sur ton dashboard</h2><p className="mt-1 text-sm text-slate-400">Ajoute ton premier compte avec son TAG pour commencer.</p><button className="btn-primary mt-4" onClick={onAdd}>Ajouter mon compte</button></div>}
  {accounts.map(a=><article className="panel space-y-4" key={a.id}>
   <div className="flex flex-wrap items-center justify-between gap-3">
    <button className="flex min-w-0 items-center gap-3 text-left" onClick={()=>update(a.id,x=>({...x,expanded:!x.expanded}))}>{a.expanded?<ChevronUp/>:<ChevronDown/>}<div className="min-w-0"><h2 className="truncate text-lg font-bold">{a.profile.name}</h2><p className="text-xs text-slate-400">{a.profile.tag||'TAG à renseigner'} · HDV {a.profile.townHallLevel} · {a.profile.clanName||'Sans clan'}</p></div></button>
    <button className="btn" onClick={()=>setProfileId(a.id)}><Settings2 size={15}/> Profil</button>
   </div>
   {a.expanded&&<><div className="grid grid-cols-3 gap-2 sm:grid-cols-5"><div className="stat"><b>{a.profile.xpLevel}</b><span>XP</span></div><div className="stat"><b>{a.profile.trophies}</b><span>Trophées</span></div><div className="stat"><b>{a.profile.league}</b><span>Ligue</span></div><div className="stat"><b>{a.workerCount}/6</b><span>Ouvriers</span></div><div className="stat"><b>{a.laboratory?'Occupé':'Libre'}</b><span>Laboratoire</span></div></div>
   <div><h3 className="mb-3 text-sm font-semibold text-slate-300">Ouvriers</h3><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{a.workers.slice(0,a.workerCount).map((u,i)=><UpgradeCard key={i} title={`Ouvrier ${i+1}`} upgrade={u} onEdit={()=>setEditing({accountId:a.id,slot:i,upgrade:u})} onDelete={()=>remove(a.id,i)} onValidate={()=>u&&validate(a.id,i,u)}/>)}</div></div>
   <div><h3 className="mb-3 text-sm font-semibold text-slate-300">Laboratoire</h3><UpgradeCard title="Laboratoire" upgrade={a.laboratory} onEdit={()=>setEditing({accountId:a.id,slot:null,upgrade:a.laboratory})} onDelete={()=>remove(a.id,null)} onValidate={()=>a.laboratory&&validate(a.id,null,a.laboratory)}/></div>
   <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-700 pt-3"><p className="text-xs text-slate-500">Assistant ouvriers niv. {a.builderApprenticeLevel} · Assistant labo niv. {a.labAssistantLevel}</p><button className="btn" onClick={async()=>{try{await requestNotificationPermission();alert('Autorisation de notification : '+Notification.permission)}catch(e){alert(e instanceof Error?e.message:'Erreur')}}}>Activer les notifications</button></div>
   </>}
   {profileId===a.id&&<div className="rounded-xl border border-slate-700 bg-slate-900 p-4"><h3 className="mb-3 font-semibold">Modifier le profil</h3><ProfileForm profile={a.profile} workerCount={a.workerCount} onSave={(p,n)=>update(a.id,x=>({...x,profile:p,workerCount:n}))} onClose={()=>setProfileId(null)}/></div>}
  </article>)}
  {editing&&<div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-4"><div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-5"><h2 className="mb-4 text-lg font-bold">{editing.slot===null?'Amélioration du laboratoire':`Ouvrier ${editing.slot+1}`}</h2><UpgradeForm initial={editing.upgrade} onSave={u=>{saveUpgrade(editing.accountId,editing.slot,u);setEditing(null)}} onCancel={()=>setEditing(null)}/></div></div>}
 </div>
}
