import { screen, waitFor, within } from '@testing-library/react'
import { delay, HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'

import type { IMatchSummaryResponse } from '@/lib/api/contract.interface'
import { UNAUTHORIZED_BODY } from '@/test/api.constant'
import { createFakeChatSocket } from '@/test/createFakeChatSocket'
import { createMe, createMessage } from '@/test/fixtures'
import { MATCH } from '@/test/matches.constant'
import { renderWithProviders } from '@/test/renderWithProviders'
import { server } from '@/test/server'

import AppRoutes from './AppRoutes'

const respondUnauthorized = () => HttpResponse.json(UNAUTHORIZED_BODY, { status: 401 })

const respondNotFound = () => HttpResponse.json({ statusCode: 404, code: 'NOT_FOUND', message: '매칭을 찾을 수 없습니다' }, { status: 404 })

const createSummary = (overrides: Partial<IMatchSummaryResponse> = {}): IMatchSummaryResponse => ({
  id: MATCH.id,
  partner: MATCH.partner,
  lastMessage: null,
  unreadCount: 0,
  createdAt: MATCH.createdAt,
  ...overrides,
})

const renderApp = (initialPath: string) => {
  const fake = createFakeChatSocket()
  const result = renderWithProviders(<AppRoutes />, { initialPath, chatSocket: fake.socket })

  return { ...result, fake }
}

const respondActiveUser = () => server.use(http.get('/api/users/me', () => HttpResponse.json(createMe())))

const respondMatchesInOrder = (...lists: IMatchSummaryResponse[][]) => {
  let calls = 0
  server.use(
    http.get('/api/matches', () => {
      const list = lists[Math.min(calls, lists.length - 1)]
      calls += 1
      return HttpResponse.json(list)
    })
  )
}

const respondOpenMatch = () =>
  server.use(
    http.get('/api/matches/5', () => HttpResponse.json(MATCH)),
    http.get('/api/matches/5/messages', () => HttpResponse.json([createMessage({ content: '안녕하세요' })])),
    http.post('/api/matches/5/read', () => new HttpResponse(null, { status: 204 }))
  )

describe('AppLayout', () => {
  it('매칭 링크를 누르면 매칭 화면으로 간다', async () => {
    respondActiveUser()
    server.use(
      http.get('/api/cards', () => HttpResponse.json([])),
      http.get('/api/matches', () => HttpResponse.json([]))
    )
    const { user } = renderApp('/')

    await user.click(await screen.findByRole('link', { name: '매칭' }))

    expect(await screen.findByRole('heading', { name: '매칭' })).toBeInTheDocument()
  })

  it('로그아웃을 누르면 로그아웃을 요청하고 로그인 화면으로 간다', async () => {
    let isLoggedIn = true
    let logoutCount = 0
    server.use(
      http.get('/api/users/me', () => (isLoggedIn ? HttpResponse.json(createMe()) : respondUnauthorized())),
      http.get('/api/cards', () => HttpResponse.json([])),
      http.post('/api/auth/refresh', respondUnauthorized),
      http.post('/api/auth/logout', () => {
        logoutCount += 1
        isLoggedIn = false
        return new HttpResponse(null, { status: 204 })
      })
    )
    const { user } = renderApp('/')

    await user.click(await screen.findByRole('button', { name: '로그아웃' }))

    expect(await screen.findByRole('link', { name: 'GitHub로 로그인' })).toBeInTheDocument()
    expect(logoutCount).toBe(1)
  })
})

describe('AppLayout의 채팅 소켓 연결', () => {
  it('온보딩을 마친 사용자가 들어오면 한 번 연결한다', async () => {
    respondActiveUser()
    server.use(http.get('/api/cards', () => HttpResponse.json([])))
    const { fake } = renderApp('/')

    await screen.findByRole('heading', { name: '카드' })

    expect(fake.getConnectCount()).toBe(1)
    expect(fake.getDisconnectCount()).toBe(0)
  })

  it('로그인하지 않은 사용자에게는 연결하지 않는다', async () => {
    server.use(http.get('/api/users/me', respondUnauthorized), http.post('/api/auth/refresh', respondUnauthorized))
    const { fake } = renderApp('/')

    await screen.findByRole('link', { name: 'GitHub로 로그인' })

    expect(fake.getConnectCount()).toBe(0)
  })

  it('온보딩 중인 사용자에게는 연결하지 않는다', async () => {
    server.use(http.get('/api/users/me', () => HttpResponse.json(createMe({ status: 'onboarding', profile: null }))))
    const { fake } = renderApp('/')

    await screen.findByRole('heading', { name: '온보딩' })

    expect(fake.getConnectCount()).toBe(0)
  })

  it('로그아웃하면 연결을 끊고 등록한 리스너를 모두 지운다', async () => {
    let isLoggedIn = true
    server.use(
      http.get('/api/users/me', () => (isLoggedIn ? HttpResponse.json(createMe()) : respondUnauthorized())),
      http.get('/api/cards', () => HttpResponse.json([])),
      http.post('/api/auth/refresh', respondUnauthorized),
      http.post('/api/auth/logout', () => {
        isLoggedIn = false
        return new HttpResponse(null, { status: 204 })
      })
    )
    const { user, fake } = renderApp('/')
    await user.click(await screen.findByRole('button', { name: '로그아웃' }))

    await screen.findByRole('link', { name: 'GitHub로 로그인' })

    expect(fake.getDisconnectCount()).toBe(1)
    expect(fake.getListenerCount()).toBe(0)
  })
})

describe('AppLayout의 실시간 알림', () => {
  it('새 매칭 알림이 오면 알려주고 매칭 목록을 다시 불러온다', async () => {
    respondActiveUser()
    respondMatchesInOrder([], [createSummary()])
    const { fake } = renderApp('/matches')
    await screen.findByText('아직 매칭이 없습니다')

    fake.receive('match:new', { matchId: 5 })

    expect(await screen.findByText('새 매칭이 생겼습니다')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /이코딩/ })).toBeInTheDocument()
  })

  it('새 메시지 알림이 오면 매칭 목록의 마지막 메시지와 안 읽은 수를 다시 불러온다', async () => {
    const message = createMessage({ content: '주말에 뭐 하세요?' })
    respondActiveUser()
    respondMatchesInOrder([createSummary()], [createSummary({ lastMessage: message, unreadCount: 1 })])
    const { fake } = renderApp('/matches')
    await screen.findByText('아직 대화가 없습니다')

    fake.receive('message:new', message)

    const link = await screen.findByRole('link', { name: /주말에 뭐 하세요\?/ })
    expect(within(link).getByLabelText('안 읽은 메시지 1개')).toBeInTheDocument()
  })

  it('매칭이 닫혔다는 알림이 오면 매칭 목록을 다시 불러온다', async () => {
    respondActiveUser()
    respondMatchesInOrder([createSummary()], [])
    const { fake } = renderApp('/matches')
    await screen.findByRole('link', { name: /이코딩/ })

    fake.receive('match:closed', { matchId: 5 })

    expect(await screen.findByText('아직 매칭이 없습니다')).toBeInTheDocument()
  })

  it('보고 있는 매칭이 닫혔다는 알림이 오면 대화 대신 찾을 수 없다는 안내를 보여준다', async () => {
    let isClosed = false
    respondActiveUser()
    respondOpenMatch()
    server.use(http.get('/api/matches/5', () => (isClosed ? respondNotFound() : HttpResponse.json(MATCH))))
    const { fake } = renderApp('/matches/5')
    await screen.findByText('안녕하세요')

    isClosed = true
    fake.receive('match:closed', { matchId: 5 })

    expect(screen.getByText('매칭을 찾을 수 없습니다')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: '메시지 입력' })).not.toBeInTheDocument()
  })

  it('매칭을 열어 읽음 처리가 끝나면 목록으로 돌아왔을 때 다시 불러오기 전에도 안 읽은 수가 지워져 있다', async () => {
    let listRequestCount = 0
    respondActiveUser()
    respondOpenMatch()
    server.use(
      http.get('/api/matches', async () => {
        listRequestCount += 1
        // 돌아온 뒤의 목록은 캐시에 남은 값이어야 하므로 두 번째 응답은 보내지 않음
        if (listRequestCount > 1) await delay('infinite')
        return HttpResponse.json([createSummary({ lastMessage: createMessage({ content: '안녕하세요' }), unreadCount: 3 })])
      })
    )
    const { user } = renderApp('/matches')
    const link = await screen.findByRole('link', { name: /이코딩/ })
    expect(within(link).getByLabelText('안 읽은 메시지 3개')).toBeInTheDocument()

    await user.click(link)
    await screen.findByRole('textbox', { name: '메시지 입력' })
    await user.click(screen.getByRole('link', { name: '매칭' }))

    expect(await screen.findByRole('link', { name: /이코딩/ })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByLabelText(/안 읽은 메시지/)).not.toBeInTheDocument())
  })
})
