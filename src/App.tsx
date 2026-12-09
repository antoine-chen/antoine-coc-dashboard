import { useState } from 'react'
import type { FormEvent } from 'react'
import { Download, Upload, Plus, X } from 'lucide-react'
import { DashboardPage } from './pages/DashboardPage'
import { useAppData } from './hooks/useAppData'
import { createAccount, normalizePlayerTag } from './data/defaults'
import { fetchPlayerProfile } from './services/supercell'

export default function App() {
 const { data, setData, ready } = useAppData()
 const [showAdd, setShowAdd] = useState(false)
 const [tag, setTag] = useState('')
 const [error, setError] = useState('')
 const [loading, setLoading] = useState(false)

 async function addAccount(event: FormEvent) {
  event.preventDefault()
  const normalized = normalizePlayerTag(tag)
  if (!normalized) { setError('Saisis le TAG du joueur.'); return }
  if (data.accounts.some(account => normalizePlayerTag(account.profile.tag) === normalized)) {
   setError('Ce compte est déjà présent dans ton dashboard.'); return
  }
  setLoading(true)
  setError('')
  try {
   const profile = await fetchPlayerProfile(normalized)
   if (data.accounts.some(account => normalizePlayerTag(account.profile.tag) === normalizePlayerTag(profile.tag))) {
    setError('Ce compte est déjà présent dans ton dashboard.')
    return
   }
   setData(current => ({ ...current, accounts: [...current.accounts, createAccount(profile)] }))
   setTag('')
   setShowAdd(false)
  } catch (caught) {
   setError(caught instanceof Error ? caught.message : 'Une erreur est survenue pendant la récupération du joueur.')
  } finally {
   setLoading(false)
  }
 }

 function exportData() {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url; anchor.download = 'coc-dashboard-backup.json'; anchor.click()
  URL.revokeObjectURL(url)
 }

 function importData(file?: File) {
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
   try {
    const parsed = JSON.parse(String(reader.result))
    if (!Array.isArray(parsed.accounts)) {
     setError('Le fichier de sauvegarde est invalide.')
     return
    }
    const seen = new Set<string>()
    const accounts = parsed.accounts.filter((account: { profile?: { tag?: string } }) => {
     const normalized = normalizePlayerTag(account.profile?.tag ?? '')
     if (!normalized || seen.has(normalized)) return false
     seen.add(normalized); return true
    })
    setData({ accounts })
   } catch { setError('Le fichier de sauvegarde est invalide.') }
  }
  reader.readAsText(file)
 }

 if (!ready) return <div className="loading-screen">Chargement du dashboard…</div>
 return <main className="app-shell">
  <div className="toolbar">
   <div className="toolbar-actions">
    <button className="btn" onClick={exportData}><Download size={15}/> Exporter</button>
    <label className="btn cursor-pointer"><Upload size={15}/> Importer<input className="sr-only" type="file" accept="application/json" onChange={event => importData(event.target.files?.[0])}/></label>
   </div>
  </div>
  <DashboardPage accounts={data.accounts} onChange={accounts => setData(current => ({ ...current, accounts }))} onAdd={() => { setError(''); setShowAdd(true) }}/>
  <footer className="app-footer">COC Dashboard · Données enregistrées sur cet appareil</footer>

  {showAdd && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setShowAdd(false) }}>
   <form className="modal-card" onSubmit={addAccount}>
    <div className="modal-heading"><div><p className="eyebrow">Nouveau compte</p><h2>Ajouter un joueur</h2></div><button type="button" className="icon-button" aria-label="Fermer" onClick={() => setShowAdd(false)}><X size={19}/></button></div>
    <label className="field">TAG du joueur
     <input autoFocus value={tag} onChange={event => { setTag(event.target.value); setError('') }} placeholder="#ABC123" autoCapitalize="characters" />
    </label>
    <p className="helper-text">Le profil sera récupéré depuis l’API officielle Supercell. Les informations du joueur resteront en lecture seule.</p>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="modal-actions"><button className="btn-primary" disabled={loading}>{loading ? 'Récupération…' : <><Plus size={16}/> Ajouter le compte</>}</button><button type="button" className="btn" onClick={() => setShowAdd(false)}>Annuler</button></div>
   </form>
  </div>}
 </main>
}
