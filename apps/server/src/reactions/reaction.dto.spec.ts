import { METADATA } from '../../test/constants/reactions.constant'
import { createValidationPipe } from '../common/validation.pipe'

describe('ReactionDto', () => {
  const pipe = createValidationPipe()

  it.each(['like', 'pass'])('type이 %s이면 통과한다', async type => {
    await expect(pipe.transform({ type }, METADATA)).resolves.toEqual({ type })
  })

  it.each([
    ['모르는 값', { type: 'superlike' }],
    ['대문자', { type: 'LIKE' }],
    ['숫자', { type: 1 }],
    ['빈 본문', {}],
  ])('type이 %s이면 INVALID_INPUT과 type 필드 오류를 준다', async (_label, body) => {
    await expect(pipe.transform(body, METADATA)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      issues: [{ path: 'type', message: '반응은 like 또는 pass 중 하나여야 합니다' }],
    })
  })

  it('정해지지 않은 필드가 있으면 INVALID_INPUT을 준다', async () => {
    await expect(pipe.transform({ type: 'like', matchId: 1 }, METADATA)).rejects.toMatchObject({ code: 'INVALID_INPUT' })
  })
})
