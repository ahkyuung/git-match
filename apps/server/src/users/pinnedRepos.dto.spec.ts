import { createValidationPipe } from '../common/validation.pipe'
import { PinnedReposDto } from './pinnedRepos.dto'

const validate = (body: unknown): Promise<unknown> => createValidationPipe().transform(body, { type: 'body', metatype: PinnedReposDto })

describe('PinnedReposDto', () => {
  it.each([[[]], [[3, 1, 2]]])('repoIds가 %j이면 통과시킨다', async repoIds => {
    await expect(validate({ repoIds })).resolves.toEqual({ repoIds })
  })

  it.each([
    ['빠졌으면', {}],
    ['배열이 아니면', { repoIds: 3 }],
    ['문자열 id가 있으면', { repoIds: ['3'] }],
    ['소수 id가 있으면', { repoIds: [1.5] }],
    ['0 이하 id가 있으면', { repoIds: [0] }],
    ['null이 있으면', { repoIds: [null] }],
  ])('repoIds가 %s repoIds issue와 함께 거부한다', async (_label, body) => {
    await expect(validate(body)).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      issues: expect.arrayContaining([expect.objectContaining({ path: 'repoIds' })]),
    })
  })
})
