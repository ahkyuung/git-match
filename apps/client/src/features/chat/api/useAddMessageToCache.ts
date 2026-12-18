import { useQueryClient } from '@tanstack/react-query'

import type { IMessageResponse } from '@/lib/api/contract.interface'

import { addMessage, type TMessagePages } from '../chat.util'
import { messageKeys } from './messageKeys'

export const useAddMessageToCache = () => {
  const queryClient = useQueryClient()

  return (message: IMessageResponse) => {
    queryClient.setQueryData<TMessagePages>(messageKeys.list(message.matchId), data => (data ? addMessage(data, message) : data))
  }
}
