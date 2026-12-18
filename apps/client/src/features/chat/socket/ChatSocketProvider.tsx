import { type ReactNode, useContext, useEffect, useState } from 'react'

import { refreshSession } from '@/lib/api/http'

import { SOCKET_UNAUTHORIZED_MESSAGE } from '../chat.constant'
import type { TCreateChatSocket } from './chatSocket.interface'
import { ChatSocketContext, ChatSocketFactoryContext } from './chatSocketContext'

interface IChatSocketProviderProps {
  children: ReactNode
  createSocket?: TCreateChatSocket
}

export default function ChatSocketProvider({ children, createSocket }: IChatSocketProviderProps) {
  const createInheritedSocket = useContext(ChatSocketFactoryContext)
  // 연결 하나를 화면 전체가 함께 쓰도록 처음 한 번만 만듦
  const [socket] = useState(() => (createSocket ?? createInheritedSocket)())

  useEffect(() => {
    let hasRetried = false
    let isMounted = true

    const handleConnect = () => {
      hasRetried = false
    }

    // 서버는 연결할 때만 토큰을 검사하고 거부된 소켓은 스스로 다시 연결하지 않으므로, 갱신 뒤 한 번만 직접 다시 연결함
    const handleConnectError = (error: Error) => {
      if (error.message !== SOCKET_UNAUTHORIZED_MESSAGE || hasRetried) return

      hasRetried = true
      refreshSession().then(() => {
        if (isMounted) socket.connect()
      })
    }

    socket.on('connect', handleConnect)
    socket.on('connect_error', handleConnectError)
    socket.connect()

    return () => {
      isMounted = false
      socket.off('connect', handleConnect)
      socket.off('connect_error', handleConnectError)
      socket.disconnect()
    }
  }, [socket])

  return <ChatSocketContext value={socket}>{children}</ChatSocketContext>
}
