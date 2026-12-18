import { screen, within } from '@testing-library/react'
import { delay, HttpResponse, http } from 'msw'
import { Link, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { MATCH } from '@/test/matches.constant'
import { renderWithProviders } from '@/test/renderWithProviders'
import { server } from '@/test/server'

import MatchDetailPage from './MatchDetailPage'
import MatchesPage from './MatchesPage'

const SUMMARY = {
  id: MATCH.id,
  partner: MATCH.partner,
  lastMessage: null,
  unreadCount: 0,
  createdAt: MATCH.createdAt,
}

// 닫힌 뒤에는 목록에서 빠지고 상세는 404가 되는 서버를 흉내 냄
const serveMatchUntilClosed = () => {
  let isClosed = false
  server.use(
    http.get('/api/matches', () => HttpResponse.json(isClosed ? [] : [SUMMARY])),
    http.get('/api/matches/5', async () => {
      if (!isClosed) return HttpResponse.json(MATCH)
      // 응답이 오기 전에 예전 상세가 비치는지 볼 수 있도록 늦춤
      await delay(200)
      return HttpResponse.json({ statusCode: 404, code: 'NOT_FOUND', message: '없음' }, { status: 404 })
    })
  )

  return () => {
    isClosed = true
  }
}

const renderFromList = () =>
  renderWithProviders(
    <Routes>
      <Route
        path='/matches'
        element={
          <>
            <MatchesPage />
            <Link to='/matches/5'>다시 열기</Link>
          </>
        }
      />
      <Route path='/matches/:id' element={<MatchDetailPage />} />
    </Routes>,
    { initialPath: '/matches' }
  )

const openDetail = async (user: ReturnType<typeof renderFromList>['user']) => {
  await user.click(await screen.findByRole('link', { name: /이코딩/ }))
  await screen.findByRole('heading', { name: '이코딩' })
}

const expectMatchGone = async (user: ReturnType<typeof renderFromList>['user']) => {
  expect(await screen.findByText('아직 매칭이 없습니다')).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: '다시 열기' }))
  expect(screen.queryByRole('heading', { name: '이코딩' })).not.toBeInTheDocument()
  expect(await screen.findByText('매칭을 찾을 수 없습니다')).toBeInTheDocument()
}

describe('MatchDetail 차단·신고', () => {
  it('상대를 차단하면 목록으로 돌아가고 닫힌 매칭은 목록과 다시 연 상세에서 보이지 않는다', async () => {
    const close = serveMatchUntilClosed()
    let body: unknown = null
    server.use(
      http.post('/api/blocks', async ({ request }) => {
        body = await request.json()
        close()
        return new HttpResponse(null, { status: 201 })
      })
    )
    const { user } = renderFromList()
    await openDetail(user)

    await user.click(screen.getByRole('button', { name: '차단' }))
    await user.click(await screen.findByRole('button', { name: '차단하기' }))

    await expectMatchGone(user)
    expect(body).toEqual({ userId: MATCH.partner.userId })
  })

  it('상대를 신고하면 목록으로 돌아가고 닫힌 매칭은 목록과 다시 연 상세에서 보이지 않는다', async () => {
    const close = serveMatchUntilClosed()
    let body: unknown = null
    server.use(
      http.post('/api/reports', async ({ request }) => {
        body = await request.json()
        close()
        return new HttpResponse(null, { status: 201 })
      })
    )
    const { user } = renderFromList()
    await openDetail(user)

    await user.click(screen.getByRole('button', { name: '신고' }))
    const dialog = await screen.findByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('사유'), 'harassment')
    await user.click(within(dialog).getByRole('button', { name: '신고하기' }))

    await expectMatchGone(user)
    expect(body).toEqual({ userId: MATCH.partner.userId, reason: 'harassment' })
  })

  it('차단 확인 창에서 취소하면 상세에 머문다', async () => {
    serveMatchUntilClosed()
    const { user } = renderFromList()
    await openDetail(user)

    await user.click(screen.getByRole('button', { name: '차단' }))
    await user.click(await screen.findByRole('button', { name: '취소' }))

    expect(screen.getByRole('heading', { name: '이코딩' })).toBeInTheDocument()
  })
})
