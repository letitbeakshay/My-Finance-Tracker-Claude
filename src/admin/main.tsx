import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import '@fontsource-variable/geist'
import '../index.css'
import { AdminApp } from './AdminApp'

createRoot(document.getElementById('admin-root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <AdminApp />
    </MotionConfig>
  </StrictMode>,
)
