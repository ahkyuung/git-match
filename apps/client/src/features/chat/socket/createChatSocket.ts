import { io } from 'socket.io-client'

import { CHAT_NAMESPACE, CHAT_SOCKET_PATH } from '../chat.constant'
import type { IChatSocket } from './chatSocket.interface'

export const createChatSocket = (): IChatSocket =>
  // socket.io의 on·off는 이벤트 이름으로 리스너를 고르는 조건부 타입이라 좁힌 인터페이스에 그대로 대입되지 않음
  io(CHAT_NAMESPACE, { path: CHAT_SOCKET_PATH, withCredentials: true, autoConnect: false }) as IChatSocket
