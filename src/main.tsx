import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import '@fontsource-variable/geist'
import './index.css'
import App from './App.tsx'
import { requestPersistentStorage } from './lib/persistStorage'
import { applyTheme, readTheme } from './lib/theme'
// Listen for the browser's install offer from the start, so the welcome steps can use it later.
import './lib/install'

applyTheme(readTheme())
requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
)
