import type { ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { ThrottlerStorage } from '@nestjs/throttler'

import { AppThrottlerGuard } from './appThrottler.guard'

describe('AppThrottlerGuard', () => {
  const storage = { increment: jest.fn() }
  // 부분 목이라 타입을 맞춰 줌
  const guard = new AppThrottlerGuard(
    { throttlers: [{ name: 'global', limit: 1, ttl: 1000 }] },
    storage as unknown as ThrottlerStorage,
    new Reflector()
  )

  it('HTTP가 아닌 컨텍스트는 저장소를 건드리지 않고 통과시킨다', async () => {
    const context = { getType: () => 'ws' } as unknown as ExecutionContext

    await expect(guard.canActivate(context)).resolves.toBe(true)
    expect(storage.increment).not.toHaveBeenCalled()
  })
})
