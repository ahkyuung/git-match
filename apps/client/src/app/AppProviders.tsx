import { type ReactNode, useState } from 'react'

import { MantineProvider } from '@mantine/core'
import { Notifications } from '@mantine/notifications'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

interface IAppProvidersProps {
  children: ReactNode
}

export default function AppProviders({ children }: IAppProvidersProps) {
  // 401은 http 클라이언트가 갱신 후 한 번 다시 보내므로, 쿼리 재시도는 로그인 화면 이동만 늦춤
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }))

  return (
    <MantineProvider>
      <Notifications />
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </MantineProvider>
  )
}
