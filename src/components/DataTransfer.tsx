import { useState } from 'react'
import type { ChangeEvent } from 'react'
import { Check, Copy, Download, FileJson, Gamepad2, Upload } from 'lucide-react'
import type { Account, Upgrade } from '../types'
import { VillageImport } from './VillageImport'
import { applyAccountExport, exportFileName, parseAccountExport, serializeAccountExport } from '../services/accountTransfer'
import type { AccountExport } from '../services/accountTransfer'
import { formatDate, formatRemaining } from '../utils/time'

type Props = {
    accounts: Account[]
    onUpdateAccount: (accountId: string, updater: (account: Account) => Account) => void
}

type Message = { kind: 'ok' | 'error'; text: string }

function Identity({ account }: { account: Account }) {
    const level = account.profile.townHallLevel
    return <>
        {level
            ? <img className="st-th" src={`https://assets.clashk.ing/buildings/home-village/town_hall/level_${level}.webp`} alt={`HDV ${level}`} onError={event => { event.currentTarget.style.visibility = 'hidden' }} />
            : <span className="st-th st-th-empty">?</span>}
        <span className="st-identity">
            <strong>{account.profile.name}</strong>
            <small>{account.profile.tag} · HDV {level ?? '—'}</small>
        </span>
    </>
}

