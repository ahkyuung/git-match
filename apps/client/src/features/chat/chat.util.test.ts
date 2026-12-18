import { describe, expect, it } from 'vitest'

import { createMessage } from '@/test/fixtures'

import { addMessage, markSentMessagesRead, type TMessagePages, toChronologicalMessages } from './chat.util'

const createPages = (...pages: TMessagePages['pages']): TMessagePages => ({ pages, pageParams: pages.map(() => null) })

describe('toChronologicalMessages', () => {
  it('최신순으로 받은 쪽들을 오래된 순 한 줄로 편다', () => {
    const data = createPages([createMessage({ id: 4 }), createMessage({ id: 3 })], [createMessage({ id: 2 }), createMessage({ id: 1 })])

    const messages = toChronologicalMessages(data)

    expect(messages.map(message => message.id)).toEqual([1, 2, 3, 4])
  })
})

describe('addMessage', () => {
  it('새 메시지를 가장 최근 쪽의 맨 앞에 넣는다', () => {
    const data = createPages([createMessage({ id: 3 })], [createMessage({ id: 2 })])

    const next = addMessage(data, createMessage({ id: 4 }))

    expect(next.pages.map(page => page.map(message => message.id))).toEqual([[4, 3], [2]])
  })

  it('이미 있는 메시지면 어느 쪽에 있든 다시 넣지 않는다', () => {
    const data = createPages([createMessage({ id: 3 })], [createMessage({ id: 2 })])

    const next = addMessage(data, createMessage({ id: 2 }))

    expect(next).toBe(data)
  })

  it('늦게 도착한 앞선 메시지는 id 순서에 맞는 자리에 넣는다', () => {
    const data = createPages([createMessage({ id: 11 }), createMessage({ id: 9 })])

    const next = addMessage(data, createMessage({ id: 10 }))

    expect(next.pages.map(page => page.map(message => message.id))).toEqual([[11, 10, 9]])
  })

  it('아직 메시지가 없는 대화에도 넣는다', () => {
    const next = addMessage(createPages([]), createMessage({ id: 1 }))

    expect(next.pages).toEqual([[createMessage({ id: 1 })]])
  })
})

describe('markSentMessagesRead', () => {
  it('상대가 보낸 메시지와 이미 읽힌 메시지는 두고, 내가 보낸 안 읽힌 메시지에만 읽은 시각을 넣는다', () => {
    const data = createPages(
      [createMessage({ id: 4, senderId: 1 }), createMessage({ id: 3, senderId: 2 })],
      [createMessage({ id: 2, senderId: 1, readAt: '2026-10-04T00:30:00.000Z' }), createMessage({ id: 1, senderId: 1 })]
    )

    const next = markSentMessagesRead(data, { partnerUserId: 2, readAt: '2026-10-04T01:00:00.000Z' })

    expect(next.pages.map(page => page.map(message => message.readAt))).toEqual([
      ['2026-10-04T01:00:00.000Z', null],
      ['2026-10-04T00:30:00.000Z', '2026-10-04T01:00:00.000Z'],
    ])
  })
})
