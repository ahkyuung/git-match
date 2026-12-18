import { notifications } from '@mantine/notifications'

import { useChatSocketEvent } from '@/features/chat/socket/useChatSocketEvent'
import { useCloseMatchInCache } from '@/features/matches/api/useCloseMatchInCache'

import { useRefreshMatches } from './useRefreshMatches'

export default function MatchRealtimeSync() {
  const refreshMatches = useRefreshMatches()
  const closeMatchInCache = useCloseMatchInCache()

  useChatSocketEvent({
    event: 'message:new',
    listener: () => {
      refreshMatches()
    },
  })

  useChatSocketEvent({
    event: 'match:new',
    listener: () => {
      refreshMatches()
      notifications.show({ title: '새 매칭이 생겼습니다', message: '매칭 목록에서 대화를 시작해 보세요' })
    },
  })

  useChatSocketEvent({
    event: 'match:closed',
    listener: ({ matchId }) => {
      closeMatchInCache(matchId)
    },
  })

  return null
}
