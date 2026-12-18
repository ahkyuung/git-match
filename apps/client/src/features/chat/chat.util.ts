import type { InfiniteData } from '@tanstack/react-query'

import type { IMessageResponse } from '@/lib/api/contract.interface'
import type { Nullable } from '@/lib/types'

export type TMessagePages = InfiniteData<IMessageResponse[], Nullable<number>>

interface IMarkSentMessagesReadParams {
  partnerUserId: number
  readAt: string
}

export const toChronologicalMessages = (data: TMessagePages): IMessageResponse[] => data.pages.flat().reverse()

export const addMessage = (data: TMessagePages, message: IMessageResponse): TMessagePages => {
  const hasMessage = data.pages.some(page => page.some(({ id }) => id === message.id))
  if (hasMessage) return data

  const [latestPage = [], ...olderPages] = data.pages
  // 전송 응답과 소켓 알림은 순서가 뒤바뀌어 도착할 수 있음
  const nextLatestPage = [message, ...latestPage].sort((a, b) => b.id - a.id)

  return { ...data, pages: [nextLatestPage, ...olderPages] }
}

export const markSentMessagesRead = (data: TMessagePages, { partnerUserId, readAt }: IMarkSentMessagesReadParams): TMessagePages => ({
  ...data,
  pages: data.pages.map(page =>
    page.map(message => (message.senderId !== partnerUserId && message.readAt === null ? { ...message, readAt } : message))
  ),
})
