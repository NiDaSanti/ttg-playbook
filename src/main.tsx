import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { log } from './log'
import { watchSound } from './sound/player'
import { watchTaps } from './sound/taps'
import { watchAccount } from './store/account'
import { watchFullView } from './store/fullView'
import { useSound } from './store/sound'
import { startTheme, useTheme } from './store/theme'

startTheme()
watchFullView()
watchAccount()
watchSound(useSound.getState().isOn)
watchTaps()
log('appStarted', { page: location.pathname, look: useTheme.getState().look, theme: useTheme.getState().theme })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
