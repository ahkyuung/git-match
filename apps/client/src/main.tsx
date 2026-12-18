import { StrictMode } from 'react'

import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

import '@mantine/core/styles.css'
import '@mantine/notifications/styles.css'

import AppProviders from '@/app/AppProviders'
import AppRoutes from '@/app/AppRoutes'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('root 요소가 없습니다')

createRoot(rootElement).render(
  <StrictMode>
    <AppProviders>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProviders>
  </StrictMode>
)
