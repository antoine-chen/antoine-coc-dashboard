import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Upgrade, UpgradeCategory } from '../types'
import { UPGRADE_CATALOG } from '../data/catalog'

type Props = {
  initial?: Upgrade | null
  mode: 'worker' | 'laboratory'
  onSave: (upgrade: Upgrade) => void
  onCancel: () => void
}

const WORKER_CATEGORIES: UpgradeCategory[] = ['building', 'hero']
const LAB_CATEGORIES: UpgradeCategory[] = ['troop', 'spell', 'siege', 'brigade']

function parseDuration(value: string): number {
  const text = value.toLowerCase().replace(/\s+/g, '')
  const matches = [...text.matchAll(/(\d+(?:[.,]\d+)?)(j|d|h|m)/g)]
  if (!matches.length || matches.map(match => match[0]).join('') !== text) return 0
  return matches.reduce((total, match) => {
    const amount = Number(match[1].replace(',', '.'))
    return total + amount * (match[2] === 'j' || match[2] === 'd' ? 1440 : match[2] === 'h' ? 60 : 1)
  }, 0)
}

function initialDuration(minutes?: number) {
  if (!minutes) return ''
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const mins = minutes % 60
  return [days ? `${days}j` : '', hours ? `${hours}h` : '', mins ? `${mins}m` : ''].filter(Boolean).join(' ') || '1m'
}

export function UpgradeForm({ initial, mode, onSave, onCancel }: Props) {
  const allowed = mode === 'worker' ? WORKER_CATEGORIES : LAB_CATEGORIES
  const [category, setCategory] = useState<UpgradeCategory>(initial?.category && allowed.includes(initial.category) ? initial.category : allowed[0])
  const [search, setSearch] = useState(initial?.name ?? '')
  const [selected, setSelected] = useState(initial?.name ?? '')
  const [duration, setDuration] = useState(initialDuration(initial?.durationMinutes))
  const [from, setFrom] = useState(initial?.levelFrom?.toString() ?? '')
  const [to, setTo] = useState(initial?.levelTo?.toString() ?? '')
  const [error, setError] = useState('')

  const suggestions = useMemo(() => UPGRADE_CATALOG.filter(item =>
      item.category === category && item.name.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))
  ), [category, search])
  const minutes = parseDuration(duration)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!selected) { setError('Choisis un élément dans les suggestions.'); return }
    if (!minutes || minutes < 1) { setError('Saisis une durée valide, par exemple 2j 14h.'); return }
    const now = Date.now()
    onSave({
      id: initial?.id ?? crypto.randomUUID(), name: selected, category,
      levelFrom: from ? Number(from) : undefined, levelTo: to ? Number(to) : undefined,
      durationMinutes: minutes, startedAt: initial?.startedAt ?? now,
      endsAt: now + minutes * 60000, status: 'active', manualDuration: true,
    })
  }

  return <form className="upgrade-form" onSubmit={submit}>
    <label className="field">Type d'amélioration
      <select value={category} onChange={event => { setCategory(event.target.value as UpgradeCategory); setSearch(''); setSelected('') }}>
        {allowed.map(value => <option key={value} value={value}>{({building:'Bâtiment',hero:'Héros',troop:'Troupe',spell:'Sort',siege:'Engin de siège',brigade:'Brigade'})[value]}</option>)}
      </select>
    </label>
    <div className="field">
      <label htmlFor="upgrade-search">Rechercher un élément</label>
      <input id="upgrade-search" autoComplete="off" value={search} onChange={event => { setSearch(event.target.value); setSelected('') }} placeholder={mode === 'worker' ? 'Ex. : reine, canon, tour…' : 'Ex. : cochon, barbare, rage…'} />
      {search && !selected && <div className="suggestion-list" role="listbox">
        {suggestions.length ? suggestions.slice(0, 8).map(item => <button type="button" key={item.name} onClick={() => { setSelected(item.name); setSearch(item.name); setError('') }}>{item.name}</button>) : <span>Aucun résultat dans cette catégorie.</span>}
      </div>}
      {selected && <p className="selected-item">Sélection : <strong>{selected}</strong></p>}
    </div>
    <div className="form-grid">
      <label className="field">Niveau actuel<input type="number" min="1" value={from} onChange={event => setFrom(event.target.value)} placeholder="Facultatif"/></label>
      <label className="field">Niveau cible<input type="number" min="1" value={to} onChange={event => setTo(event.target.value)} placeholder="Facultatif"/></label>
    </div>
    <label className="field">Durée de l'amélioration
      <input required value={duration} onChange={event => setDuration(event.target.value)} placeholder="Ex. : 2j 14h ou 5h 30m"/>
    </label>
    <p className="helper-text">Formats acceptés : 2j, 14h, 30m ou une combinaison comme 2j 14h.</p>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="modal-actions"><button className="btn-primary" type="submit">Enregistrer</button><button className="btn" type="button" onClick={onCancel}>Annuler</button></div>
  </form>
}
