import { Bell, Check, ChevronRight, Database, Palette } from 'lucide-react'
import { THEMES } from '../theme/themes'
import type { ThemeId } from '../theme/themes'

type Props = {
    theme: ThemeId
    onThemeChange: (id: ThemeId) => void
    onOpenNotifications: () => void
    onOpenData: () => void
}

export function SettingsPage({
                                 theme,
                                 onThemeChange,
                                 onOpenNotifications,
                                 onOpenData,
                             }: Props) {
    return (
        <section className="sp-page">
            <header className="stats-header">
                <p className="eyebrow">Réglages</p>
                <h2>Paramètres</h2>
            </header>

            <section className="sp-section">
                <div className="sp-section-head">
                    <h3><Palette size={16} /> Apparence</h3>
                    <p>Choisis le thème de l’application. Ton choix est mémorisé sur cet appareil.</p>
                </div>

                <div className="sp-themes" role="radiogroup" aria-label="Thème de l’application">
                    {THEMES.map(item => {
                        const selected = theme === item.id

                        return (
                            <button
                                key={item.id}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                className={`sp-theme ${selected ? 'on' : ''}`}
                                onClick={() => onThemeChange(item.id)}
                            >
                                <span className="sp-theme-preview" style={{ background: item.preview.bg }}>
                                    <span className="sp-theme-card" style={{ background: item.preview.card }}>
                                        <i style={{ background: item.preview.accent }} />
                                        <i style={{ background: item.preview.text }} />
                                        <i style={{ background: item.preview.text, width: '62%' }} />
                                    </span>
                                </span>

                                <span className="sp-theme-label">
                                    <b>{item.label}</b>
                                    <small>{item.description}</small>
                                </span>

                                {selected && (
                                    <span className="sp-theme-check" aria-hidden="true">
                                        <Check size={13} />
                                    </span>
                                )}
                            </button>
                        )
                    })}
                </div>
            </section>

            <section className="sp-section">
                <button type="button" className="sp-link" onClick={onOpenNotifications}>
                    <span className="sp-link-icon"><Bell size={17} /></span>
                    <span className="sp-link-text">
                        <b>Notifications et comptes</b>
                        <small>Rappels d’amélioration, suppression de comptes.</small>
                    </span>
                    <ChevronRight size={17} />
                </button>

                <button type="button" className="sp-link" onClick={onOpenData}>
                    <span className="sp-link-icon"><Database size={17} /></span>
                    <span className="sp-link-text">
                        <b>Données</b>
                        <small>Import du village, export et import d’un compte.</small>
                    </span>
                    <ChevronRight size={17} />
                </button>
            </section>
        </section>
    )
}
