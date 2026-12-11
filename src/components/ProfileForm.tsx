import { useState } from 'react'
import type { UpgradeNotificationSettings } from '../types'

export function ProfileForm({ workerCount, builderApprenticeLevel, labAssistantLevel, regularClanTag, leagueClanTag, notifications, onSave, onClose }: {
 workerCount: number
 builderApprenticeLevel: number
 labAssistantLevel: number
 regularClanTag: string
 leagueClanTag: string
 notifications: UpgradeNotificationSettings
 onSave: (settings: { workerCount: number; builderApprenticeLevel: number; labAssistantLevel: number; regularClanTag: string; leagueClanTag: string; notifications: UpgradeNotificationSettings }) => void
 onClose: () => void
}) {
 const [count, setCount] = useState(workerCount)
 const [builderLevel, setBuilderLevel] = useState(builderApprenticeLevel || 1)
 const [labLevel, setLabLevel] = useState(labAssistantLevel || 1)
 const [gdcTag, setGdcTag] = useState(regularClanTag)
 const [ldcTag, setLdcTag] = useState(leagueClanTag)
 const [notify, setNotify] = useState<UpgradeNotificationSettings>(notifications)
 return <form className="space-y-4" onSubmit={event => { event.preventDefault(); onSave({ workerCount: count, builderApprenticeLevel: builderLevel, labAssistantLevel: labLevel, regularClanTag: gdcTag, leagueClanTag: ldcTag, notifications: notify }); onClose() }}>
  <div>
   <h3 className="font-semibold text-stone-800">Configuration du compte</h3>
   <p className="mt-1 text-sm text-stone-500">Les informations du joueur sont synchronisées depuis Supercell. Tu peux définir séparément les clans dans lesquels tu participes aux guerres.</p>
  </div>
  <label className="field">Nombre d’ouvriers
   <select value={count} onChange={event => setCount(Number(event.target.value))}>
    {[2, 3, 4, 5, 6].map(value => <option key={value} value={value}>{value} ouvriers</option>)}
   </select>
  </label>
  <label className="field">Niveau de l’apprenti ouvrier
   <select value={builderLevel} onChange={event => setBuilderLevel(Number(event.target.value))}>{Array.from({ length: 8 }, (_, i) => <option key={i + 1} value={i + 1}>Niveau {i + 1}</option>)}</select>
  </label>
  <label className="field">Niveau de l’apprenti laboratoire
   <select value={labLevel} onChange={event => setLabLevel(Number(event.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>Niveau {i + 1}</option>)}</select>
  </label>
  <label className="field">TAG du clan GDC
   <input value={gdcTag} onChange={event => setGdcTag(event.target.value)} placeholder="#TAGDUCLAN" autoComplete="off" />
  </label>
  <label className="field">TAG du clan LDC
   <input value={ldcTag} onChange={event => setLdcTag(event.target.value)} placeholder="#TAGDUCLAN" autoComplete="off" />
  </label>
  <p className="text-xs text-stone-500">Tu peux mettre le même TAG ou deux TAG différents. Laisse un champ vide si tu ne participes pas à ce type de guerre. Les TAG sont enregistrés pour ce compte joueur.</p>
  <div className="notification-settings-block">
   <h3 className="font-semibold text-stone-800">Notifications des améliorations</h3>
   <p className="mt-1 text-sm text-stone-500">Ces réglages s’appliquent uniquement à ce compte.</p>
   <label className="notification-setting-toggle"><input type="checkbox" checked={notify.enabled} onChange={e => setNotify(v => ({ ...v, enabled: e.target.checked }))}/> Activer les notifications pour ce compte</label>
   <div className="notification-setting-options" aria-disabled={!notify.enabled}>
    <label className="notification-setting-toggle"><input type="checkbox" disabled={!notify.enabled} checked={notify.beforeEnabled} onChange={e => setNotify(v => ({ ...v, beforeEnabled: e.target.checked }))}/> Notification avant la fin</label>
    <label className="field">Délai avant la fin<select disabled={!notify.enabled || !notify.beforeEnabled} value={notify.beforeMinutes} onChange={e => setNotify(v => ({ ...v, beforeMinutes: Number(e.target.value) }))}>{[5,10,15,30,60,120,360,720,1440].map(n => <option key={n} value={n}>{n < 60 ? `${n} minutes` : n < 1440 ? `${n/60} h` : '24 h'}</option>)}</select></label>
    <label className="notification-setting-toggle"><input type="checkbox" disabled={!notify.enabled} checked={notify.endEnabled} onChange={e => setNotify(v => ({ ...v, endEnabled: e.target.checked }))}/> Notification à la fin</label>
    <label className="notification-setting-toggle"><input type="checkbox" disabled={!notify.enabled} checked={notify.remindersEnabled} onChange={e => setNotify(v => ({ ...v, remindersEnabled: e.target.checked }))}/> Relances si l’amélioration n’est pas validée</label>
    <div className="notification-setting-grid"><label className="field">Nombre de relances<select disabled={!notify.enabled || !notify.remindersEnabled} value={notify.reminderCount} onChange={e => setNotify(v => ({ ...v, reminderCount: Number(e.target.value) }))}>{[1,2,3,4,5].map(n => <option key={n} value={n}>{n}</option>)}</select></label><label className="field">Intervalle<select disabled={!notify.enabled || !notify.remindersEnabled} value={notify.reminderIntervalMinutes} onChange={e => setNotify(v => ({ ...v, reminderIntervalMinutes: Number(e.target.value) }))}>{[5,10,15,30,60].map(n => <option key={n} value={n}>{n} min</option>)}</select></label></div>
   </div>
  </div>
  <p className="text-xs text-stone-500">Les améliorations des ouvriers masqués sont conservées si tu diminues temporairement leur nombre.</p>
  <div className="flex flex-wrap gap-2">
   <button className="btn-primary" type="submit">Enregistrer</button>
   <button className="btn" type="button" onClick={onClose}>Fermer</button>
  </div>
 </form>
}
