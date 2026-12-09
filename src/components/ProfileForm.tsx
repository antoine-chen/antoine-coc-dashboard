import { useState } from 'react'

export function ProfileForm({ workerCount, regularClanTag, leagueClanTag, onSave, onClose }: {
 workerCount: number
 regularClanTag: string
 leagueClanTag: string
 onSave: (settings: { workerCount: number; regularClanTag: string; leagueClanTag: string }) => void
 onClose: () => void
}) {
 const [count, setCount] = useState(workerCount)
 const [gdcTag, setGdcTag] = useState(regularClanTag)
 const [ldcTag, setLdcTag] = useState(leagueClanTag)
 return <form className="space-y-4" onSubmit={event => { event.preventDefault(); onSave({ workerCount: count, regularClanTag: gdcTag, leagueClanTag: ldcTag }); onClose() }}>
  <div>
   <h3 className="font-semibold text-stone-800">Configuration du compte</h3>
   <p className="mt-1 text-sm text-stone-500">Les informations du joueur sont synchronisées depuis Supercell. Tu peux définir séparément les clans dans lesquels tu participes aux guerres.</p>
  </div>
  <label className="field">Nombre d’ouvriers
   <select value={count} onChange={event => setCount(Number(event.target.value))}>
    {[2, 3, 4, 5, 6].map(value => <option key={value} value={value}>{value} ouvriers</option>)}
   </select>
  </label>
  <label className="field">TAG du clan GDC
   <input value={gdcTag} onChange={event => setGdcTag(event.target.value)} placeholder="#TAGDUCLAN" autoComplete="off" />
  </label>
  <label className="field">TAG du clan LDC
   <input value={ldcTag} onChange={event => setLdcTag(event.target.value)} placeholder="#TAGDUCLAN" autoComplete="off" />
  </label>
  <p className="text-xs text-stone-500">Tu peux mettre le même TAG ou deux TAG différents. Laisse un champ vide si tu ne participes pas à ce type de guerre. Les TAG sont enregistrés pour ce compte joueur.</p>
  <p className="text-xs text-stone-500">Les améliorations des ouvriers masqués sont conservées si tu diminues temporairement leur nombre.</p>
  <div className="flex flex-wrap gap-2">
   <button className="btn-primary" type="submit">Enregistrer</button>
   <button className="btn" type="button" onClick={onClose}>Fermer</button>
  </div>
 </form>
}
