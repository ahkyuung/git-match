import { screen, waitFor, within } from '@testing-library/react'
import { delay, HttpResponse, http } from 'msw'
import { Link, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { FIRST, FOURTH, SECOND, THIRD } from '@/test/cards.constant'
import { createCard } from '@/test/fixtures'
import { renderWithProviders } from '@/test/renderWithProviders'
import { server } from '@/test/server'

import CardsPage from './CardsPage'

const respondCards = (cards = [FIRST, SECOND]) => server.use(http.get('/api/cards', () => HttpResponse.json(cards)))

const respondNoMatch = () => HttpResponse.json({ isMatched: false, matchId: null }, { status: 201 })

const respondServerError = () => HttpResponse.json({ statusCode: 500, code: 'INTERNAL', message: '서버 오류입니다' }, { status: 500 })

const respondCardsInOrder = (...responses: (() => Response)[]) => {
  let calls = 0
  server.use(
    http.get('/api/cards', () => {
      const respond = responses[Math.min(calls, responses.length - 1)]
      calls += 1
      return respond ? respond() : HttpResponse.json([])
    })
  )
}

describe('CardsPage', () => {
  it('첫 카드의 정보를 보여주고 GitHub 링크는 보여주지 않는다', async () => {
    respondCards()
    renderWithProviders(<CardsPage />)

    expect(await screen.findByRole('heading', { name: '이코딩' })).toBeInTheDocument()
    expect(screen.getByText('29세 · 서울')).toBeInTheDocument()
    expect(screen.getByText('주말에는 오픈소스에 기여합니다')).toBeInTheDocument()
    expect(screen.getByText('TypeScript 70% · 공통')).toBeInTheDocument()
    expect(screen.getByText('Go 30%')).toBeInTheDocument()
    expect(screen.getByText('side-project')).toBeInTheDocument()
    expect(screen.getByText('사이드 프로젝트')).toBeInTheDocument()
    expect(screen.getByText('TypeScript · ★ 3')).toBeInTheDocument()
    expect(screen.getByText('react · 공통')).toBeInTheDocument()
    expect(screen.getByText('music')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('언어와 설명이 없는 저장소는 이름과 별 수만 보여준다', async () => {
    respondCards([createCard({ pinnedRepos: [{ name: 'dotfiles', description: null, primaryLanguage: null, stars: 3 }] })])
    const { container } = renderWithProviders(<CardsPage />)

    expect(await screen.findByText('dotfiles')).toBeInTheDocument()
    expect(screen.getByText('★ 3')).toBeInTheDocument()
    // 빈 문단은 역할이나 글자로 찾을 수 없음
    expect(container.querySelector('p:empty')).toBeNull()
  })

  it('요청에 limit=10을 보낸다', async () => {
    let limit: string | null = null
    server.use(
      http.get('/api/cards', ({ request }) => {
        limit = new URL(request.url).searchParams.get('limit')
        return HttpResponse.json([FIRST])
      })
    )
    renderWithProviders(<CardsPage />)

    await screen.findByRole('heading', { name: '이코딩' })

    expect(limit).toBe('10')
  })

  it('좋아요를 누르면 해당 사용자에게 like를 보내고 다음 카드를 보여준다', async () => {
    respondCards()
    let received: unknown = null
    server.use(
      http.post('/api/cards/:userId/reactions', async ({ params, request }) => {
        received = { userId: params.userId, body: await request.json() }
        return HttpResponse.json({ isMatched: false, matchId: null }, { status: 201 })
      })
    )
    const { user } = renderWithProviders(<CardsPage />)

    await user.click(await screen.findByRole('button', { name: '좋아요' }))

    expect(await screen.findByRole('heading', { name: '박러스트' })).toBeInTheDocument()
    expect(received).toEqual({ userId: '2', body: { type: 'like' } })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('두 번째 카드에 반응하면 두 번째 카드의 사용자에게 보낸다', async () => {
    respondCards()
    const received: unknown[] = []
    server.use(
      http.post('/api/cards/:userId/reactions', async ({ params, request }) => {
        received.push({ userId: params.userId, body: await request.json() })
        return respondNoMatch()
      })
    )
    const { user } = renderWithProviders(<CardsPage />)
    await user.click(await screen.findByRole('button', { name: '좋아요' }))
    await screen.findByRole('heading', { name: '박러스트' })

    await user.click(screen.getByRole('button', { name: '패스' }))

    await waitFor(() =>
      expect(received).toEqual([
        { userId: '2', body: { type: 'like' } },
        { userId: '3', body: { type: 'pass' } },
      ])
    )
  })

  it('반응을 보내는 동안에는 좋아요와 패스를 누를 수 없다', async () => {
    respondCards()
    server.use(
      http.post('/api/cards/:userId/reactions', async () => {
        await delay('infinite')
        return respondNoMatch()
      })
    )
    const { user } = renderWithProviders(<CardsPage />)

    await user.click(await screen.findByRole('button', { name: '좋아요' }))

    expect(screen.getByRole('button', { name: '좋아요' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '패스' })).toBeDisabled()
  })

  it('패스를 누르면 pass를 보낸다', async () => {
    respondCards()
    let received: unknown = null
    server.use(
      http.post('/api/cards/:userId/reactions', async ({ request }) => {
        received = await request.json()
        return HttpResponse.json({ isMatched: false, matchId: null }, { status: 201 })
      })
    )
    const { user } = renderWithProviders(<CardsPage />)

    await user.click(await screen.findByRole('button', { name: '패스' }))

    await screen.findByRole('heading', { name: '박러스트' })
    expect(received).toEqual({ type: 'pass' })
  })

  it('매칭되면 매칭 화면으로 가는 링크가 있는 모달을 연다', async () => {
    respondCards()
    server.use(http.post('/api/cards/:userId/reactions', () => HttpResponse.json({ isMatched: true, matchId: 9 }, { status: 201 })))
    const { user } = renderWithProviders(<CardsPage />)

    await user.click(await screen.findByRole('button', { name: '좋아요' }))

    const dialog = await screen.findByRole('dialog', { name: '매칭되었습니다' })
    expect(within(dialog).getByRole('link', { name: '매칭으로 이동' })).toHaveAttribute('href', '/matches/9')
  })

  it('보여줄 카드가 없으면 빈 화면과 다시 불러오기 버튼을 보여준다', async () => {
    respondCards([])
    const { user } = renderWithProviders(<CardsPage />)

    expect(await screen.findByText('지금은 보여줄 카드가 없습니다')).toBeInTheDocument()

    respondCards([FIRST])
    await user.click(screen.getByRole('button', { name: '다시 불러오기' }))

    expect(await screen.findByRole('heading', { name: '이코딩' })).toBeInTheDocument()
  })

  it.each([
    [409, 'CONFLICT', '이미 반응했습니다'],
    [404, 'NOT_FOUND', '사용자를 찾을 수 없습니다'],
  ])('반응할 수 없는 카드(%i %s)면 오류 없이 다음 카드로 넘어간다', async (statusCode, code, message) => {
    respondCards()
    server.use(http.post('/api/cards/:userId/reactions', () => HttpResponse.json({ statusCode, code, message }, { status: statusCode })))
    const { user } = renderWithProviders(<CardsPage />)

    await user.click(await screen.findByRole('button', { name: '좋아요' }))

    expect(await screen.findByRole('heading', { name: '박러스트' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('다른 오류면 알림을 보여주고 같은 카드를 유지한다', async () => {
    respondCards()
    server.use(http.post('/api/cards/:userId/reactions', respondServerError))
    const { user } = renderWithProviders(<CardsPage />)

    await user.click(await screen.findByRole('button', { name: '좋아요' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류입니다')
    expect(screen.getByRole('heading', { name: '이코딩' })).toBeInTheDocument()
  })

  it('묶음을 모두 보면 다시 불러와 새 묶음의 첫 카드를 보여준다', async () => {
    let calls = 0
    server.use(
      http.get('/api/cards', () => {
        calls += 1
        return HttpResponse.json(calls === 1 ? [FIRST, SECOND] : [THIRD, FOURTH])
      }),
      http.post('/api/cards/:userId/reactions', respondNoMatch)
    )
    const { user } = renderWithProviders(<CardsPage />)
    await user.click(await screen.findByRole('button', { name: '패스' }))
    await screen.findByRole('heading', { name: '박러스트' })

    await user.click(screen.getByRole('button', { name: '패스' }))

    expect(await screen.findByRole('heading', { name: '최고랭' })).toBeInTheDocument()
    expect(calls).toBe(2)
  })

  it('반응한 카드는 다른 화면에 다녀와도 다시 보여주지 않는다', async () => {
    const reactedUserIds = new Set<number>()
    server.use(
      http.get('/api/cards', () => HttpResponse.json([FIRST, SECOND].filter(card => !reactedUserIds.has(card.userId)))),
      http.post('/api/cards/:userId/reactions', ({ params }) => {
        reactedUserIds.add(Number(params.userId))
        return HttpResponse.json({ isMatched: true, matchId: 9 }, { status: 201 })
      })
    )
    const { user } = renderWithProviders(
      <Routes>
        <Route path='/' element={<CardsPage />} />
        <Route path='/matches/:id' element={<Link to='/'>카드로 돌아가기</Link>} />
      </Routes>
    )
    await user.click(await screen.findByRole('button', { name: '좋아요' }))
    await user.click(await screen.findByRole('link', { name: '매칭으로 이동' }))

    await user.click(await screen.findByRole('link', { name: '카드로 돌아가기' }))

    expect(await screen.findByRole('heading', { name: '박러스트' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '이코딩' })).not.toBeInTheDocument()
  })

  it('카드를 불러오지 못하면 오류와 다시 불러오기 버튼을 보여준다', async () => {
    respondCardsInOrder(respondServerError, () => HttpResponse.json([FIRST]))
    const { user } = renderWithProviders(<CardsPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류입니다')

    await user.click(screen.getByRole('button', { name: '다시 불러오기' }))

    expect(await screen.findByRole('heading', { name: '이코딩' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('묶음을 다 본 뒤 다시 불러오지 못하면 반응한 카드 대신 오류를 보여준다', async () => {
    respondCardsInOrder(() => HttpResponse.json([FIRST]), respondServerError)
    server.use(http.post('/api/cards/:userId/reactions', respondNoMatch))
    const { user } = renderWithProviders(<CardsPage />)

    await user.click(await screen.findByRole('button', { name: '패스' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류입니다')
    expect(screen.queryByRole('heading', { name: '이코딩' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '패스' })).not.toBeInTheDocument()
  })

  it('다시 불러오지 못한 뒤 다시 불러오기를 누르면 새 묶음을 보여준다', async () => {
    respondCardsInOrder(
      () => HttpResponse.json([FIRST]),
      respondServerError,
      () => HttpResponse.json([SECOND])
    )
    server.use(http.post('/api/cards/:userId/reactions', respondNoMatch))
    const { user } = renderWithProviders(<CardsPage />)
    await user.click(await screen.findByRole('button', { name: '패스' }))

    await user.click(await screen.findByRole('button', { name: '다시 불러오기' }))

    expect(await screen.findByRole('heading', { name: '박러스트' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  describe('차단·신고', () => {
    it('차단을 확인하면 해당 사용자를 차단하고 다음 카드를 보여준다', async () => {
      respondCards()
      let body: unknown = null
      server.use(
        http.post('/api/blocks', async ({ request }) => {
          body = await request.json()
          return new HttpResponse(null, { status: 201 })
        })
      )
      const { user } = renderWithProviders(<CardsPage />)

      await user.click(await screen.findByRole('button', { name: '차단' }))
      await user.click(await screen.findByRole('button', { name: '차단하기' }))

      expect(await screen.findByRole('heading', { name: '박러스트' })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: '이코딩' })).not.toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(body).toEqual({ userId: FIRST.userId })
    })

    it('차단 확인 창에서 취소하면 아무것도 보내지 않고 카드를 그대로 둔다', async () => {
      respondCards()
      let called = false
      server.use(
        http.post('/api/blocks', () => {
          called = true
          return new HttpResponse(null, { status: 201 })
        })
      )
      const { user } = renderWithProviders(<CardsPage />)

      await user.click(await screen.findByRole('button', { name: '차단' }))
      await user.click(await screen.findByRole('button', { name: '취소' }))

      expect(screen.getByRole('heading', { name: '이코딩' })).toBeInTheDocument()
      expect(called).toBe(false)
    })

    it('신고하면 사유와 상세를 보내고 다음 카드를 보여준다', async () => {
      respondCards()
      let body: unknown = null
      server.use(
        http.post('/api/reports', async ({ request }) => {
          body = await request.json()
          return new HttpResponse(null, { status: 201 })
        })
      )
      const { user } = renderWithProviders(<CardsPage />)

      await user.click(await screen.findByRole('button', { name: '신고' }))
      const dialog = await screen.findByRole('dialog')
      await user.selectOptions(within(dialog).getByLabelText('사유'), 'fake')
      await user.type(within(dialog).getByLabelText('상세 내용'), '사진이 도용됐습니다')
      await user.click(within(dialog).getByRole('button', { name: '신고하기' }))

      expect(await screen.findByRole('heading', { name: '박러스트' })).toBeInTheDocument()
      expect(body).toEqual({ userId: FIRST.userId, reason: 'fake', detail: '사진이 도용됐습니다' })
    })

    it('마지막 카드를 차단하면 새 묶음을 불러온다', async () => {
      respondCardsInOrder(
        () => HttpResponse.json([FIRST]),
        () => HttpResponse.json([SECOND])
      )
      server.use(http.post('/api/blocks', () => new HttpResponse(null, { status: 201 })))
      const { user } = renderWithProviders(<CardsPage />)

      await user.click(await screen.findByRole('button', { name: '차단' }))
      await user.click(await screen.findByRole('button', { name: '차단하기' }))

      expect(await screen.findByRole('heading', { name: '박러스트' })).toBeInTheDocument()
    })
  })
})
