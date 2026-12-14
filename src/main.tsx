import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './Styles.css'
import './StyleStats.css'
import './StyleDashboard.css'
import './StyleUpgrade.css'
import './StyleSettings.css'
import './StyleTodo.css'
import './StyleThemes.css'
import './StyleThemeCoc.css'
import { initTheme } from './theme/theme'

initTheme()

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(console.error))
}
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)