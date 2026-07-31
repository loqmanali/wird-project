import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'
import '@fontsource-variable/reem-kufi'
import '@/lib/audio-manager'

import App from './App'
import { PreSessionWidget } from './components/pre-session-widget/pre-session-widget'
import './styles/globals.css'
import './styles/pre-session-widget.css'

const isPreSessionWidget = new URLSearchParams(window.location.search).has('preSessionWidget')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isPreSessionWidget ? <PreSessionWidget /> : <App />}
    <Toaster position="top-center" richColors closeButton dir="rtl" duration={4500} />
  </StrictMode>,
)
