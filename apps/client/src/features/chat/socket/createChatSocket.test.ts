import { io } from 'socket.io-client'
import { describe, expect, it, vi } from 'vitest'

import { createChatSocket } from './createChatSocket'

// 실제 io()는 서버가 있어야 확인할 수 있고 인자로 바꿔 넣을 수도 없음
vi.mock('socket.io-client', () => ({ io: vi.fn(() => ({})) }))

describe('createChatSocket', () => {
  it('같은 출처의 /chat 네임스페이스에 쿠키를 실어 연결하되 스스로 연결을 시작하지는 않는다', () => {
    createChatSocket()

    expect(io).toHaveBeenCalledWith('/chat', { path: '/socket.io', withCredentials: true, autoConnect: false })
  })
})
