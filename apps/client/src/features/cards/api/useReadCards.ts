import { useQuery } from '@tanstack/react-query'

import { cardKeys } from './cardKeys'
import { getCards } from './cardsApi'

export const useReadCards = (limit: number) =>
  useQuery({
    queryKey: cardKeys.list(limit),
    queryFn: () => getCards(limit),
    // 반응한 카드를 캐시에서 빼며 앞에서부터 보여주므로, 묶음을 다 보기 전에 다시 받으면 보던 카드가 바뀜
    refetchOnWindowFocus: false,
    staleTime: Number.POSITIVE_INFINITY,
  })
