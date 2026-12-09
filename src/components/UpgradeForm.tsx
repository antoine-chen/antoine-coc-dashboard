import { useState } from 'react'
import type { Upgrade, UpgradeCategory } from '../types'
import { CATEGORY_OPTIONS, UPGRADE_CATALOG } from '../data/catalog'
type Props={initial?:Upgrade|null; onSave:(upgrade:Upgrade)=>void; onCancel:()=>void}
export function UpgradeForm({initial,onSave,onCancel}:Props) {
  const [name,setName]=useState(initial?.name??'')
  const [category,setCategory]=useState<UpgradeCategory>(initial?.category??'building')
  const [from,setFrom]=useState(initial?.levelFrom?.toString()??'')
  const [to,setTo]=useState(initial?.levelTo?.toString()??'')
  const [duration,setDuration]=useState(initial?.durationMinutes?.toString()??'')
  const [manual,setManual]=useState(initial?.manualDuration??true)
  const suggestions=UPGRADE_CATALOG.filter(x=>x.category===category)
  function submit(e:React.FormEvent){e.preventDefault();const minutes=Math.max(1,Number(duration));const now=Date.now();onSave({id:initial?.id??crypto.randomUUID(),name:name.trim(),category,levelFrom:from?Number(from):undefined,levelTo:to?Number(to):undefined,durationMinutes:minutes,startedAt:initial?.startedAt??now,endsAt:now+minutes*60000,status:'active',manualDuration:manual})}
  return <form className="space-y-3" onSubmit={submit}>
    <label className="field">Catégorie<select value={category} onChange={e=>setCategory(e.target.value as UpgradeCategory)}>{CATEGORY_OPTIONS.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
    <label className="field">Élément<input required list="upgrade-names" value={name} onChange={e=>setName(e.target.value)} placeholder="Nom de l'amélioration"/><datalist id="upgrade-names">{suggestions.map(x=><option key={x.name} value={x.name}/>)}</datalist></label>
    <div className="grid grid-cols-2 gap-3"><label className="field">Niveau actuel<input type="number" min="1" value={from} onChange={e=>setFrom(e.target.value)} placeholder="Facultatif"/></label><label className="field">Niveau cible<input type="number" min="1" value={to} onChange={e=>setTo(e.target.value)} placeholder="Facultatif"/></label></div>
    <label className="field">Durée (heures)<input required type="number" min="0.1" step="0.1" value={duration?Number(duration)/60:''} onChange={e=>setDuration(String(Number(e.target.value)*60))} placeholder="Saisir la durée"/></label>
    <p className="text-xs text-slate-400">La durée est saisie manuellement tant qu'une base fiable de niveaux/durées n'est pas intégrée.</p>
    <div className="flex gap-2"><button className="btn-primary" type="submit">Enregistrer</button><button className="btn" type="button" onClick={onCancel}>Annuler</button></div>
  </form>
}
