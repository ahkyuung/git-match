import type { ICardResponse } from '@/lib/api/contract.interface'
import { request } from '@/lib/api/http'
import type { TReactionType } from '@/lib/domain.constant'

export interface IReactionResponse {
  isMatched: boolean
  matchId: number | null
}

export interface ICreateReactionVariables {
  userId: number
  type: TReactionType
}

export const getCards = (limit: number): Promise<ICardResponse[]> => request<ICardResponse[]>(`/cards?limit=${limit}`)

export const postReaction = ({ userId, type }: ICreateReactionVariables): Promise<IReactionResponse> =>
  request<IReactionResponse>(`/cards/${userId}/reactions`, { method: 'POST', body: { type } })
