import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Upgrade, UpgradeCategory } from '../types'
import { UPGRADE_CATALOG, CATEGORY_LABELS } from '../data/catalog'
import { upgradeImage, ASSETS } from '../data/assets'

type Props = { initial?: Upgrade | null; mode: 'worker' | 'laboratory'; onSave: (upgrade: Upgrade) => void; onCancel: () => void }
const WORKER_CATEGORIES: UpgradeCategory[] = ['building', 'hero']
const LAB_CATEGORIES: UpgradeCategory[] = ['troop', 'spell', 'siege', 'brigade']
const units = [{ value: 1, label: 'minutes' }, { value: 60, label: 'heures' }, { value: 1440, label: 'jours' }]
function initialDuration(minutes?: number) { if (!minutes) return { amount: '', unit: 60 }; if (minutes % 1440 === 0) return { amount: String(minutes / 1440), unit: 1440 }; if (minutes % 60 === 0) return { amount: String(minutes / 60), unit: 60 }; return { amount: String(minutes), unit: 1 } }
export function UpgradeForm({ initial, mode, onSave, onCancel }: Props) {
  const allowed = mode === 'worker' ? WORKER_CATEGORIES : LAB_CATEGORIES
  const [category, setCategory] = useState<UpgradeCategory>(initial?.category && allowed.includes(initial.category) ? initial.category : allowed[0])
  const [search, setSearch] = useState(initial?.name ?? '')
  const [selected, setSelected] = useState(initial?.name ?? '')
  const [duration, setDuration] = useState(initialDuration(initial?.durationMinutes))
  const [from, setFrom] = useState(initial?.levelFrom?.toString() ?? '')
  const [to, setTo] = useState(initial?.levelTo?.toString() ?? '')
  const [error, setError] = useState('')
  const suggestions = useMemo(() => UPGRADE_CATALOG.filter(item => item.category === category && item.name.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))), [category, search])
  const minutes = Number(duration.amount) * duration.unit
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!selected) { setError('Sélectionne un élément dans la liste.'); return }
    if (!Number.isFinite(minutes) || minutes < 1) { setError('Indique une durée valide.'); return }
    const now = Date.now()
    onSave({ id: initial?.id ?? crypto.randomUUID(), name: selected, category, levelFrom: from ? Number(from) : undefined, levelTo: to ? Number(to) : undefined, durationMinutes: minutes, startedAt: initial?.startedAt ?? now, endsAt: now + minutes * 60000, status: 'active', manualDuration: true })
  }
  return <form className="upgrade-form inline-upgrade-form" onSubmit={submit}>
    <div className="upgrade-picker-row">
      <label className="field upgrade-category-field">Catégorie<select value={category} onChange={event => { setCategory(event.target.value as UpgradeCategory); setSearch(''); setSelected('') }}>{allowed.map(value => <option key={value} value={value}>{CATEGORY_LABELS[value]}</option>)}</select></label>
      <div className="field upgrade-search-field"><label htmlFor="upgrade-search">Rechercher ou sélectionner</label><input id="upgrade-search" autoComplete="off" value={search} onChange={event => { setSearch(event.target.value); setSelected('') }} placeholder={mode === 'worker' ? 'Ex. : reine, canon, tour…' : 'Ex. : cochon, barbare, rage…'} />
        {search && !selected && <div className="suggestion-list" role="listbox">{suggestions.length ? suggestions.slice(0, 10).map(item => <button type="button" key={`${item.category}-${item.name}`} onClick={() => { setSelected(item.name); setSearch(item.name); setCategory(item.category); setError('') }}><img src={upgradeImage(item.name, item.category as keyof typeof ASSETS.categories)} onError={e => { e.currentTarget.src = ASSETS.categories[item.category] }} alt=""/><span>{item.name}</span><small>{CATEGORY_LABELS[item.category]}</small></button>) : <span>Aucun résultat. Essaie un autre nom.</span>}</div>}
      </div>
    </div>
    {selected && <div className="selected-upgrade"><img src={upgradeImage(selected, category)} onError={e => { e.currentTarget.src = ASSETS.categories[category] }} alt=""/><strong>{selected}</strong><span>{CATEGORY_LABELS[category]}</span></div>}
    <div className="upgrade-fields-row"><label className="field">Niveau actuel<input type="number" min="1" value={from} onChange={e => setFrom(e.target.value)} placeholder="Facultatif"/></label><label className="field">Niveau cible<input type="number" min="1" value={to} onChange={e => setTo(e.target.value)} placeholder="Facultatif"/></label><label className="field duration-field">Durée<input required type="number" min="1" step="any" value={duration.amount} onChange={e => setDuration(v => ({ ...v, amount: e.target.value }))} placeholder="Ex. 12"/></label><label className="field duration-unit-field"><span>Unité</span><select value={duration.unit} onChange={e => setDuration(v => ({ ...v, unit: Number(e.target.value) }))}>{units.map(unit => <option key={unit.value} value={unit.value}>{unit.label}</option>)}</select></label></div>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="inline-form-actions"><button className="btn-primary" type="submit">{initial ? 'Enregistrer' : 'Démarrer'}</button><button className="btn" type="button" onClick={onCancel}>Fermer</button></div>
  </form>
}
