import { Alert, Center, Loader } from '@mantine/core'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'

import LoginPage from '@/features/auth/components/LoginPage'
import CardsPage from '@/features/cards/components/CardsPage'
import MatchDetailPage from '@/features/matches/components/MatchDetailPage'
import MatchesPage from '@/features/matches/components/MatchesPage'
import OnboardingPage from '@/features/onboarding/components/OnboardingPage'
import ProfilePage from '@/features/profile/components/ProfilePage'
import { ApiError } from '@/lib/api/http'
import { useReadMe } from '@/lib/api/useReadMe'
import type { Nullable } from '@/lib/types'

import AppLayout from './AppLayout'
import { ACCESS_HOME_PATH, type TAccess } from './app.constant'

interface IAccessRouteProps {
  access: TAccess
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<AccessRoute access='guest' />}>
        <Route path='/login' element={<LoginPage />} />
      </Route>
      <Route element={<AccessRoute access='onboarding' />}>
        <Route path='/onboarding' element={<OnboardingPage />} />
      </Route>
      <Route element={<AccessRoute access='active' />}>
        <Route element={<AppLayout />}>
          <Route path='/' element={<CardsPage />} />
          <Route path='/matches' element={<MatchesPage />} />
          <Route path='/matches/:id' element={<MatchDetailPage />} />
          <Route path='/profile' element={<ProfilePage />} />
        </Route>
      </Route>
      <Route path='*' element={<Navigate to={ACCESS_HOME_PATH.active} replace />} />
    </Routes>
  )
}

function AccessRoute({ access }: IAccessRouteProps) {
  const { data: me, error, isPending } = useReadMe()

  const isLoggedOut = error instanceof ApiError && error.statusCode === 401
  const currentAccess: Nullable<TAccess> = isLoggedOut ? 'guest' : (me?.status ?? null)

  if (isPending) {
    return (
      <Center h='100vh'>
        <Loader role='status' aria-label='불러오는 중' />
      </Center>
    )
  }

  if (!currentAccess) {
    return (
      <Alert color='red' title='내 정보를 불러오지 못했습니다'>
        {error?.message}
      </Alert>
    )
  }

  if (currentAccess !== access) return <Navigate to={ACCESS_HOME_PATH[currentAccess]} replace />

  return <Outlet />
}
