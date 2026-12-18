import type { IMessageRequest, IMessageResponse } from '@/lib/api/contract.interface'
import { request } from '@/lib/api/http'
import type { Nullable } from '@/lib/types'

import { MESSAGE_PAGE_SIZE } from '../chat.constant'

export interface IReadMessagesParams {
  matchId: number
  beforeId: Nullable<number>
}

export interface ICreateMessageVariables extends IMessageRequest {
  matchId: number
}

export const getMessages = ({ matchId, beforeId }: IReadMessagesParams): Promise<IMessageResponse[]> => {
  const query = new URLSearchParams({ limit: String(MESSAGE_PAGE_SIZE) })
  if (beforeId !== null) query.set('beforeId', String(beforeId))

  return request<IMessageResponse[]>(`/matches/${matchId}/messages?${query}`)
}

export const postMessage = ({ matchId, content }: ICreateMessageVariables): Promise<IMessageResponse> =>
  request<IMessageResponse>(`/matches/${matchId}/messages`, { method: 'POST', body: { content } satisfies IMessageRequest })

export const postRead = (matchId: number): Promise<void> => request<void>(`/matches/${matchId}/read`, { method: 'POST' })
