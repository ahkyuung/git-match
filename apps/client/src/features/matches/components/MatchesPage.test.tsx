import { screen, within } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'

import type { IMatchSummaryResponse } from '@/lib/api/contract.interface'
import { renderWithProviders } from '@/test/renderWithProviders'
import { server } from '@/test/server'

import MatchesPage from './MatchesPage'

const createSummary = (overrides: Partial<IMatchSummaryResponse> = {}): IMatchSummaryResponse => ({
  id: 1,
  partner: { userId: 2, displayName: '이코딩', avatarUrl: 'https://avatars.githubusercontent.com/u/2', githubLogin: 'leecoding' },
  lastMessage: null,
  unreadCount: 0,
  createdAt: '2026-10-04T00:00:00.000Z',
  ...overrides,
})

describe('MatchesPage', () => {
  it('상대, 마지막 메시지, 안 읽은 수와 상세로 가는 링크를 보여준다', async () => {
    server.use(
      http.get('/api/matches', () =>
        HttpResponse.json([
          createSummary({
            id: 5,
            unreadCount: 3,
            lastMessage: { id: 1, matchId: 5, senderId: 2, content: '안녕하세요', createdAt: '2026-10-04T00:00:00.000Z', readAt: null },
          }),
          createSummary({ id: 6, partner: { userId: 3, displayName: '박러스트', avatarUrl: '', githubLogin: 'rust' } }),
        ])
      )
    )
    renderWithProviders(<MatchesPage />, { initialPath: '/matches' })

    const first = await screen.findByRole('link', { name: /이코딩/ })
    expect(first).toHaveAttribute('href', '/matches/5')
    expect(first).toHaveTextContent('안녕하세요')
    expect(within(first).getByLabelText('안 읽은 메시지 3개')).toHaveTextContent('3')
    const second = screen.getByRole('link', { name: /박러스트/ })
    expect(second).toHaveAttribute('href', '/matches/6')
    expect(second).toHaveTextContent('아직 대화가 없습니다')
    expect(within(second).queryByLabelText(/안 읽은 메시지/)).not.toBeInTheDocument()
  })

  it('매칭이 없으면 빈 화면을 보여준다', async () => {
    server.use(http.get('/api/matches', () => HttpResponse.json([])))
    renderWithProviders(<MatchesPage />, { initialPath: '/matches' })

    expect(await screen.findByText('아직 매칭이 없습니다')).toBeInTheDocument()
  })
})
