import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'often-material-react/style.css'
import './ui/theme/colors.css'
import './index.css'
import { App } from './App'
import { startSavingSettings, useSettings } from './state/settings'
import { applyColorScheme, loadIcons } from './ui'

// 最初の描画より前に配色を決める
applyColorScheme(useSettings.getState().colorScheme)
startSavingSettings()
useSettings.subscribe(({ colorScheme }) => applyColorScheme(colorScheme))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

void loadIcons()
