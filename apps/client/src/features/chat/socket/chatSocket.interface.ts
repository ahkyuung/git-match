import type { IMatchEvent, IMessageReadEvent, IMessageResponse } from '@/lib/api/contract.interface'

export interface IChatSocketEvents {
  connect: () => void
  connect_error: (error: Error) => void
  'message:new': (message: IMessageResponse) => void
  'message:read': (event: IMessageReadEvent) => void
  'match:new': (event: IMatchEvent) => void
  'match:closed': (event: IMatchEvent) => void
}

export type TChatSocketEvent = keyof IChatSocketEvents

export interface IChatSocket {
  on: <TEvent extends TChatSocketEvent>(event: TEvent, listener: IChatSocketEvents[TEvent]) => unknown
  off: <TEvent extends TChatSocketEvent>(event: TEvent, listener: IChatSocketEvents[TEvent]) => unknown
  connect: () => unknown
  disconnect: () => unknown
}

export type TCreateChatSocket = () => IChatSocket
