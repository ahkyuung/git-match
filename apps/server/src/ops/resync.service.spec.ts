import { Logger } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'

import { SYNC_USER_ID_BASE } from '../../test/constants/ops.constant'
import { ApiException } from '../common/api.exception'
import { User } from '../database/entities/user.entity'
import { GithubSyncService } from '../github/githubSync.service'
import { ResyncService } from './resync.service'

describe('ResyncService', () => {
  const userRepository = { find: jest.fn() }
  const syncService = { syncUser: jest.fn() }
  let service: ResyncService
  let warn: jest.SpyInstance

  const activeUsers = (...offsets: number[]) => offsets.map(offset => ({ id: SYNC_USER_ID_BASE + offset }))

  beforeEach(async () => {
    jest.resetAllMocks()
    syncService.syncUser.mockResolvedValue(new Date())
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation()
    const moduleRef = await Test.createTestingModule({
      providers: [
        ResyncService,
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: GithubSyncService, useValue: syncService },
      ],
    }).compile()
    service = moduleRef.get(ResyncService)
  })

  afterEach(() => {
    warn.mockRestore()
  })

  it('active 사용자만 id 순서로 조회한다', async () => {
    userRepository.find.mockResolvedValue([])

    await service.resyncActiveUsers()

    expect(userRepository.find).toHaveBeenCalledWith({ where: { status: 'active' }, select: { id: true }, order: { id: 'ASC' } })
  })

  it('조회된 순서대로 한 명씩 동기화한다', async () => {
    userRepository.find.mockResolvedValue(activeUsers(1, 2, 3))
    const order: string[] = []
    syncService.syncUser.mockImplementation(async (id: number) => {
      order.push(`start:${id}`)
      await Promise.resolve()
      order.push(`end:${id}`)
      return new Date()
    })

    const result = await service.resyncActiveUsers()

    expect(order).toEqual([1, 2, 3].flatMap(offset => [`start:${SYNC_USER_ID_BASE + offset}`, `end:${SYNC_USER_ID_BASE + offset}`]))
    expect(result).toEqual({ succeeded: 3, failed: 0 })
  })

  it('한 사용자가 어떤 오류로 실패해도 나머지는 계속 동기화하고 실패 수를 센다', async () => {
    userRepository.find.mockResolvedValue(activeUsers(1, 2, 3))
    syncService.syncUser
      .mockRejectedValueOnce(new ApiException('GITHUB_UNAVAILABLE', 'GitHub 장애'))
      .mockRejectedValueOnce(new Error('gho_secret-token 포함 문구'))
      .mockResolvedValueOnce(new Date())

    const result = await service.resyncActiveUsers()

    expect(syncService.syncUser).toHaveBeenCalledTimes(3)
    expect(result).toEqual({ succeeded: 1, failed: 2 })
  })

  it('실패 로그에는 사용자 id와 오류 종류만 남기고 오류 문구는 남기지 않는다', async () => {
    userRepository.find.mockResolvedValue(activeUsers(1, 2))
    syncService.syncUser
      .mockRejectedValueOnce(new ApiException('GITHUB_REAUTH_REQUIRED', 'gho_secret-token'))
      .mockRejectedValueOnce(new TypeError('gho_secret-token'))

    await service.resyncActiveUsers()

    const logged = warn.mock.calls.map(call => String(call[0]))
    expect(logged).toHaveLength(2)
    expect(logged[0]).toContain(String(SYNC_USER_ID_BASE + 1))
    expect(logged[0]).toContain('GITHUB_REAUTH_REQUIRED')
    expect(logged[1]).toContain('TypeError')
    expect(logged.join('')).not.toContain('gho_secret-token')
  })

  it('이미 실행 중이면 겹쳐 실행하지 않고 끝난 뒤에는 다시 실행할 수 있다', async () => {
    userRepository.find.mockResolvedValue(activeUsers(1))
    let release: () => void = () => undefined
    syncService.syncUser.mockImplementationOnce(
      () =>
        new Promise<Date>(resolve => {
          release = () => resolve(new Date())
        })
    )

    const first = service.resyncActiveUsers()
    await new Promise(resolve => setImmediate(resolve))
    const second = await service.resyncActiveUsers()
    release()
    await first
    const third = await service.resyncActiveUsers()

    expect(second).toBeNull()
    expect(userRepository.find).toHaveBeenCalledTimes(2)
    expect(third).toEqual({ succeeded: 1, failed: 0 })
  })

  it('목록 조회가 실패해도 실행 중 표시가 풀려 다음 실행이 가능하다', async () => {
    userRepository.find.mockRejectedValueOnce(new Error('db down')).mockResolvedValueOnce([])

    await expect(service.resyncActiveUsers()).rejects.toThrow('db down')
    await expect(service.resyncActiveUsers()).resolves.toEqual({ succeeded: 0, failed: 0 })
  })

  it('크론 진입점은 오류를 밖으로 던지지 않는다', async () => {
    userRepository.find.mockRejectedValue(new Error('db down'))
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation()

    await expect(service.handleCron()).resolves.toBeUndefined()
    error.mockRestore()
  })
})
