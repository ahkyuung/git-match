import type { ExecutionContext } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'

import { User } from '../database/entities/user.entity'
import { ActiveUserGuard } from './activeUser.guard'

const createContext = (userId: number): ExecutionContext =>
  ({ getType: () => 'http', switchToHttp: () => ({ getRequest: () => ({ user: { id: userId } }) }) }) as unknown as ExecutionContext

const createWsContext = (): ExecutionContext =>
  ({ getType: () => 'ws', switchToHttp: () => ({ getRequest: () => ({ handshake: {} }) }) }) as unknown as ExecutionContext

describe('ActiveUserGuard', () => {
  const userRepository = { findOne: jest.fn() }
  let guard: ActiveUserGuard

  beforeEach(async () => {
    userRepository.findOne.mockReset()
    const moduleRef = await Test.createTestingModule({
      providers: [ActiveUserGuard, { provide: getRepositoryToken(User), useValue: userRepository }],
    }).compile()
    guard = moduleRef.get(ActiveUserGuard)
  })

  it('active 사용자이면 통과시킨다', async () => {
    userRepository.findOne.mockResolvedValue({ id: 1, status: 'active' })

    await expect(guard.canActivate(createContext(1))).resolves.toBe(true)
  })

  it('온보딩 중인 사용자이면 ONBOARDING_REQUIRED를 던진다', async () => {
    userRepository.findOne.mockResolvedValue({ id: 1, status: 'onboarding' })

    await expect(guard.canActivate(createContext(1))).rejects.toMatchObject({ code: 'ONBOARDING_REQUIRED' })
  })

  it('토큰은 유효하지만 계정이 지워졌으면 UNAUTHORIZED를 던진다', async () => {
    userRepository.findOne.mockResolvedValue(null)

    await expect(guard.canActivate(createContext(1))).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })

  it('HTTP가 아닌 컨텍스트이면 사용자를 조회하지 않고 통과시킨다', async () => {
    await expect(guard.canActivate(createWsContext())).resolves.toBe(true)

    expect(userRepository.findOne).not.toHaveBeenCalled()
  })
})
