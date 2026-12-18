import type { ReactElement } from 'react'

import { MantineProvider } from '@mantine/core'
import { Notifications } from '@mantine/notifications'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

import type { IChatSocket } from '@/features/chat/socket/chatSocket.interface'
import { ChatSocketFactoryContext } from '@/features/chat/socket/chatSocketContext'

import { createFakeChatSocket } from './createFakeChatSocket'

interface IRenderWithProvidersOptions {
  initialPath?: string
  chatSocket?: IChatSocket
}

export const renderWithProviders = (
  ui: ReactElement,
  { initialPath = '/', chatSocket = createFakeChatSocket().socket }: IRenderWithProvidersOptions = {}
) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const user = userEvent.setup()

  const result = render(
    <MantineProvider env='test'>
      <Notifications />
      <QueryClientProvider client={queryClient}>
        <ChatSocketFactoryContext value={() => chatSocket}>
          <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
        </ChatSocketFactoryContext>
      </QueryClientProvider>
    </MantineProvider>
  )

  return { ...result, user }
}
