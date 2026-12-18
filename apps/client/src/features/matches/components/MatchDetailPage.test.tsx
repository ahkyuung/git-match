import { screen } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import ChatSocketProvider from '@/features/chat/socket/ChatSocketProvider'
import type { IMatchDetailResponse, IMessageResponse } from '@/lib/api/contract.interface'
import { createFakeChatSocket } from '@/test/createFakeChatSocket'
import { createMessage } from '@/test/fixtures'
import { MATCH } from '@/test/matches.constant'
import { renderWithProviders } from '@/test/renderWithProviders'
import { server } from '@/test/server'

import MatchDetailPage from './MatchDetailPage'

const renderPage = () => {
  const fake = createFakeChatSocket()
  const result = renderWithProviders(
    <ChatSocketProvider>
      <Routes>
        <Route path='/matches/:id' element={<MatchDetailPage />} />
        <Route path='/matches' element={<p>매칭 목록 화면</p>} />
      </Routes>
    </ChatSocketProvider>,
    { initialPath: '/matches/5', chatSocket: fake.socket }
  )

  return { ...result, fake }
}

const respondMatch = (match: IMatchDetailResponse = MATCH, messages: IMessageResponse[] = []) =>
  server.use(
    http.get('/api/matches/5', () => HttpResponse.json(match)),
    http.get('/api/matches/5/messages', () => HttpResponse.json(messages)),
    http.post('/api/matches/5/read', () => new HttpResponse(null, { status: 204 }))
  )

describe('MatchDetailPage', () => {
  it('상대의 카드 내용을 보여준다', async () => {
    respondMatch()
    renderPage()

    expect(await screen.findByRole('heading', { name: '이코딩' })).toBeInTheDocument()
    expect(screen.getByText('29세 · 서울')).toBeInTheDocument()
    expect(screen.getByText('주말에는 오픈소스에 기여합니다')).toBeInTheDocument()
    expect(screen.getByText('TypeScript 100% · 공통')).toBeInTheDocument()
    expect(screen.getByText('사이드 프로젝트')).toBeInTheDocument()
    expect(screen.getByText('TypeScript · ★ 3')).toBeInTheDocument()
    expect(screen.getByText('react · 공통')).toBeInTheDocument()
  })

  it('상대의 GitHub 프로필 링크와 링크가 있는 저장소를 보여준다', async () => {
    respondMatch()
    renderPage()

    expect(await screen.findByRole('link', { name: 'GitHub 프로필 보기' })).toHaveAttribute('href', 'https://github.com/leecoding')
    expect(screen.getByRole('link', { name: 'side-project' })).toHaveAttribute('href', 'https://github.com/leecoding/side-project')
  })

  it('언어와 설명이 없는 저장소는 이름과 별 수만 보여준다', async () => {
    const [repo] = MATCH.pinnedRepos
    respondMatch()
    server.use(
      http.get('/api/matches/5', () => HttpResponse.json({ ...MATCH, pinnedRepos: [{ ...repo, description: null, primaryLanguage: null }] }))
    )
    const { container } = renderPage()

    expect(await screen.findByRole('link', { name: 'side-project' })).toBeInTheDocument()
    expect(screen.getByText('★ 3')).toBeInTheDocument()
    // 빈 문단은 역할이나 글자로 찾을 수 없음
    expect(container.querySelector('p:empty')).toBeNull()
  })

  it('매칭 해제를 확인하면 해제하고 목록으로 돌아간다', async () => {
    let deleted = false
    respondMatch()
    server.use(
      http.delete('/api/matches/5', () => {
        deleted = true
        return new HttpResponse(null, { status: 204 })
      })
    )
    const { user } = renderPage()

    await user.click(await screen.findByRole('button', { name: '매칭 해제' }))
    expect(deleted).toBe(false)
    await user.click(await screen.findByRole('button', { name: '해제하기' }))

    expect(await screen.findByText('매칭 목록 화면')).toBeInTheDocument()
    expect(deleted).toBe(true)
  })

  it('없는 매칭이면 안내와 목록 링크를 보여주고 대화는 불러오지 않는다', async () => {
    let messageRequestCount = 0
    server.use(
      http.get('/api/matches/5', () => HttpResponse.json({ statusCode: 404, code: 'NOT_FOUND', message: '없음' }, { status: 404 })),
      http.get('/api/matches/5/messages', () => {
        messageRequestCount += 1
        return HttpResponse.json([])
      })
    )
    renderPage()

    expect(await screen.findByText('매칭을 찾을 수 없습니다')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '매칭 목록으로' })).toHaveAttribute('href', '/matches')
    expect(screen.queryByRole('textbox', { name: '메시지 입력' })).not.toBeInTheDocument()
    expect(messageRequestCount).toBe(0)
  })

  it('매칭이 있으면 상대 카드와 함께 대화를 보여준다', async () => {
    respondMatch(MATCH, [createMessage({ content: '안녕하세요' })])
    renderPage()

    expect(await screen.findByText('안녕하세요')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '이코딩' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: '메시지 입력' })).toBeInTheDocument()
  })

  it('보고 있는 매칭이 닫혔다는 알림이 오면 대화 대신 찾을 수 없다는 안내를 보여준다', async () => {
    respondMatch(MATCH, [createMessage({ content: '안녕하세요' })])
    const { fake } = renderPage()
    await screen.findByText('안녕하세요')

    fake.receive('match:closed', { matchId: 5 })

    expect(screen.getByText('매칭을 찾을 수 없습니다')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: '메시지 입력' })).not.toBeInTheDocument()
    expect(screen.queryByText('안녕하세요')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '이코딩' })).not.toBeInTheDocument()
  })
})
