import { useState } from 'react'

import { screen, waitFor } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { refreshSession } from '@/lib/api/http'
import { UNAUTHORIZED_BODY } from '@/test/api.constant'
import { createFakeChatSocket } from '@/test/createFakeChatSocket'
import { createMessage } from '@/test/fixtures'
import { renderWithProviders } from '@/test/renderWithProviders'
import { server } from '@/test/server'

import ChatSocketProvider from './ChatSocketProvider'
import { useChatSocketEvent } from './useChatSocketEvent'

const respondRefreshed = () => new HttpResponse(null, { status: 204 })

function LastMessage() {
  const [content, setContent] = useState('받은 메시지 없음')
  useChatSocketEvent({ event: 'message:new', listener: message => setContent(message.content) })

  return <p>{content}</p>
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ChatSocketProvider', () => {
  it('마운트하면 소켓을 한 번 연결한다', () => {
    const fake = createFakeChatSocket()

    renderWithProviders(<ChatSocketProvider>화면</ChatSocketProvider>, { chatSocket: fake.socket })

    expect(fake.getConnectCount()).toBe(1)
  })

  it('createSocket을 주면 그 소켓을 연결한다', () => {
    const inherited = createFakeChatSocket()
    const given = createFakeChatSocket()

    renderWithProviders(<ChatSocketProvider createSocket={() => given.socket}>화면</ChatSocketProvider>, { chatSocket: inherited.socket })

    expect(given.getConnectCount()).toBe(1)
    expect(inherited.getConnectCount()).toBe(0)
  })

  it('서버 이벤트가 오면 구독한 화면에 전달한다', () => {
    const fake = createFakeChatSocket()
    renderWithProviders(
      <ChatSocketProvider>
        <LastMessage />
      </ChatSocketProvider>,
      { chatSocket: fake.socket }
    )

    fake.receive('message:new', createMessage({ content: '안녕하세요' }))

    expect(screen.getByText('안녕하세요')).toBeInTheDocument()
  })

  it('UNAUTHORIZED로 거부되면 갱신을 한 번 요청하고 한 번만 다시 연결한다', async () => {
    const fake = createFakeChatSocket()
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    server.use(http.post('/api/auth/refresh', respondRefreshed))
    renderWithProviders(<ChatSocketProvider>화면</ChatSocketProvider>, { chatSocket: fake.socket })

    fake.receive('connect_error', new Error('UNAUTHORIZED'))

    await waitFor(() => expect(fake.getConnectCount()).toBe(2))
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy).toHaveBeenCalledWith('/api/auth/refresh', expect.objectContaining({ method: 'POST' }))
  })

  it('다시 연결해도 UNAUTHORIZED면 더 시도하지 않는다', async () => {
    const fake = createFakeChatSocket()
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    server.use(http.post('/api/auth/refresh', () => HttpResponse.json(UNAUTHORIZED_BODY, { status: 401 })))
    renderWithProviders(<ChatSocketProvider>화면</ChatSocketProvider>, { chatSocket: fake.socket })
    fake.receive('connect_error', new Error('UNAUTHORIZED'))
    await waitFor(() => expect(fake.getConnectCount()).toBe(2))

    fake.receive('connect_error', new Error('UNAUTHORIZED'))

    // 갱신 요청은 거부를 받은 그 자리에서 시작되므로 기다리지 않고 확인할 수 있음
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fake.getConnectCount()).toBe(2)
  })

  it('연결에 성공한 뒤 다시 거부되면 갱신을 다시 시도한다', async () => {
    const fake = createFakeChatSocket()
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    server.use(http.post('/api/auth/refresh', respondRefreshed))
    renderWithProviders(<ChatSocketProvider>화면</ChatSocketProvider>, { chatSocket: fake.socket })
    fake.receive('connect_error', new Error('UNAUTHORIZED'))
    await waitFor(() => expect(fake.getConnectCount()).toBe(2))
    fake.receive('connect')

    fake.receive('connect_error', new Error('UNAUTHORIZED'))

    await waitFor(() => expect(fake.getConnectCount()).toBe(3))
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })

  it('UNAUTHORIZED가 아닌 연결 오류에는 갱신하지 않는다', () => {
    const fake = createFakeChatSocket()
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    renderWithProviders(<ChatSocketProvider>화면</ChatSocketProvider>, { chatSocket: fake.socket })

    fake.receive('connect_error', new Error('xhr poll error'))

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(fake.getConnectCount()).toBe(1)
  })

  it('언마운트하면 연결을 끊고 등록한 리스너를 모두 지운다', () => {
    const fake = createFakeChatSocket()
    const { unmount } = renderWithProviders(
      <ChatSocketProvider>
        <LastMessage />
      </ChatSocketProvider>,
      { chatSocket: fake.socket }
    )
    const mountedListenerCount = fake.getListenerCount()

    unmount()

    expect(mountedListenerCount).toBeGreaterThan(0)
    expect(fake.getListenerCount()).toBe(0)
    expect(fake.getDisconnectCount()).toBe(1)
  })

  it('갱신을 기다리는 동안 언마운트하면 다시 연결하지 않는다', async () => {
    const fake = createFakeChatSocket()
    server.use(http.post('/api/auth/refresh', respondRefreshed))
    const { unmount } = renderWithProviders(<ChatSocketProvider>화면</ChatSocketProvider>, { chatSocket: fake.socket })
    fake.receive('connect_error', new Error('UNAUTHORIZED'))

    unmount()
    // 진행 중인 갱신과 같은 약속을 돌려받으므로, 이 줄이 끝나면 Provider가 이어 붙인 처리도 끝나 있음
    await refreshSession()

    expect(fake.getConnectCount()).toBe(1)
  })
})
