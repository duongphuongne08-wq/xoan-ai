import React from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import './globals.css'
import Chat from './chat'
createRoot(document.getElementById('root')!).render(<Chat />)
