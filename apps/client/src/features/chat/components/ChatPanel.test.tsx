import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { delay, HttpResponse, http } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { IMessageResponse } from '@/lib/api/contract.interface'
import { MESSAGE_MAX } from '@/lib/domain.constant'
import { createFakeChatSocket } from '@/test/createFakeChatSocket'
import { createMessage } from '@/test/fixtures'
import { MATCH } from '@/test/matches.constant'
import { renderWithProviders } from '@/test/renderWithProviders'
import { server } from '@/test/server'

import { MESSAGE_COUNTER_MIN, MESSAGE_PAGE_SIZE } from '../chat.constant'
import ChatSocketProvider from '../socket/ChatSocketProvider'
import ChatPanel from './ChatPanel'

const createOwnMessage = (overrides: Partial<IMessageResponse> = {}) => createMessage({ id: 2, senderId: 1, content: '반갑습니다', ...overrides })

const renderPanel = () => {
  const fake = createFakeChatSocket()
  const onRead = vi.fn()
  const onClosed = vi.fn()
  const result = renderWithProviders(
    <ChatSocketProvider>
      <ChatPanel matchId={MATCH.id} partner={MATCH.partner} onRead={onRead} onClosed={onClosed} />
    </ChatSocketProvider>,
    { chatSocket: fake.socket }
  )

  return { ...result, fake, onRead, onClosed }
}

const respondChat = (messages: IMessageResponse[] = []) => {
  const calls = { readCount: 0 }
  server.use(
    http.get('/api/matches/5/messages', () => HttpResponse.json(messages)),
    http.post('/api/matches/5/read', () => {
      calls.readCount += 1
      return new HttpResponse(null, { status: 204 })
    })
  )

  return calls
}

const respondSent = (id = 10) => {
  const calls: { bodies: unknown[] } = { bodies: [] }
  server.use(
    http.post('/api/matches/5/messages', async ({ request }) => {
      const body = await request.json()
      calls.bodies.push(body)
      // 가짜 서버가 받은 본문으로 응답을 만들 뿐이라 계약 검증은 하지 않음
      const { content } = body as { content: string }
      return HttpResponse.json(createOwnMessage({ id, content }), { status: 201 })
    })
  )

  return calls
}

const createFullPage = () =>
  Array.from({ length: MESSAGE_PAGE_SIZE }, (_, index) => createMessage({ id: 100 - index, content: `메시지 ${100 - index}` }))

const respondServerError = () => HttpResponse.json({ statusCode: 500, code: 'INTERNAL', message: '서버 오류입니다' }, { status: 500 })

const getMessageItems = () => within(screen.getByRole('list', { name: '대화 내용' })).getAllByRole('listitem')

