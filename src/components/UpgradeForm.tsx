import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Upgrade, UpgradeCategory } from '../types'
import { UPGRADE_CATALOG, CATEGORY_LABELS } from '../data/catalog'
import { upgradeImage, ASSETS } from '../data/assets'

type Props = { initial?: Upgrade | null; mode: 'worker' | 'laboratory'; onSave: (upgrade: Upgrade) => void; onCancel: () => void }
const WORKER_CATEGORIES: UpgradeCategory[] = ['building', 'hero']
const LAB_CATEGORIES: UpgradeCategory[] = ['troop', 'spell', 'siege', 'brigade']
function initialHours(minutes?: number) { return minutes ? String(Math.round((minutes / 60) * 100) / 100) : '' }

export function UpgradeForm({ initial, mode, onSave, onCancel }: Props) {
  const allowed = mode === 'worker' ? WORKER_CATEGORIES : LAB_CATEGORIES
  const [search, setSearch] = useState(initial?.name ?? '')
  const [selected, setSelected] = useState<UpgradeCategory | null>(initial?.category ?? null)
  const [duration, setDuration] = useState(initialHours(initial?.durationMinutes))
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const suggestions = useMemo(() => UPGRADE_CATALOG.filter(item => allowed.includes(item.category) && item.name.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))), [allowed, search])

  function submit(event: FormEvent) {
    event.preventDefault()
    const item = UPGRADE_CATALOG.find(entry => entry.name === search && entry.category === selected)
    const minutes = Number(duration) * 60
    if (!item) { setError('Choisis un élément dans la liste.'); return }
    if (!Number.isFinite(minutes) || minutes < 1) { setError('Indique une durée valide en heures.'); return }
    const now = Date.now()
    onSave({ id: initial?.id ?? crypto.randomUUID(), name: item.name, category: item.category, durationMinutes: minutes, startedAt: initial?.startedAt ?? now, endsAt: now + minutes * 60000, status: 'active', manualDuration: true })
  }

  return <form className="upgrade-form inline-upgrade-form compact-two-field-form" onSubmit={submit}>
    <div className="upgrade-two-fields">
      <div className="field upgrade-search-field">
        <label htmlFor={`upgrade-search-${mode}`}>{mode === 'worker' ? 'Bâtiment à améliorer' : 'Troupe / sort à améliorer'}</label>
        <div className="search-select-wrap">
          <input id={`upgrade-search-${mode}`} autoComplete="off" role="combobox" aria-expanded={open} aria-controls={`upgrade-options-${mode}`} value={search} onFocus={() => setOpen(true)} onChange={event => { setSearch(event.target.value); setSelected(null); setOpen(true); setError('') }} placeholder={mode === 'worker' ? 'Rechercher un bâtiment…' : 'Rechercher une troupe, un sort…'} />
          <button type="button" className="search-select-toggle" aria-label="Afficher la liste" onClick={() => setOpen(value => !value)}><span>▾</span></button>
          {open && <div className="suggestion-list compact-suggestion-list" id={`upgrade-options-${mode}`} role="listbox">
            {suggestions.length ? suggestions.slice(0, 30).map(item => <button type="button" role="option" aria-selected={selected === item.category && search === item.name} key={`${item.category}-${item.name}`} onClick={() => { setSearch(item.name); setSelected(item.category); setOpen(false); setError('') }}><img src={upgradeImage(item.name, item.category)} onError={event => { event.currentTarget.src = ASSETS.categories[item.category] }} alt=""/><span>{item.name}</span><small>{CATEGORY_LABELS[item.category]}</small></button>) : <span>Aucun résultat. Essaie un autre nom.</span>}
          </div>}
        </div>
      </div>
      <label className="field duration-field"><span>Durée (heures)</span><input required type="number" min="0.01" step="any" value={duration} onChange={event => setDuration(event.target.value)} placeholder="Ex. 12" /></label>
    </div>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="inline-form-actions"><button className="btn-primary" type="submit">{initial ? 'Enregistrer' : 'Démarrer'}</button><button className="btn" type="button" onClick={onCancel}>Fermer</button></div>
  </form>
}
