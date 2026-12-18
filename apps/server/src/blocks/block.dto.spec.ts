import { BLOCK_METADATA } from '../../test/constants/blocks.constant'
import { createValidationPipe } from '../common/validation.pipe'

describe('BlockDto', () => {
  const pipe = createValidationPipe()

  it('userId가 양의 정수이면 통과한다', async () => {
    await expect(pipe.transform({ userId: 3 }, BLOCK_METADATA)).resolves.toEqual({ userId: 3 })
  })

  it.each([
    ['빠졌으면', {}],
    ['문자열이면', { userId: '3' }],
    ['소수이면', { userId: 1.5 }],
    ['0이면', { userId: 0 }],
    ['음수이면', { userId: -1 }],
    ['null이면', { userId: null }],
  ])('userId가 %s INVALID_INPUT과 userId 필드 오류를 준다', async (_label, body) => {
    await expect(pipe.transform(body, BLOCK_METADATA)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      issues: expect.arrayContaining([{ path: 'userId', message: '차단할 사용자 id가 올바르지 않습니다' }]),
    })
  })

  it('정해지지 않은 필드가 있으면 INVALID_INPUT을 준다', async () => {
    await expect(pipe.transform({ userId: 3, reason: 'spam' }, BLOCK_METADATA)).rejects.toMatchObject({ code: 'INVALID_INPUT' })
  })
})
