import { useEffect, useRef } from 'react'

import { Button, Paper, ScrollArea, Stack, Text } from '@mantine/core'

import type { IMatchPartnerResponse, IMessageResponse } from '@/lib/api/contract.interface'

import { MESSAGE_CONTENT_STYLE, MESSAGE_LIST_HEIGHT } from './MessageList.constant'

interface IMessageListProps {
  messages: IMessageResponse[]
  partner: IMatchPartnerResponse
  hasOlderMessages: boolean
  isLoadingOlderMessages: boolean
  onLoadOlderMessages: () => void
}

export default function MessageList({ messages, partner, hasOlderMessages, isLoadingOlderMessages, onLoadOlderMessages }: IMessageListProps) {
  const viewportRef = useRef<HTMLDivElement>(null)

  const latestMessageId = messages.at(-1)?.id

  // 이전 메시지를 더 불러올 때는 가장 최근 메시지가 그대로라 보던 자리가 움직이지 않음
  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport || latestMessageId === undefined) return

    viewport.scrollTop = viewport.scrollHeight
  }, [latestMessageId])

  return (
    <ScrollArea h={MESSAGE_LIST_HEIGHT} viewportRef={viewportRef}>
      <Stack>
        {hasOlderMessages ? (
          <Button variant='subtle' size='xs' disabled={isLoadingOlderMessages} onClick={onLoadOlderMessages}>
            이전 메시지 더 보기
          </Button>
        ) : null}
        {messages.length === 0 ? (
          <Text c='dimmed'>아직 대화가 없습니다. 먼저 인사를 건네 보세요.</Text>
        ) : (
          <Stack component='ol' aria-label='대화 내용' gap='sm' m={0} p={0}>
            {messages.map(message => {
              const isOwn = message.senderId !== partner.userId

              return (
                <Stack key={message.id} component='li' gap={2} align={isOwn ? 'flex-end' : 'flex-start'}>
                  <Text size='xs' c='dimmed'>
                    {isOwn ? '나' : partner.displayName}
                  </Text>
                  <Paper withBorder px='sm' py={6} maw='80%'>
                    <Text style={MESSAGE_CONTENT_STYLE}>{message.content}</Text>
                  </Paper>
                  {isOwn && message.readAt !== null ? (
                    <Text size='xs' c='dimmed'>
                      읽음
                    </Text>
                  ) : null}
                </Stack>
              )
            })}
          </Stack>
        )}
      </Stack>
    </ScrollArea>
  )
}
