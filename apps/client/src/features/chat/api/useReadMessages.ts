import { useInfiniteQuery } from '@tanstack/react-query'

import { LATEST_PAGE_CURSOR, MESSAGE_PAGE_SIZE } from '../chat.constant'
import { toChronologicalMessages } from '../chat.util'
import { getMessages } from './messageApi'
import { messageKeys } from './messageKeys'

export const useReadMessages = (matchId: number) =>
  useInfiniteQuery({
    queryKey: messageKeys.list(matchId),
    queryFn: ({ pageParam }) => getMessages({ matchId, beforeId: pageParam }),
    initialPageParam: LATEST_PAGE_CURSOR,
    // 한 쪽을 다 채우지 못했으면 더 오래된 메시지가 없음
    getNextPageParam: lastPage => (lastPage.length < MESSAGE_PAGE_SIZE ? null : (lastPage.at(-1)?.id ?? null)),
    select: toChronologicalMessages,
  })
