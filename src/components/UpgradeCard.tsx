import type { Upgrade } from '../types'
import { UpgradeTimer } from './UpgradeTimer'
type Props={title:string;upgrade:Upgrade|null;onEdit:()=>void;onValidate:()=>void;onDelete:()=>void}
export function UpgradeCard({title,upgrade,onEdit,onValidate,onDelete}:Props) {
 return <section className="panel">
  <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{title}</h3><span className="text-xs text-slate-400">{upgrade?'En activité':'Disponible'}</span></div>
  {upgrade?<><p className="mt-3 font-medium">{upgrade.name}{upgrade.levelFrom?` · niv. ${upgrade.levelFrom} → ${upgrade.levelTo??'?'}`:''}</p><UpgradeTimer upgrade={upgrade}/><div className="mt-4 flex flex-wrap gap-2"><button className="btn-primary" onClick={onValidate}>Valider</button><button className="btn" onClick={onEdit}>Modifier</button><button className="btn-danger" onClick={onDelete}>Annuler</button></div></>:<button className="btn mt-4" onClick={onEdit}>+ Ajouter une amélioration</button>}
 </section>
}
