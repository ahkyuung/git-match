import { Test } from '@nestjs/testing'

import { Clock } from './clock'

describe('Clock', () => {
  it('now를 부르면 현재 시각의 Date를 돌려준다', async () => {
    const moduleRef = await Test.createTestingModule({ providers: [Clock] }).compile()
    const clock = moduleRef.get(Clock)
    const before = Date.now()

    const now = clock.now()

    expect(now).toBeInstanceOf(Date)
    expect(now.getTime()).toBeGreaterThanOrEqual(before)
  })
})
