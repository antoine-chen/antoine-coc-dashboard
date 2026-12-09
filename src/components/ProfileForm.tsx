import { useState } from 'react'

export function ProfileForm({ workerCount, onSave, onClose }: {
 workerCount: number
 onSave: (count: number) => void
 onClose: () => void
}) {
 const [count, setCount] = useState(workerCount)
 return <form className="space-y-4" onSubmit={event => { event.preventDefault(); onSave(count); onClose() }}>
  <div>
   <h3 className="font-semibold text-stone-800">Configuration du compte</h3>
   <p className="mt-1 text-sm text-stone-500">Les informations du joueur sont synchronisées depuis Supercell et ne sont pas modifiables ici.</p>
  </div>
  <label className="field">Nombre d’ouvriers
   <select value={count} onChange={event => setCount(Number(event.target.value))}>
    {[2, 3, 4, 5, 6].map(value => <option key={value} value={value}>{value} ouvriers</option>)}
   </select>
  </label>
  <p className="text-xs text-stone-500">Les améliorations des ouvriers masqués sont conservées si tu diminues temporairement leur nombre.</p>
  <div className="flex flex-wrap gap-2">
   <button className="btn-primary" type="submit">Enregistrer</button>
   <button className="btn" type="button" onClick={onClose}>Fermer</button>
  </div>
 </form>
}