// 캐시 변경은 한 박자 늦게 화면에 반영되므로, 뒤이어 보낸 메시지가 보이면 그 앞의 알림도 모두 처리된 것임.
// 읽음 처리를 일으키지 않도록 내가 보낸 메시지를 씀
const receiveAndWaitFor = async (fake: ReturnType<typeof createFakeChatSocket>, content: string) => {
  fake.receive('message:new', createOwnMessage({ id: 999, content }))
  await screen.findByText(content)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ChatPanel', () => {
  it('최근 메시지를 오래된 순으로 보여주고 내 메시지와 상대 메시지를 구분한다', async () => {
    respondChat([createOwnMessage(), createMessage({ id: 1, content: '안녕하세요' })])
    renderPanel()

    await screen.findByText('안녕하세요')

    const [first, second] = getMessageItems()
    expect(first).toHaveTextContent('이코딩')
    expect(first).toHaveTextContent('안녕하세요')
    expect(second).toHaveTextContent('나')
    expect(second).toHaveTextContent('반갑습니다')
    expect(screen.queryByRole('button', { name: '이전 메시지 더 보기' })).not.toBeInTheDocument()
  })

  it('메시지를 불러오면 읽음 처리를 요청하고 끝나면 알린다', async () => {
    const calls = respondChat([createMessage()])
    const { onRead } = renderPanel()

    await waitFor(() => expect(onRead).toHaveBeenCalledTimes(1))

    expect(calls.readCount).toBe(1)
  })

  it('메시지가 없으면 안내를 보여준다', async () => {
    respondChat([])
    renderPanel()

    expect(await screen.findByText('아직 대화가 없습니다. 먼저 인사를 건네 보세요.')).toBeInTheDocument()
  })

  it('메시지를 불러오지 못하면 오류를 보여준다', async () => {
    server.use(http.get('/api/matches/5/messages', respondServerError))
    renderPanel()

    expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류입니다')
    expect(screen.queryByRole('textbox', { name: '메시지 입력' })).not.toBeInTheDocument()
  })

  it('이전 메시지 더 보기를 누르면 가장 오래된 메시지보다 앞선 메시지를 위에 붙인다', async () => {
    const latest = createFullPage()
    const oldestId = 100 - (MESSAGE_PAGE_SIZE - 1)
    const queries: string[] = []
    respondChat()
    server.use(
      http.get('/api/matches/5/messages', ({ request }) => {
        const { searchParams } = new URL(request.url)
        queries.push(searchParams.toString())
        return HttpResponse.json(searchParams.has('beforeId') ? [createMessage({ id: 3, content: '더 오래된 메시지' })] : latest)
      })
    )
    const { user } = renderPanel()

    await user.click(await screen.findByRole('button', { name: '이전 메시지 더 보기' }))

    expect(await screen.findByText('더 오래된 메시지')).toBeInTheDocument()
    const items = getMessageItems()
    expect(items).toHaveLength(MESSAGE_PAGE_SIZE + 1)
    expect(items[0]).toHaveTextContent('더 오래된 메시지')
    expect(items[1]).toHaveTextContent(`메시지 ${oldestId}`)
    expect(queries).toEqual([`limit=${MESSAGE_PAGE_SIZE}`, `limit=${MESSAGE_PAGE_SIZE}&beforeId=${oldestId}`])
    expect(screen.queryByRole('button', { name: '이전 메시지 더 보기' })).not.toBeInTheDocument()
  })

  it('Enter를 누르면 메시지를 보내고 입력란을 비우며, 같은 메시지가 소켓으로 다시 와도 한 번만 보여준다', async () => {
    respondChat()
    const calls = respondSent(10)
    const { user, fake } = renderPanel()
    const input = await screen.findByRole('textbox', { name: '메시지 입력' })

    await user.type(input, '반가워요{Enter}')

    expect(await screen.findByText('반가워요')).toBeInTheDocument()
    expect(calls.bodies).toEqual([{ content: '반가워요' }])
    expect(input).toHaveValue('')

    fake.receive('message:new', createOwnMessage({ id: 10, content: '반가워요' }))
    await receiveAndWaitFor(fake, '저도요')

    expect(screen.getAllByText('반가워요')).toHaveLength(1)
  })

  it('소켓으로 먼저 도착한 내 메시지도 전송 응답과 겹치지 않게 한 번만 보여준다', async () => {
    respondChat()
    const { user, fake } = renderPanel()
    server.use(
      http.post('/api/matches/5/messages', () => {
        fake.receive('message:new', createOwnMessage({ id: 10, content: '반가워요' }))
        return HttpResponse.json(createOwnMessage({ id: 10, content: '반가워요' }), { status: 201 })
      })
    )
    const input = await screen.findByRole('textbox', { name: '메시지 입력' })

    await user.type(input, '반가워요{Enter}')

    await waitFor(() => expect(input).toHaveValue(''))
    await receiveAndWaitFor(fake, '저도요')
    expect(screen.getAllByText('반가워요')).toHaveLength(1)
  })

  it('보내기 버튼을 누르면 앞뒤 공백을 뺀 내용을 보낸다', async () => {
    respondChat()
    const calls = respondSent()
    const { user } = renderPanel()

    await user.type(await screen.findByRole('textbox', { name: '메시지 입력' }), '  반가워요  ')
    await user.click(screen.getByRole('button', { name: '보내기' }))

    expect(await screen.findByText('반가워요')).toBeInTheDocument()
    expect(calls.bodies).toEqual([{ content: '반가워요' }])
  })

  it('한글을 조합하는 중에 누른 Enter로는 보내지 않는다', async () => {
    respondChat()
    const { user, fake } = renderPanel()
    const input = await screen.findByRole('textbox', { name: '메시지 입력' })
    await user.type(input, '반가워')
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    // user-event는 조합 중인 키 입력을 만들지 못함
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
    await receiveAndWaitFor(fake, '저도요')

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(input).toHaveValue('반가워')
  })

  it('Shift+Enter는 보내지 않고 줄을 바꾼다', async () => {
    respondChat()
    const calls = respondSent()
    const { user } = renderPanel()
    const input = await screen.findByRole('textbox', { name: '메시지 입력' })

    await user.type(input, '첫 줄{Shift>}{Enter}{/Shift}둘째 줄')

    expect(input).toHaveValue('첫 줄\n둘째 줄')
    expect(calls.bodies).toEqual([])
  })

  it.each([
    ['빈 내용', ''],
    ['공백뿐인 내용', '   '],
  ])('%s은 보내지 않고 안내를 보여준다', async (_name, text) => {
    respondChat()
    const calls = respondSent()
    const { user } = renderPanel()
    const input = await screen.findByRole('textbox', { name: '메시지 입력' })

    await user.type(input, `${text}{Enter}`)

    expect(await screen.findByText('메시지를 입력해 주세요')).toBeInTheDocument()
    expect(calls.bodies).toEqual([])
  })

  it('한도에 가까워지면 글자 수를 보여주고 한도까지는 보낸다', async () => {
    respondChat()
    const calls = respondSent()
    const { user } = renderPanel()
    const input = await screen.findByRole('textbox', { name: '메시지 입력' })
    expect(screen.queryByText(`0 / ${MESSAGE_MAX}`)).not.toBeInTheDocument()
    await user.click(input)

    await user.paste('가'.repeat(MESSAGE_COUNTER_MIN))
    expect(screen.getByText(`${MESSAGE_COUNTER_MIN} / ${MESSAGE_MAX}`)).toBeInTheDocument()
    await user.paste('가'.repeat(MESSAGE_MAX - MESSAGE_COUNTER_MIN))
    await user.keyboard('{Enter}')

    await waitFor(() => expect(input).toHaveValue(''))
    expect(calls.bodies).toEqual([{ content: '가'.repeat(MESSAGE_MAX) }])
  })

  it('한도를 넘으면 보내지 않고 안내를 보여준다', async () => {
    respondChat()
    const calls = respondSent()
    const { user } = renderPanel()
    const input = await screen.findByRole('textbox', { name: '메시지 입력' })
    await user.click(input)

    await user.paste('가'.repeat(MESSAGE_MAX + 1))
    await user.keyboard('{Enter}')

    expect(await screen.findByText(`메시지는 ${MESSAGE_MAX}자 이하여야 합니다`)).toBeInTheDocument()
    expect(screen.getByText(`${MESSAGE_MAX + 1} / ${MESSAGE_MAX}`)).toBeInTheDocument()
    expect(calls.bodies).toEqual([])
  })

  it('보내는 동안에는 보내기 버튼을 누를 수 없고 Enter로도 다시 보내지 않는다', async () => {
    respondChat()
    let sendCount = 0
    server.use(
      http.post('/api/matches/5/messages', async () => {
        sendCount += 1
        await delay('infinite')
        return HttpResponse.json(createOwnMessage())
      })
    )
    const { user } = renderPanel()
    const input = await screen.findByRole('textbox', { name: '메시지 입력' })

    await user.type(input, '반가워요{Enter}')

    expect(await screen.findByRole('button', { name: '보내기' })).toBeDisabled()
    await waitFor(() => expect(sendCount).toBe(1))
    await user.type(input, '{Enter}')
    expect(input).toHaveValue('반가워요')
    expect(sendCount).toBe(1)
  })

  it('전송에 실패하면 입력한 내용을 그대로 두고 오류를 보여준다', async () => {
    respondChat()
    server.use(http.post('/api/matches/5/messages', respondServerError))
    const { user } = renderPanel()
    const input = await screen.findByRole('textbox', { name: '메시지 입력' })

    await user.type(input, '반가워요{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류입니다')
    expect(input).toHaveValue('반가워요')
    expect(screen.getByRole('button', { name: '보내기' })).toBeEnabled()
  })

  it('이 매칭의 새 메시지가 오면 목록 끝에 붙이고 읽음 처리를 다시 요청한다', async () => {
    const calls = respondChat([createMessage({ id: 1, content: '안녕하세요' })])
    const { fake, onRead } = renderPanel()
    await waitFor(() => expect(onRead).toHaveBeenCalledTimes(1))

    fake.receive('message:new', createMessage({ id: 2, content: '주말에 뭐 하세요?' }))

    expect(await screen.findByText('주말에 뭐 하세요?')).toBeInTheDocument()
    expect(getMessageItems().at(-1)).toHaveTextContent('주말에 뭐 하세요?')
    await waitFor(() => expect(onRead).toHaveBeenCalledTimes(2))
    expect(calls.readCount).toBe(2)
  })

  it('내가 보낸 메시지가 소켓으로 오면 읽음 처리를 요청하지 않는다', async () => {
    respondChat([createMessage({ id: 1, content: '안녕하세요' })])
    const { fake, onRead } = renderPanel()
    await waitFor(() => expect(onRead).toHaveBeenCalledTimes(1))
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    fake.receive('message:new', createOwnMessage({ id: 2, content: '반가워요' }))

    expect(await screen.findByText('반가워요')).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('다른 매칭의 새 메시지는 보여주지도 읽음 처리하지도 않는다', async () => {
    respondChat([createMessage({ id: 1, content: '안녕하세요' })])
    const { fake, onRead } = renderPanel()
    await waitFor(() => expect(onRead).toHaveBeenCalledTimes(1))
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    fake.receive('message:new', createMessage({ id: 2, matchId: 6, content: '다른 방의 메시지' }))
    await receiveAndWaitFor(fake, '이 방의 메시지')

    expect(screen.queryByText('다른 방의 메시지')).not.toBeInTheDocument()
    expect(getMessageItems()).toHaveLength(2)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('상대가 읽었다는 알림이 오면 내 메시지에 읽음을 표시한다', async () => {
    respondChat([createOwnMessage(), createMessage({ id: 1, content: '안녕하세요' })])
    const { fake } = renderPanel()
    await screen.findByText('반갑습니다')
    expect(screen.queryByText('읽음')).not.toBeInTheDocument()

    fake.receive('message:read', { matchId: 6, readAt: '2026-10-04T01:00:00.000Z' })
    await receiveAndWaitFor(fake, '이 방의 메시지')
    expect(screen.queryByText('읽음')).not.toBeInTheDocument()
    fake.receive('message:read', { matchId: 5, readAt: '2026-10-04T01:00:00.000Z' })

    await waitFor(() => expect(getMessageItems()[1]).toHaveTextContent('읽음'))
    expect(getMessageItems()[0]).not.toHaveTextContent('읽음')
  })

  it('이 매칭이 닫혔다는 알림이 올 때만 닫힘을 알린다', async () => {
    respondChat()
    const { fake, onClosed } = renderPanel()
    await screen.findByRole('textbox', { name: '메시지 입력' })

    fake.receive('match:closed', { matchId: 6 })
    expect(onClosed).not.toHaveBeenCalled()
    fake.receive('match:closed', { matchId: 5 })

    expect(onClosed).toHaveBeenCalledTimes(1)
  })
})
