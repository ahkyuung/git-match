import { screen } from '@testing-library/react'
import { delay, HttpResponse, http } from 'msw'
import { Link } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { UNAUTHORIZED_BODY } from '@/test/api.constant'
import { createMe } from '@/test/fixtures'
import { MATCH, MATCH_WITHOUT_REPOS } from '@/test/matches.constant'
import { renderWithProviders } from '@/test/renderWithProviders'
import { server } from '@/test/server'

import AppRoutes from './AppRoutes'

const respondUnauthorized = () => HttpResponse.json(UNAUTHORIZED_BODY, { status: 401 })

const setLoggedOut = () => server.use(http.get('/api/users/me', respondUnauthorized), http.post('/api/auth/refresh', respondUnauthorized))

describe('AppRoutes', () => {
  it.each(['/', '/onboarding', '/matches/3'])('로그인하지 않은 채 %s에 가면 로그인 화면으로 보낸다', async path => {
    setLoggedOut()

    renderWithProviders(<AppRoutes />, { initialPath: path })

    expect(await screen.findByRole('link', { name: 'GitHub로 로그인' })).toBeInTheDocument()
  })

  it('로그인하지 않은 사용자는 로그인 화면을 본다', async () => {
    setLoggedOut()

    renderWithProviders(<AppRoutes />, { initialPath: '/login' })

    expect(await screen.findByRole('link', { name: 'GitHub로 로그인' })).toBeInTheDocument()
  })

  it.each(['/', '/matches', '/profile', '/login'])('온보딩 중인 사용자가 %s에 가면 온보딩 화면으로 보낸다', async path => {
    server.use(http.get('/api/users/me', () => HttpResponse.json(createMe({ status: 'onboarding', profile: null }))))

    renderWithProviders(<AppRoutes />, { initialPath: path })

    expect(await screen.findByRole('heading', { name: '온보딩' })).toBeInTheDocument()
  })

  it('온보딩 중인 사용자는 온보딩 화면을 본다', async () => {
    server.use(http.get('/api/users/me', () => HttpResponse.json(createMe({ status: 'onboarding', profile: null }))))

    renderWithProviders(<AppRoutes />, { initialPath: '/onboarding' })

    expect(await screen.findByRole('heading', { name: '온보딩' })).toBeInTheDocument()
  })

  it('온보딩을 마친 사용자가 온보딩 화면에 가면 카드 화면으로 보낸다', async () => {
    server.use(
      http.get('/api/users/me', () => HttpResponse.json(createMe({ status: 'active' }))),
      http.get('/api/cards', () => HttpResponse.json([]))
    )

    renderWithProviders(<AppRoutes />, { initialPath: '/onboarding' })

    expect(await screen.findByRole('heading', { name: '카드' })).toBeInTheDocument()
  })

  it('로그인한 사용자가 로그인 화면에 가면 카드 화면으로 보낸다', async () => {
    server.use(
      http.get('/api/users/me', () => HttpResponse.json(createMe({ status: 'active' }))),
      http.get('/api/cards', () => HttpResponse.json([]))
    )

    renderWithProviders(<AppRoutes />, { initialPath: '/login' })

    expect(await screen.findByRole('heading', { name: '카드' })).toBeInTheDocument()
  })

  it.each([
    ['/matches', '매칭'],
    ['/matches/3', '대화'],
    ['/profile', '프로필'],
  ])('온보딩을 마친 사용자가 %s에 가면 %s 화면을 본다', async (path, title) => {
    server.use(
      http.get('/api/users/me', () => HttpResponse.json(createMe({ status: 'active' }))),
      http.get('/api/matches', () => HttpResponse.json([])),
      http.get('/api/matches/3', () => HttpResponse.json(MATCH_WITHOUT_REPOS)),
      http.get('/api/matches/3/messages', () => HttpResponse.json([])),
      http.post('/api/matches/3/read', () => new HttpResponse(null, { status: 204 })),
      http.get('/api/blocks', () => HttpResponse.json([]))
    )

    renderWithProviders(<AppRoutes />, { initialPath: path })

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
  })

  it('매칭을 해제하면 목록에서 사라지고 같은 주소를 다시 열어도 예전 상세를 보여주지 않는다', async () => {
    let isClosed = false
    server.use(
      http.get('/api/users/me', () => HttpResponse.json(createMe({ status: 'active' }))),
      http.get('/api/matches', () =>
        HttpResponse.json(isClosed ? [] : [{ id: MATCH.id, partner: MATCH.partner, lastMessage: null, unreadCount: 0, createdAt: MATCH.createdAt }])
      ),
      http.get('/api/matches/5', async () => {
        if (isClosed) await delay('infinite')
        return HttpResponse.json(MATCH)
      }),
      http.get('/api/matches/5/messages', () => HttpResponse.json([])),
      http.post('/api/matches/5/read', () => new HttpResponse(null, { status: 204 })),
      http.delete('/api/matches/5', () => {
        isClosed = true
        return new HttpResponse(null, { status: 204 })
      })
    )
    const { user } = renderWithProviders(
      <>
        <Link to='/matches/5'>5번 매칭 다시 열기</Link>
        <AppRoutes />
      </>,
      { initialPath: '/matches' }
    )

    await user.click(await screen.findByRole('link', { name: /이코딩/ }))
    await user.click(await screen.findByRole('button', { name: '매칭 해제' }))
    await user.click(await screen.findByRole('button', { name: '해제하기' }))

    expect(await screen.findByText('아직 매칭이 없습니다')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /이코딩/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: '5번 매칭 다시 열기' }))

    expect(await screen.findByRole('status', { name: '불러오는 중' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'GitHub 프로필 보기' })).not.toBeInTheDocument()
  })

  it('없는 경로에 가면 카드 화면으로 보낸다', async () => {
    server.use(
      http.get('/api/users/me', () => HttpResponse.json(createMe({ status: 'active' }))),
      http.get('/api/cards', () => HttpResponse.json([]))
    )

    renderWithProviders(<AppRoutes />, { initialPath: '/nowhere' })

    expect(await screen.findByRole('heading', { name: '카드' })).toBeInTheDocument()
  })

  it('내 정보를 불러오는 동안 로더를 보여준다', async () => {
    server.use(
      http.get('/api/users/me', async () => {
        await delay('infinite')
        return HttpResponse.json(createMe())
      })
    )

    renderWithProviders(<AppRoutes />, { initialPath: '/' })

    expect(await screen.findByRole('status', { name: '불러오는 중' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '카드' })).not.toBeInTheDocument()
  })

  it('내 정보 조회가 401이 아닌 오류면 오류 알림을 보여준다', async () => {
    server.use(
      http.get('/api/users/me', () => HttpResponse.json({ statusCode: 500, code: 'INTERNAL', message: '서버 오류가 발생했습니다' }, { status: 500 }))
    )

    renderWithProviders(<AppRoutes />, { initialPath: '/' })

    expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류가 발생했습니다')
  })
})
