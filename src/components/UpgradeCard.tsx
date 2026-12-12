import type { Upgrade } from '../types'
import { UpgradeTimer } from './UpgradeTimer'
import { FlaskConical, Plus } from 'lucide-react'

type Props = {
 title: string
 upgrade: Upgrade | null
 onEdit: () => void
 onValidate: () => void
 onDelete: () => void
}

export function UpgradeCard({ title, upgrade, onEdit, onValidate, onDelete }: Props) {
 const normalizedName = upgrade?.name
     .toLocaleLowerCase('fr')
     .normalize('NFD')
     .replace(/[\u0300-\u036f]/g, '')
     .replace(/[^a-z0-9]/g, '')

 const isSpecialGuardian = ['artilleuse', 'destructeur', 'bucheur'].includes(normalizedName ?? '')

 return (
     <section className="lab-card">
      <div className="lab-card-heading">
       <span className="lab-icon"><FlaskConical size={19} /></span>
       <div>
        <strong>{upgrade?.name ?? title}</strong>
        <small>
         {upgrade
             ? `${upgrade.category === 'brigade'
                 ? 'Brigade'
                 : upgrade.category === 'troop'
                     ? 'Troupe'
                     : upgrade.category === 'spell'
                         ? 'Sort'
                         : upgrade.category === 'siege'
                             ? 'Engin de siège'
                             : upgrade.category === 'hero'
                                 ? 'Héros'
                                 : 'Bâtiment'}${upgrade.levelFrom && !isSpecialGuardian
                 ? ` · Niv. ${upgrade.levelFrom} → ${upgrade.levelTo ?? '?'}`
                 : ''}`
             : 'Disponible'}
        </small>
       </div>
       <span className={`status-pill ${upgrade ? 'status-busy' : 'status-free'}`}>
          {upgrade ? 'En activité' : 'Disponible'}
        </span>
      </div>

      {upgrade ? (
          <>
           <UpgradeTimer upgrade={upgrade} />
           <div className="card-actions">
            <button className="btn-primary" onClick={onValidate}>Valider</button>
            <button className="btn" onClick={onEdit}>Modifier</button>
            <button className="btn-danger" onClick={onDelete}>Annuler</button>
           </div>
          </>
      ) : (
          <button className="add-upgrade-button" onClick={onEdit}>
           <Plus size={16} /> Ajouter une recherche
          </button>
      )}
     </section>
 )
}
