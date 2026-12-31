import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { iniciarTema } from './services/tema'
import { escucharErrores } from './services/errores'

iniciarTema()
escucharErrores()

// El navegador ofrece instalar una sola vez, al abrir: se guarda para el botón de Más.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  window.eventoInstalar = e
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
