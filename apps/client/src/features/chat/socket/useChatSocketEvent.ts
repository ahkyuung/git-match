import { useEffect, useEffectEvent } from 'react'

import type { IChatSocketEvents, TChatSocketEvent } from './chatSocket.interface'
import { useChatSocket } from './useChatSocket'

interface IUseChatSocketEventParams<TEvent extends TChatSocketEvent> {
  event: TEvent
  listener: IChatSocketEvents[TEvent]
}

export const useChatSocketEvent = <TEvent extends TChatSocketEvent>({ event, listener }: IUseChatSocketEventParams<TEvent>) => {
  const { socket } = useChatSocket()
  const handleEvent = useEffectEvent(listener)

  useEffect(() => {
    if (!socket) return

    socket.on(event, handleEvent)

    return () => {
      socket.off(event, handleEvent)
    }
  }, [socket, event])
}