function downloadText(fileName: string, text: string) {
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function upgradeLabel(upgrade: Upgrade) {
    const levels = upgrade.levelFrom ? ` ${upgrade.levelFrom}→${upgrade.levelTo ?? '?'}` : ''
    return `${upgrade.name}${levels}`
}

function ExportPreview({ data, accountName, onApply, onCancel }: { data: AccountExport; accountName: string; onApply: () => void; onCancel: () => void }) {
    const now = Date.now()
    const rows: { label: string; upgrade: Upgrade }[] = []
    data.workers.forEach((upgrade, index) => { if (upgrade) rows.push({ label: `Ouvrier ${index + 1}`, upgrade }) })
    if (data.laboratory) rows.push({ label: 'Laboratoire', upgrade: data.laboratory })
    const facts: [string, number][] = [
        ['Bâtiments', data.levels.buildings.length],
        ['Héros', data.levels.heroes.length],
        ['Troupes', data.levels.troops.length],
        ['Sorts', data.levels.spells.length],
        ['Brigades', data.levels.squads.length],
    ]
    return <div className="dt-preview" role="status">
        <strong className="dt-preview-title"><Check size={15} /> Export valide · {data.player.name} {`#${data.player.tag}`}</strong>
        <small>Exporté le {formatDate(data.exportedAt)}</small>
        <div className="dt-facts">
            {facts.map(([label, count]) => <div className="dt-fact" key={label}><small>{label}</small><b>{count}</b></div>)}
        </div>
        {rows.length > 0
            ? <ul className="dt-rows">
                {rows.map(row => <li key={row.label}>
                    <span>{row.label} · {upgradeLabel(row.upgrade)}</span>
                    <em>{row.upgrade.endsAt <= now ? 'Terminée' : formatRemaining(row.upgrade.endsAt)}</em>
                </li>)}
            </ul>
            : <small>Aucune amélioration en cours dans cet export.</small>}
        <p className="dt-warning">« {accountName} » aura ses niveaux, ses ouvriers, son laboratoire, ses boosts et ses apprentis remplacés par ceux de l’export.</p>
        <div className="dt-actions">
            <button type="button" className="btn-primary btn-small" onClick={onApply}><Check size={14} /> Appliquer à ce compte</button>
            <button type="button" className="btn btn-small" onClick={onCancel}>Annuler</button>
        </div>
    </div>
}

function AccountData({ account, onUpdateAccount }: { account: Account; onUpdateAccount: Props['onUpdateAccount'] }) {
    const [raw, setRaw] = useState('')
    const [pending, setPending] = useState<AccountExport | null>(null)
    const [message, setMessage] = useState<Message | null>(null)
    const [exportStatus, setExportStatus] = useState('')

    const buildingCount = account.profile.buildingLevels?.length ?? 0

    const exportFile = () => {
        try {
            downloadText(exportFileName(account), serializeAccountExport(account))
            setExportStatus('Fichier téléchargé.')
        } catch {
            setExportStatus('Téléchargement impossible : utilise plutôt « Copier le JSON ».')
        }
    }

    const copyExport = async () => {
        try {
            await navigator.clipboard.writeText(serializeAccountExport(account))
            setExportStatus('JSON copié dans le presse-papiers.')
        } catch {
            setExportStatus('Copie impossible : utilise plutôt le téléchargement.')
        }
    }

    const verify = (text: string) => {
        try {
            setPending(parseAccountExport(text, account.profile.tag))
            setMessage(null)
        } catch (error) {
            setPending(null)
            setMessage({ kind: 'error', text: error instanceof Error ? error.message : 'JSON invalide.' })
        }
    }

    const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const input = event.currentTarget
        const file = input.files?.[0]
        if (!file) return
        try {
            const text = await file.text()
            setRaw(text)
            verify(text)
        } catch {
            setPending(null)
            setMessage({ kind: 'error', text: 'Impossible de lire ce fichier.' })
        } finally {
            input.value = ''
        }
    }

    const apply = () => {
        if (!pending) return
        const data = pending
        onUpdateAccount(account.id, current => applyAccountExport(current, data))
        setPending(null)
        setRaw('')
        setMessage({ kind: 'ok', text: 'Export appliqué : niveaux, ouvriers, laboratoire et minuteurs sont à jour pour ce compte.' })
    }

    return <>
        <section className="dt-section">
            <h4><Gamepad2 size={15} /> Village du jeu</h4>
            <p>Importe l’export du village depuis Clash of Clans pour récupérer les niveaux et les améliorations en cours.
                {buildingCount > 0 ? ` Actuellement : ${buildingCount} niveaux de bâtiments enregistrés.` : ' Aucun niveau de bâtiment enregistré pour le moment.'}</p>
            <VillageImport
                expectedTag={account.profile.tag}
                onImport={result => onUpdateAccount(account.id, current => {
                    const previousImportedSlots = new Set(current.workers.flatMap((item, index) => item?.id.startsWith('import-') ? [index] : []))
                    const workers = current.workers.map(item => item?.id.startsWith('import-') ? null : item)
                    let importedHelperSlot: number | null = null
                    result.active.workers.forEach((upgrade, upgradeIndex) => {
                        const empty = workers.findIndex(item => item === null)
                        if (empty >= 0) {
                            workers[empty] = upgrade
                            if (upgradeIndex === result.active.workerHelperIndex) importedHelperSlot = empty
                        }
                    })
                    const previousImportedLab = current.laboratory?.id.startsWith('import-') ?? false
                    const laboratoryBase = previousImportedLab ? null : current.laboratory
                    const importedLaboratory = laboratoryBase ?? result.active.laboratory
                    const apprenticeAssignment = previousImportedSlots.has(current.apprenticeAssignment?.slot ?? -1) ? null : current.apprenticeAssignment
                    const labAssistantAssignment = previousImportedLab ? null : current.labAssistantAssignment
                    return {
                        ...current,
                        profile: { ...current.profile, ...(result.levels.buildings.length ? { buildingLevels: result.levels.buildings } : {}), ...(result.levels.heroes.length ? { heroes: result.levels.heroes } : {}), ...(result.levels.troops.length ? { troops: result.levels.troops } : {}), ...(result.levels.spells.length ? { spells: result.levels.spells } : {}), ...(result.levels.siege.length ? { siegeMachines: result.levels.siege } : {}), ...(result.levels.pets.length ? { pets: result.levels.pets } : {}) },
                        workers,
                        laboratory: importedLaboratory,
                        apprenticeAssignment: importedHelperSlot !== null && !apprenticeAssignment ? { slot: importedHelperSlot, untilFinished: true } : apprenticeAssignment,
                        labAssistantAssignment: !laboratoryBase && result.active.labAssistantAssigned && importedLaboratory ? { untilFinished: true } : labAssistantAssignment,
                        builderApprenticeLevel: result.helpers.builderLevel ?? current.builderApprenticeLevel,
                        labAssistantLevel: result.helpers.labLevel ?? current.labAssistantLevel,
                        builderHelperReadyAt: result.helpers.builderCooldownEndsAt ?? current.builderHelperReadyAt,
                        labHelperReadyAt: result.helpers.labCooldownEndsAt ?? current.labHelperReadyAt,
                    }
                })} />
        </section>

        <section className="dt-section">
            <h4><Download size={15} /> Exporter ce compte</h4>
            <p>Crée un fichier avec les niveaux (bâtiments, héros, troupes, sorts, brigades), les ouvriers et le laboratoire avec leurs minuteurs, les boosts et les apprentis. Importe-le sur un autre appareil pour retrouver exactement le même état.</p>
            <div className="dt-actions">
                <button type="button" className="btn-primary btn-small" onClick={exportFile}><Download size={14} /> Télécharger le JSON</button>
                <button type="button" className="btn btn-small" onClick={copyExport}><Copy size={14} /> Copier le JSON</button>
            </div>
            {exportStatus && <small className="st-status" role="status">{exportStatus}</small>}
        </section>

        <section className="dt-section">
            <h4><Upload size={15} /> Importer un export de compte</h4>
            <p>Le fichier doit venir de ce même compte ({account.profile.tag}) : le TAG est vérifié avant toute modification.</p>
            <textarea className="dt-textarea" rows={3} value={raw} onChange={event => { setRaw(event.target.value); setPending(null); setMessage(null) }} placeholder="Colle ici le JSON exporté depuis COC Dashboard…" aria-label="JSON d’export du compte" />
            <div className="dt-actions">
                <button type="button" className="btn btn-small" disabled={!raw.trim()} onClick={() => verify(raw)}><FileJson size={14} /> Vérifier le JSON</button>
                <label className="btn btn-small village-file-button">Choisir un fichier JSON<input type="file" accept=".json,application/json" onChange={onFile} /></label>
            </div>
            {message && <p className={message.kind === 'error' ? 'error-message' : 'dt-ok'} role={message.kind === 'error' ? 'alert' : 'status'}>{message.text}</p>}
            {pending && <ExportPreview data={pending} accountName={account.profile.name} onApply={apply} onCancel={() => setPending(null)} />}
        </section>
    </>
}

export function DataTransfer({ accounts, onUpdateAccount }: Props) {
    const [selectedId, setSelectedId] = useState<string | null>(null)
    const account = accounts.find(item => item.id === selectedId) ?? accounts[0]
    if (!account) return <p className="muted-empty">Aucun compte pour le moment.</p>

    return <div className="dt-root">
        <p className="st-section-title">Compte concerné</p>
        <div className="dt-picker" role="radiogroup" aria-label="Compte concerné">
            {accounts.map(item => {
                const selected = item.id === account.id
                return <button key={item.id} type="button" role="radio" aria-checked={selected} className={`dt-pick ${selected ? 'on' : ''}`} onClick={() => setSelectedId(item.id)}>
                    <Identity account={item} />
                    <span className="dt-check" aria-hidden="true">{selected && <Check size={13} />}</span>
                </button>
            })}
        </div>
        {/* key : changer de compte remet à zéro les champs et l'aperçu en cours. */}
        <AccountData key={account.id} account={account} onUpdateAccount={onUpdateAccount} />
    </div>
}