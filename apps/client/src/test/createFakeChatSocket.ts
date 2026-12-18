import { EventEmitter } from 'node:events'
import { act } from '@testing-library/react'

import type { IChatSocket, IChatSocketEvents, TChatSocketEvent } from '@/features/chat/socket/chatSocket.interface'

export const createFakeChatSocket = () => {
  const emitter = new EventEmitter()
  let connectCount = 0
  let disconnectCount = 0

  const socket: IChatSocket = {
    on: (event, listener) => emitter.on(event, listener),
    off: (event, listener) => emitter.off(event, listener),
    connect: () => {
      connectCount += 1
    },
    disconnect: () => {
      disconnectCount += 1
    },
  }

  return {
    socket,
    receive: <TEvent extends TChatSocketEvent>(event: TEvent, ...args: Parameters<IChatSocketEvents[TEvent]>) => {
      act(() => {
        emitter.emit(event, ...args)
      })
    },
    getConnectCount: () => connectCount,
    getDisconnectCount: () => disconnectCount,
    getListenerCount: () => emitter.eventNames().reduce((count, event) => count + emitter.listenerCount(event), 0),
  }
}
