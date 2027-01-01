import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'often-material-react/style.css'
import './ui/theme/colors.css'
import './index.css'
import { App } from './App'
import { ErrorBoundary } from './ErrorBoundary'
import { startApp } from './state/app'
import { startAutosave } from './state/autosave'
import { startSavingSettings, useSettings } from './state/settings'
import { startTehon } from './state/tehon'
import { applyColorScheme, loadIcons } from './ui'

// 最初の描画より前に配色を決める
applyColorScheme(useSettings.getState().colorScheme)
startSavingSettings()
startApp()
useSettings.subscribe(({ colorScheme }) => applyColorScheme(colorScheme))

// 開発用の画面では、試し書きで書きかけを上書きしない
const query = new URLSearchParams(location.search)
const isForDevelopment = ['debug', 'gallery', 'tune'].some((name) => query.has(name))
if (!isForDevelopment) await startAutosave()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

if (!isForDevelopment) void startTehon()
void loadIcons()
