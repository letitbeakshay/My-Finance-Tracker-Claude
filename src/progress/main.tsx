import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import '@fontsource-variable/geist'
import '../index.css'
import { BoardApp } from './BoardApp'

createRoot(document.getElementById('board-root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <BoardApp />
    </MotionConfig>
  </StrictMode>,
)
