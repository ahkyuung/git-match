import { AppShell, Button, Group, Title } from '@mantine/core'
import { Link, Outlet, useNavigate } from 'react-router-dom'

import { useLogout } from '@/features/auth/api/useLogout'
import ChatSocketProvider from '@/features/chat/socket/ChatSocketProvider'

import { NAV_ITEMS } from './app.constant'
import MatchRealtimeSync from './MatchRealtimeSync'

export default function AppLayout() {
  const navigate = useNavigate()
  const { mutate: logout, isPending } = useLogout()

  const handleLogoutClick = () => {
    logout(undefined, { onSuccess: () => navigate('/login', { replace: true }) })
  }

  // 이 레이아웃은 온보딩을 마친 사용자에게만 보이므로, 여기서 감싸면 로그인한 동안에만 소켓이 연결됨
  return (
    <ChatSocketProvider>
      <MatchRealtimeSync />
      <AppShell header={{ height: 56 }} padding='md'>
        <AppShell.Header>
          <Group h='100%' px='md' justify='space-between'>
            <Group>
              <Title order={1} size='h4'>
                git-match
              </Title>
              <Group component='nav' gap='xs'>
                {NAV_ITEMS.map(item => (
                  <Button key={item.to} component={Link} to={item.to} variant='subtle'>
                    {item.label}
                  </Button>
                ))}
              </Group>
            </Group>
            <Button variant='default' loading={isPending} onClick={handleLogoutClick}>
              로그아웃
            </Button>
          </Group>
        </AppShell.Header>
        <AppShell.Main>
          <Outlet />
        </AppShell.Main>
      </AppShell>
    </ChatSocketProvider>
  )
}
