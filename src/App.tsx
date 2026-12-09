import { useState } from 'react'
import { DashboardPage } from './pages/DashboardPage'
import { useAppData } from './hooks/useAppData'
import { createAccount } from './data/defaults'
import { Download, Upload } from 'lucide-react'
export default function App() {
 const {data,setData,ready}=useAppData()
 const [showAdd,setShowAdd]=useState(false),[tag,setTag]=useState('')
 function add(){const account=createAccount(tag.trim().toUpperCase());setData(d=>({...d,accounts:[...d.accounts,account]}));setTag('');setShowAdd(false)}
 function exportData(){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='coc-dashboard-backup.json';a.click();URL.revokeObjectURL(url)}
 function importData(file?:File){if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const parsed=JSON.parse(String(reader.result));if(Array.isArray(parsed.accounts))setData(parsed);else alert('Fichier invalide')}catch{alert('Impossible de lire ce fichier')}};reader.readAsText(file)}
 if(!ready)return <div className="grid min-h-screen place-items-center text-slate-300">Chargement du dashboard…</div>
 return <main className="mx-auto min-h-screen max-w-7xl px-4 py-6 sm:px-6">
  <div className="mb-5 flex justify-end gap-2"><button className="btn" onClick={exportData}><Download size={15}/> Exporter</button><label className="btn cursor-pointer"><Upload size={15}/> Importer<input className="hidden" type="file" accept="application/json" onChange={e=>importData(e.target.files?.[0])}/></label></div>
  <DashboardPage accounts={data.accounts} onChange={accounts=>setData(d=>({...d,accounts}))} onAdd={()=>setShowAdd(true)}/>
  <footer className="mt-8 text-center text-xs text-slate-600">Prototype local · Les données restent sur cet appareil.</footer>
  {showAdd&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4"><form className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-5" onSubmit={e=>{e.preventDefault();add()}}><h2 className="text-lg font-bold">Ajouter un compte</h2><label className="field">TAG du joueur<input autoFocus value={tag} onChange={e=>setTag(e.target.value)} placeholder="#ABC123" /></label><p className="text-xs text-slate-400">Le profil est modifiable ensuite. La connexion à l'API Supercell sera ajoutée via un backend sécurisé.</p><div className="flex gap-2"><button className="btn-primary">Créer le compte</button><button type="button" className="btn" onClick={()=>setShowAdd(false)}>Annuler</button></div></form></div>}
 </main>
}
