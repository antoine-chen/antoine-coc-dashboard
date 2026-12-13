import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

type Props = { children: ReactNode }
type State = { failed: boolean }

/** Évite l'écran blanc : si un composant plante, on affiche un message avec un bouton de rechargement. */
export class ErrorBoundary extends Component<Props, State> {
    state: State = { failed: false }

    static getDerivedStateFromError(): State {
        return { failed: true }
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('UI crash', error, info.componentStack)
    }

    render() {
        if (!this.state.failed) return this.props.children
        return <section className="empty-state" role="alert">
            <h2>Une erreur est survenue</h2>
            <p>Tes données ne sont pas supprimées. Recharge la page pour continuer.</p>
            <button className="btn-primary" onClick={() => window.location.reload()}>Recharger</button>
        </section>
    }
}