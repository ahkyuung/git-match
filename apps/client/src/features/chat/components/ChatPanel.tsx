import { useEffect, useEffectEvent } from 'react'

import { Alert, Center, Loader, Stack } from '@mantine/core'

import type { IMatchPartnerResponse } from '@/lib/api/contract.interface'

import { useAddMessageToCache } from '../api/useAddMessageToCache'
import { useMarkSentMessagesReadInCache } from '../api/useMarkSentMessagesReadInCache'
import { useReadMessages } from '../api/useReadMessages'
import { useUpdateRead } from '../api/useUpdateRead'
import { useChatSocketEvent } from '../socket/useChatSocketEvent'
import MessageForm from './MessageForm'
import MessageList from './MessageList'

interface IChatPanelProps {
  matchId: number
  partner: IMatchPartnerResponse
  onRead: () => void
  onClosed: () => void
}

export default function ChatPanel({ matchId, partner, onRead, onClosed }: IChatPanelProps) {
  const { data: messages, error, isPending, hasNextPage, isFetchingNextPage, fetchNextPage } = useReadMessages(matchId)
  const { mutate: updateRead } = useUpdateRead()
  const addMessageToCache = useAddMessageToCache()
  const markSentMessagesReadInCache = useMarkSentMessagesReadInCache()

  const isLoaded = messages !== undefined

  const markRead = () => updateRead(matchId, { onSuccess: onRead })
  const handleLoaded = useEffectEvent(markRead)

  useChatSocketEvent({
    event: 'message:new',
    listener: message => {
      if (message.matchId !== matchId) return

      addMessageToCache(message)
      if (message.senderId === partner.userId) markRead()
    },
  })

  useChatSocketEvent({
    event: 'message:read',
    listener: event => {
      if (event.matchId === matchId) markSentMessagesReadInCache({ matchId, partnerUserId: partner.userId, readAt: event.readAt })
    },
  })

  useChatSocketEvent({
    event: 'match:closed',
    listener: event => {
      if (event.matchId === matchId) onClosed()
    },
  })

  useEffect(() => {
    if (isLoaded) handleLoaded()
  }, [isLoaded])

  if (isPending) {
    return (
      <Center>
        <Loader role='status' aria-label='대화를 불러오는 중' />
      </Center>
    )
  }

  if (!messages) return <Alert color='red'>{error?.message}</Alert>

  return (
    <Stack>
      <MessageList
        messages={messages}
        partner={partner}
        hasOlderMessages={hasNextPage}
        isLoadingOlderMessages={isFetchingNextPage}
        onLoadOlderMessages={() => fetchNextPage()}
      />
      <MessageForm matchId={matchId} />
    </Stack>
  )
}
