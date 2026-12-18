import { createContext } from 'react'

import type { Nullable } from '@/lib/types'

import type { IChatSocket, TCreateChatSocket } from './chatSocket.interface'
import { createChatSocket } from './createChatSocket'

export const ChatSocketContext = createContext<Nullable<IChatSocket>>(null)

// 테스트가 실제 연결 대신 가짜 소켓을 쓰도록 바꿔 끼우는 자리
export const ChatSocketFactoryContext = createContext<TCreateChatSocket>(createChatSocket)
