import type { DefaultEventsMap, Namespace, Socket } from 'socket.io'

import type { IMessageResponse } from '../common/contract.interface'
import type { TErrorCode } from '../common/error.constant'
import {
  SOCKET_MATCH_CLOSED_EVENT,
  SOCKET_MATCH_NEW_EVENT,
  SOCKET_MESSAGE_NEW_EVENT,
  SOCKET_MESSAGE_READ_EVENT,
  SOCKET_MESSAGE_SEND_EVENT,
} from './chat.constant'

export interface IMessageSentEvent {
  message: IMessageResponse
  userIds: [number, number]
}

export interface IMessagesReadEvent {
  matchId: number
  readAt: string
  senderId: number
}

export interface ISendMessageSuccess {
  ok: true
  message: IMessageResponse
}

export interface ISendMessageFailure {
  ok: false
  code: TErrorCode
  message: string
}

export type TSendMessageAck = ISendMessageSuccess | ISendMessageFailure

export interface IMessageReadNotice {
  matchId: number
  readAt: string
}

export interface IMatchNotice {
  matchId: number
}

export interface IChatServerEvents {
  [SOCKET_MESSAGE_NEW_EVENT]: (message: IMessageResponse) => void
  [SOCKET_MESSAGE_READ_EVENT]: (notice: IMessageReadNotice) => void
  [SOCKET_MATCH_NEW_EVENT]: (notice: IMatchNotice) => void
  [SOCKET_MATCH_CLOSED_EVENT]: (notice: IMatchNotice) => void
}

export interface IChatClientEvents {
  [SOCKET_MESSAGE_SEND_EVENT]: (payload: unknown, ack: (response: TSendMessageAck) => void) => void
}

export interface IChatSocketData {
  userId: number
}

export type TChatServer = Namespace<IChatClientEvents, IChatServerEvents, DefaultEventsMap, IChatSocketData>
export type TChatSocket = Socket<IChatClientEvents, IChatServerEvents, DefaultEventsMap, IChatSocketData>
