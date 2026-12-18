import { screen, within } from '@testing-library/react'
import { delay, HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'

import { BLOCKED_FIRST, BLOCKED_SECOND } from '@/test/blocks.constant'
import { renderWithProviders } from '@/test/renderWithProviders'
import { server } from '@/test/server'

import BlockedUsersSection from './BlockedUsersSection'

const respondBlocks = (blocks = [BLOCKED_FIRST, BLOCKED_SECOND]) => server.use(http.get('/api/blocks', () => HttpResponse.json(blocks)))

const respondServerError = () => HttpResponse.json({ statusCode: 500, code: 'INTERNAL', message: '서버 오류입니다' }, { status: 500 })

describe('BlockedUsersSection', () => {
  it('차단한 사용자를 목록으로 보여준다', async () => {
    respondBlocks()
    renderWithProviders(<BlockedUsersSection />)

    expect(await screen.findByText('차단된첫째')).toBeInTheDocument()
    expect(screen.getByText('차단된둘째')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '차단한 사용자' })).toBeInTheDocument()
  })

  it('차단한 사용자가 없으면 안내를 보여준다', async () => {
    respondBlocks([])
    renderWithProviders(<BlockedUsersSection />)

    expect(await screen.findByText('차단한 사용자가 없습니다')).toBeInTheDocument()
  })

  it('불러오는 동안 로딩 표시를 보여준다', async () => {
    server.use(
      http.get('/api/blocks', async () => {
        await delay('infinite')
        return HttpResponse.json([])
      })
    )
    renderWithProviders(<BlockedUsersSection />)

    expect(await screen.findByRole('status', { name: '불러오는 중' })).toBeInTheDocument()
  })

  it('해제하면 해당 사용자에게 요청을 보내고 그 줄만 사라진다', async () => {
    respondBlocks()
    let requestedUserId: unknown = null
    server.use(
      http.delete('/api/blocks/:userId', ({ params }) => {
        requestedUserId = params.userId
        return new HttpResponse(null, { status: 204 })
      })
    )
    const { user } = renderWithProviders(<BlockedUsersSection />)

    const row = (await screen.findByText('차단된첫째')).closest('li')
    if (!row) throw new Error('목록 줄을 찾을 수 없습니다')
    await user.click(within(row).getByRole('button', { name: '해제' }))

    expect(await screen.findByText('차단된둘째')).toBeInTheDocument()
    expect(screen.queryByText('차단된첫째')).not.toBeInTheDocument()
    expect(requestedUserId).toBe(String(BLOCKED_FIRST.userId))
  })

  it('해제 요청을 보내는 동안에는 해제 버튼을 누를 수 없다', async () => {
    respondBlocks()
    server.use(
      http.delete('/api/blocks/:userId', async () => {
        await delay('infinite')
        return new HttpResponse(null, { status: 204 })
      })
    )
    const { user } = renderWithProviders(<BlockedUsersSection />)

    const row = (await screen.findByText(BLOCKED_FIRST.displayName)).closest('li')
    if (!row) throw new Error('목록 줄을 찾을 수 없습니다')
    await user.click(within(row).getByRole('button', { name: '해제' }))

    for (const button of await screen.findAllByRole('button', { name: '해제' })) expect(button).toBeDisabled()
  })

  it('해제에 실패하면 오류를 보여주고 줄은 그대로 둔다', async () => {
    respondBlocks()
    server.use(http.delete('/api/blocks/:userId', respondServerError))
    const { user } = renderWithProviders(<BlockedUsersSection />)

    const row = (await screen.findByText(BLOCKED_FIRST.displayName)).closest('li')
    if (!row) throw new Error('목록 줄을 찾을 수 없습니다')
    await user.click(within(row).getByRole('button', { name: '해제' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류입니다')
    expect(screen.getByText('차단된첫째')).toBeInTheDocument()
  })

  it('불러오지 못하면 오류를 보여주고 다시 불러올 수 있다', async () => {
    respondBlocks()
    server.use(http.get('/api/blocks', respondServerError, { once: true }))
    const { user } = renderWithProviders(<BlockedUsersSection />)

    expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류입니다')
    await user.click(screen.getByRole('button', { name: '다시 불러오기' }))

    expect(await screen.findByText('차단된첫째')).toBeInTheDocument()
  })
})
