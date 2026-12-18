import { createValidationPipe } from '../common/validation.pipe'
import { SendMessageDto, SendMessageEventDto } from './sendMessage.dto'

const parseBody = (body: unknown): Promise<SendMessageDto> => createValidationPipe().transform(body, { type: 'body', metatype: SendMessageDto })

const parseEvent = (payload: unknown): Promise<SendMessageEventDto> =>
  createValidationPipe().transform(payload, { type: 'body', metatype: SendMessageEventDto })

describe('SendMessageDto', () => {
  it.each([['안녕하세요'], [''], ['  앞뒤 공백  ']])('content가 문자열 "%s"이면 그대로 받는다', async content => {
    const body = await parseBody({ content })

    expect(body.content).toBe(content)
  })

  it.each([[{}], [{ content: 1 }], [{ content: null }], [{ content: ['안녕'] }], [{ content: { text: '안녕' } }], [{ content: true }]])(
    '본문이 %j이면 INVALID_INPUT이고 issue path는 content다',
    async body => {
      await expect(parseBody(body)).rejects.toMatchObject({
        code: 'INVALID_INPUT',
        issues: expect.arrayContaining([expect.objectContaining({ path: 'content' })]),
      })
    }
  )

  it('모르는 필드가 있으면 INVALID_INPUT이다', async () => {
    await expect(parseBody({ content: '안녕', senderId: 1 })).rejects.toMatchObject({ code: 'INVALID_INPUT' })
  })
})

describe('SendMessageEventDto', () => {
  it('matchId가 양의 정수이고 content가 문자열이면 그대로 받는다', async () => {
    const payload = await parseEvent({ matchId: 5, content: '안녕하세요' })

    expect(payload).toMatchObject({ matchId: 5, content: '안녕하세요' })
  })

  it.each([
    [undefined],
    [null],
    ['안녕하세요'],
    [42],
    [true],
    [[]],
    [[{ matchId: 5, content: '안녕' }]],
    [{}],
    [{ matchId: 5 }],
    [{ content: '안녕' }],
    [{ matchId: '5', content: '안녕' }],
    [{ matchId: 5.5, content: '안녕' }],
    [{ matchId: 0, content: '안녕' }],
    [{ matchId: -1, content: '안녕' }],
    [{ matchId: null, content: '안녕' }],
    [{ matchId: Number.NaN, content: '안녕' }],
    [{ matchId: 5, content: 7 }],
    [{ matchId: 5, content: null }],
    [{ matchId: 5, content: ['안녕'] }],
    [{ matchId: 5, content: '안녕', senderId: 1 }],
    [Buffer.from('안녕')],
  ])('payload가 %j이면 INVALID_INPUT이다', async payload => {
    await expect(parseEvent(payload)).rejects.toMatchObject({ code: 'INVALID_INPUT' })
  })
})
