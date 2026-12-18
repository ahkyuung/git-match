import { createValidationPipe } from '../common/validation.pipe'
import { InterestsDto } from './interests.dto'

const validate = (body: unknown): Promise<unknown> => createValidationPipe().transform(body, { type: 'body', metatype: InterestsDto })

describe('InterestsDto', () => {
  // 공백뿐인 값과 길이는 정규화한 뒤에 서비스가 판단하므로 여기서는 문자열이기만 하면 됨
  it.each([[[]], [['rust', '  ', '🎸']]])('names가 %j이면 통과시킨다', async names => {
    await expect(validate({ names })).resolves.toEqual({ names })
  })

  it.each([
    ['빠졌으면', {}],
    ['배열이 아니면', { names: 'rust' }],
    ['숫자가 있으면', { names: ['rust', 3] }],
    ['배열이 들어 있으면', { names: [['rust']] }],
    ['null이 있으면', { names: [null] }],
  ])('names가 %s names issue와 함께 거부한다', async (_label, body) => {
    await expect(validate(body)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      issues: expect.arrayContaining([expect.objectContaining({ path: 'names' })]),
    })
  })
})
