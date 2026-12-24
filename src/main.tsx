import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './index.css'

// iOS no achica la página con el teclado abierto: las hojas usan el alto que queda visible.
const viewport = window.visualViewport
const sync = () => {
  document.documentElement.style.setProperty('--vv-height', `${viewport!.height}px`)
  document.documentElement.style.setProperty('--vv-top', `${viewport!.offsetTop}px`)
  document.documentElement.classList.toggle('keyboard', viewport!.height < document.documentElement.clientHeight - 150)
}
if (viewport) {
  sync()
  viewport.addEventListener('resize', sync)
  viewport.addEventListener('scroll', sync)
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
