import { createValidationPipe } from '../common/validation.pipe'
import { MESSAGE_LIST_LIMIT_DEFAULT, MESSAGE_LIST_LIMIT_MAX, MESSAGE_LIST_LIMIT_MIN } from './chat.constant'
import { MessageListQueryDto } from './messageListQuery.dto'

const parseQuery = (query: Record<string, string>): Promise<MessageListQueryDto> =>
  createValidationPipe().transform(query, { type: 'query', metatype: MessageListQueryDto })

describe('MessageListQueryDto', () => {
  it('아무 값도 없으면 limit은 기본값이고 beforeId는 없다', async () => {
    const query = await parseQuery({})

    expect(query.limit).toBe(MESSAGE_LIST_LIMIT_DEFAULT)
    expect(query.beforeId).toBeUndefined()
  })

  it.each([[MESSAGE_LIST_LIMIT_MIN], [MESSAGE_LIST_LIMIT_DEFAULT], [MESSAGE_LIST_LIMIT_MAX]])('limit이 %i이면 숫자로 받는다', async limit => {
    const query = await parseQuery({ limit: String(limit) })

    expect(query.limit).toBe(limit)
  })

  it.each([[String(MESSAGE_LIST_LIMIT_MIN - 1)], [String(MESSAGE_LIST_LIMIT_MAX + 1)], ['-1'], ['1.5'], ['abc'], [''], ['1e1x']])(
    'limit이 "%s"이면 INVALID_INPUT이고 issue path는 limit이다',
    async limit => {
      await expect(parseQuery({ limit })).rejects.toMatchObject({
        code: 'INVALID_INPUT',
        issues: expect.arrayContaining([expect.objectContaining({ path: 'limit' })]),
      })
    }
  )

  it.each([
    ['1', 1],
    ['4294967295', 4294967295],
  ])('beforeId가 %s이면 숫자 %i로 받는다', async (beforeId, expected) => {
    const query = await parseQuery({ beforeId })

    expect(query.beforeId).toBe(expected)
  })

  it.each([['0'], ['-3'], ['2.5'], ['abc'], [''], ['Infinity'], ['1e400']])(
    'beforeId가 "%s"이면 INVALID_INPUT이고 issue path는 beforeId다',
    async beforeId => {
      await expect(parseQuery({ beforeId })).rejects.toMatchObject({
        code: 'INVALID_INPUT',
        issues: expect.arrayContaining([expect.objectContaining({ path: 'beforeId' })]),
      })
    }
  )

  it('모르는 쿼리 값이 있으면 INVALID_INPUT이다', async () => {
    await expect(parseQuery({ afterId: '3' })).rejects.toMatchObject({ code: 'INVALID_INPUT' })
  })
})
