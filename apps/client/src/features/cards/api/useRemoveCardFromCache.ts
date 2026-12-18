import { useQueryClient } from '@tanstack/react-query'

import type { ICardResponse } from '@/lib/api/contract.interface'

import { cardKeys } from './cardKeys'

export const useRemoveCardFromCache = () => {
  const queryClient = useQueryClient()

  return (userId: number) => {
    queryClient.setQueriesData<ICardResponse[]>({ queryKey: cardKeys.lists() }, cards => cards?.filter(card => card.userId !== userId))
    // 다음 묶음을 기다리는 동안 매칭 알림이 늦어지지 않도록 끝나기를 기다리지 않음
    queryClient.invalidateQueries({
      queryKey: cardKeys.lists(),
      predicate: ({ state }) => Array.isArray(state.data) && state.data.length === 0,
    })
  }
}
