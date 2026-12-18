import { useContext } from 'react'

import { ChatSocketContext } from './chatSocketContext'

export const useChatSocket = () => ({ socket: useContext(ChatSocketContext) })
