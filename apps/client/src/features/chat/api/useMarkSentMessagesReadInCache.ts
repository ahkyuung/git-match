import { useQueryClient } from '@tanstack/react-query'

import { markSentMessagesRead, type TMessagePages } from '../chat.util'
import { messageKeys } from './messageKeys'

interface IMarkSentMessagesReadInCacheParams {
  matchId: number
  partnerUserId: number
  readAt: string
}

export const useMarkSentMessagesReadInCache = () => {
  const queryClient = useQueryClient()

  return ({ matchId, partnerUserId, readAt }: IMarkSentMessagesReadInCacheParams) => {
    queryClient.setQueryData<TMessagePages>(messageKeys.list(matchId), data => (data ? markSentMessagesRead(data, { partnerUserId, readAt }) : data))
  }
}
