import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Upgrade, UpgradeCategory } from '../types'
import { UPGRADE_CATALOG, CATEGORY_LABELS } from '../data/catalog'
import { upgradeImage, ASSETS } from '../data/assets'

type Props = { initial?: Upgrade | null; mode: 'worker' | 'laboratory'; townHallLevel?: number | null; onSave: (upgrade: Upgrade) => void; onCancel: () => void }
const WORKER_CATEGORIES: UpgradeCategory[] = ['building', 'hero']
const LAB_CATEGORIES: UpgradeCategory[] = ['troop', 'spell', 'siege', 'brigade']

function CatalogImage({ src, fallback }: { src: string; fallback: string }) {
  const [loading, setLoading] = useState(true)
  const [image, setImage] = useState(src)
  return <span className="suggestion-image-wrap">{loading && <span className="image-spinner"/>}<img src={image} alt="" onLoad={() => setLoading(false)} onError={() => { if (image !== fallback) setImage(fallback); else setLoading(false) }}/></span>
}

// Saisie demandée : 3.14 = 3 jours et 14 heures ; 0.6 = 6 heures ; 3 = 3 jours.
function durationToMinutes(raw: string): number {
  const value = raw.trim().replace(',', '.')
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return NaN
  const [daysText, hoursText] = value.split('.')
  const days = Number(daysText)
  const hours = hoursText === undefined ? 0 : Number(hoursText)
  if (hours > 23) return NaN
  return (days * 24 + hours) * 60
}
function minutesToDuration(minutes?: number) {
  if (!minutes || minutes <= 0) return ''
  const totalHours = Math.round(minutes / 60)
  const days = Math.floor(totalHours / 24)
  const hours = totalHours % 24
  return days ? (hours ? `${days}.${String(hours).padStart(2, '0')}` : String(days)) : `0.${hours}`
}

export function UpgradeForm({ initial, mode, townHallLevel, onSave, onCancel }: Props) {
  const allowed = mode === 'worker' ? WORKER_CATEGORIES : LAB_CATEGORIES
  const [search, setSearch] = useState(initial?.name ?? '')
  const [selected, setSelected] = useState<UpgradeCategory | null>(initial?.category ?? null)
  const [duration, setDuration] = useState(minutesToDuration(initial?.durationMinutes))
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const suggestions = useMemo(() => UPGRADE_CATALOG.filter(item => {
    if (!allowed.includes(item.category) || !item.name.toLocaleLowerCase('fr').includes(search.toLocaleLowerCase('fr'))) return false
    // Défenses indisponibles avant leur HDV de déblocage : on masque seulement les cas sûrs.
    if (item.name === 'Aigle artilleur' && (townHallLevel ?? 0) < 11) return false
    if (item.name === 'Monolithe' && (townHallLevel ?? 0) < 15) return false
    if (item.name === 'Tour à sorts' && (townHallLevel ?? 0) < 15) return false
    return true
  }), [allowed, search, townHallLevel])

  function submit(event: FormEvent) {
    event.preventDefault()
    const item = UPGRADE_CATALOG.find(entry => entry.name === search && entry.category === selected) ?? (search === 'Bâtiment non trouvé' && selected === 'building' ? { name: search, category: 'building' as const } : search === 'Élément de labo non trouvé' && selected === 'troop' ? { name: search, category: 'troop' as const } : undefined)
    const minutes = durationToMinutes(duration)
    if (!item) { setError('Choisis un élément dans la liste ou « élément non trouvé ».'); return }
    if (!Number.isFinite(minutes) || minutes < 1) { setError('Durée invalide. Exemple : 3 = 3 jours, 3.14 = 3 jours et 14 h, 0.6 = 6 h (maximum 23 h après le point).'); return }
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
            {suggestions.length ? suggestions.slice(0, 40).map(item => {
              return <button type="button" role="option" aria-selected={selected === item.category && search === item.name} key={`${item.category}-${item.name}`} onClick={() => { setSearch(item.name); setSelected(item.category); setOpen(false); setError('') }}>
                <CatalogImage src={upgradeImage(item.name, item.category)} fallback={ASSETS.categories[item.category]}/><span>{item.name}</span><small>{CATEGORY_LABELS[item.category]}</small>
              </button>
            }) : <span>Aucun résultat. Essaie un autre nom.</span>}
            <button type="button" className="not-found-option" onClick={() => { const name = mode === 'worker' ? 'Bâtiment non trouvé' : 'Élément de labo non trouvé'; setSearch(name); setSelected(mode === 'worker' ? 'building' : 'troop'); setOpen(false); setError('') }}><span className="unknown-image">?</span><span>{mode === 'worker' ? 'Bâtiment non trouvé' : 'Élément de labo non trouvé'}</span><small>Introuvable</small></button>
          </div>}
        </div>
      </div>
      <label className="field duration-field"><span>Durée (jours.heures)</span><input required inputMode="decimal" value={duration} onChange={event => setDuration(event.target.value)} placeholder="Ex. 3.14 = 3j 14h" /></label>
    </div>
    <p className="helper-text duration-hint">Saisis les jours avant le point et les heures après : 3 = 3 jours · 3.14 = 3 jours 14 h · 0.6 = 6 h.</p>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="inline-form-actions"><button className="btn-primary" type="submit">{initial ? 'Enregistrer' : 'Démarrer'}</button><button className="btn" type="button" onClick={onCancel}>Fermer</button></div>
  </form>
}
