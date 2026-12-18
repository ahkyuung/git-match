import { createValidationPipe } from '../common/validation.pipe'
import { CardFeedQueryDto } from './cardFeedQuery.dto'

const parseQuery = (query: Record<string, string>): Promise<CardFeedQueryDto> =>
  createValidationPipe().transform(query, { type: 'query', metatype: CardFeedQueryDto })

describe('CardFeedQueryDto', () => {
  it('limit이 없으면 10이다', async () => {
    const query = await parseQuery({})

    expect(query.limit).toBe(10)
  })

  it.each([
    ['1', 1],
    ['10', 10],
    ['20', 20],
  ])('limit이 %s이면 숫자 %i로 받는다', async (limit, expectedLimit) => {
    const query = await parseQuery({ limit })

    expect(query.limit).toBe(expectedLimit)
  })

  it.each([['0'], ['21'], ['-1'], ['1.5'], ['abc'], [''], ['1e1x']])('limit이 "%s"이면 INVALID_INPUT이고 issue path는 limit이다', async limit => {
    await expect(parseQuery({ limit })).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      issues: expect.arrayContaining([expect.objectContaining({ path: 'limit' })]),
    })
  })

  it('모르는 쿼리 값이 있으면 INVALID_INPUT이다', async () => {
    await expect(parseQuery({ limit: '5', offset: '3' })).rejects.toMatchObject({ code: 'INVALID_INPUT' })
  })
})
