import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { DataSource } from 'typeorm'

import { NOW, USER_ID } from '../../test/constants/github.constant'
import { Clock } from '../common/clock'
import { TokenCipher } from '../common/tokenCipher'
import { GithubRepo } from '../database/entities/githubRepo.entity'
import { User } from '../database/entities/user.entity'
import { UserLanguage } from '../database/entities/userLanguage.entity'
import { MANUAL_SYNC_INTERVAL_MS } from './github.constant'
import { GithubUnauthorizedError, GithubUnavailableError } from './github.error'
import type { IGithubRepoData } from './github.interface'
import { GithubApiClient } from './githubApi.client'
import { GithubSyncService } from './githubSync.service'

const createRepoData = (overrides: Partial<IGithubRepoData> = {}): IGithubRepoData => ({
  githubRepoId: '100',
  name: 'hello-world',
  description: '첫 레포',
  url: 'https://github.com/octocat/hello-world',
  primaryLanguage: 'TypeScript',
  stars: 3,
  pushedAt: new Date('2026-09-17T09:30:00.000Z'),
  languages: [{ name: 'TypeScript', bytes: 750 }],
  ...overrides,
})

describe('GithubSyncService', () => {
  const userRepository = { findOne: jest.fn(), update: jest.fn() }
  const manager = { findOne: jest.fn(), find: jest.fn(), save: jest.fn(), delete: jest.fn(), insert: jest.fn(), update: jest.fn() }
  const dataSource = { transaction: jest.fn() }
  const githubApiClient = { fetchOwnedPublicRepos: jest.fn() }
  const tokenCipher = { decrypt: jest.fn() }
  const clock = { now: jest.fn() }
  let service: GithubSyncService

  const mockExistingRows = ({ repos = [], languages = [] }: { repos?: object[]; languages?: object[] }): void => {
    manager.find.mockImplementation((entity: unknown) => Promise.resolve(entity === UserLanguage ? languages : repos))
  }

  beforeEach(async () => {
    jest.resetAllMocks()
    userRepository.findOne.mockResolvedValue({ id: USER_ID, githubTokenEncrypted: 'encrypted-token', lastSyncedAt: null })
    tokenCipher.decrypt.mockReturnValue('gho_token')
    githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([])
    clock.now.mockReturnValue(NOW)
    dataSource.transaction.mockImplementation((run: (entityManager: typeof manager) => Promise<unknown>) => run(manager))
    manager.findOne.mockResolvedValue({ id: USER_ID })
    mockExistingRows({})

    const moduleRef = await Test.createTestingModule({
      providers: [
        GithubSyncService,
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: DataSource, useValue: dataSource },
        { provide: GithubApiClient, useValue: githubApiClient },
        { provide: TokenCipher, useValue: tokenCipher },
        { provide: Clock, useValue: clock },
      ],
    }).compile()
    moduleRef.useLogger(false)
    service = moduleRef.get(GithubSyncService)
  })

  describe('syncUser', () => {
    it('저장된 토큰을 복호화해 GitHub 조회에 쓴다', async () => {
      await service.syncUser(USER_ID)

      expect(userRepository.findOne).toHaveBeenCalledWith({ where: { id: USER_ID }, select: { id: true, githubTokenEncrypted: true } })
      expect(tokenCipher.decrypt).toHaveBeenCalledWith('encrypted-token')
      expect(githubApiClient.fetchOwnedPublicRepos).toHaveBeenCalledWith('gho_token')
    })

    it('처음 보는 레포이면 사용자 id를 붙여 새 행으로 저장한다', async () => {
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData()])

      await service.syncUser(USER_ID)

      expect(manager.save).toHaveBeenCalledWith(
        GithubRepo,
        [
          {
            userId: USER_ID,
            githubRepoId: '100',
            name: 'hello-world',
            description: '첫 레포',
            url: 'https://github.com/octocat/hello-world',
            primaryLanguage: 'TypeScript',
            stars: 3,
            pushedAt: new Date('2026-09-17T09:30:00.000Z'),
          },
        ],
        { reload: false }
      )
    })

    it('이미 있는 레포이면 그 행의 id로 갱신하고 isPinned·pinnedOrder는 건드리지 않는다', async () => {
      mockExistingRows({ repos: [{ id: 55, githubRepoId: '100' }] })
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData({ name: 'renamed', stars: 9 })])

      await service.syncUser(USER_ID)

      const [, rows] = manager.save.mock.calls[0] as [unknown, Record<string, unknown>[]]
      expect(rows).toEqual([expect.objectContaining({ id: 55, userId: USER_ID, githubRepoId: '100', name: 'renamed', stars: 9 })])
      expect(rows[0]).not.toHaveProperty('isPinned')
      expect(rows[0]).not.toHaveProperty('pinnedOrder')
    })

    it('GitHub에서 사라진 레포이면 그 행만 지운다', async () => {
      manager.find.mockResolvedValue([
        { id: 55, githubRepoId: '100' },
        { id: 56, githubRepoId: '200' },
        { id: 57, githubRepoId: '300' },
      ])
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData({ githubRepoId: '100' })])

      await service.syncUser(USER_ID)

      expect(manager.find).toHaveBeenCalledWith(GithubRepo, { where: { userId: USER_ID }, select: { id: true, githubRepoId: true } })
      expect(manager.delete).toHaveBeenCalledWith(GithubRepo, [56, 57])
    })

    it('사라진 레포가 없으면 레포를 지우지 않는다', async () => {
      mockExistingRows({ repos: [{ id: 55, githubRepoId: '100' }] })
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData({ githubRepoId: '100' })])

      await service.syncUser(USER_ID)

      expect(manager.delete).not.toHaveBeenCalledWith(GithubRepo, expect.anything())
    })

    it('언어 집계를 기존 행을 지운 뒤 문자열 바이트·비율로 다시 넣는다', async () => {
      mockExistingRows({ languages: [{ id: 91 }, { id: 92 }] })
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([
        createRepoData({ githubRepoId: '100', languages: [{ name: 'TypeScript', bytes: 2 }] }),
        createRepoData({ githubRepoId: '200', languages: [{ name: 'Go', bytes: 1 }] }),
      ])

      await service.syncUser(USER_ID)

      expect(manager.delete).toHaveBeenCalledWith(UserLanguage, [91, 92])
      expect(manager.insert).toHaveBeenCalledWith(UserLanguage, [
        { userId: USER_ID, name: 'TypeScript', bytes: '2', percentage: '66.67' },
        { userId: USER_ID, name: 'Go', bytes: '1', percentage: '33.33' },
      ])
      expect(manager.delete.mock.invocationCallOrder[0]).toBeLessThan(manager.insert.mock.invocationCallOrder[0]!)
    })

    it('레포가 0개이면 오류 없이 기존 레포와 언어를 모두 비우고 동기화 시각을 남긴다', async () => {
      mockExistingRows({ repos: [{ id: 55, githubRepoId: '100' }], languages: [{ id: 91 }] })
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([])

      await expect(service.syncUser(USER_ID)).resolves.toEqual(NOW)

      expect(manager.delete).toHaveBeenCalledWith(GithubRepo, [55])
      expect(manager.delete).toHaveBeenCalledWith(UserLanguage, [91])
      expect(manager.save).not.toHaveBeenCalled()
      expect(manager.insert).not.toHaveBeenCalled()
      expect(manager.update).toHaveBeenCalledWith(User, { id: USER_ID }, { lastSyncedAt: NOW })
    })

    it.each([
      ['언어가 0개', []],
      ['언어 바이트가 모두 0', [{ name: 'TypeScript', bytes: 0 }]],
    ])('레포는 있는데 %s이면 레포만 저장하고 언어 행은 넣지 않는다', async (_, languages) => {
      mockExistingRows({ languages: [{ id: 91 }] })
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData({ primaryLanguage: null, languages })])

      await expect(service.syncUser(USER_ID)).resolves.toEqual(NOW)

      expect(manager.save).toHaveBeenCalledTimes(1)
      expect(manager.delete).toHaveBeenCalledWith(UserLanguage, [91])
      expect(manager.insert).not.toHaveBeenCalled()
    })

    it('동기화 시각을 Clock의 현재 시각으로 저장하고 돌려준다', async () => {
      const syncedAt = await service.syncUser(USER_ID)

      expect(syncedAt).toEqual(NOW)
      expect(manager.update).toHaveBeenCalledWith(User, { id: USER_ID }, { lastSyncedAt: NOW })
    })

    it('같은 사용자의 동기화가 겹치지 않게 트랜잭션 안에서 사용자 행을 잠근다', async () => {
      await service.syncUser(USER_ID)

      expect(manager.findOne).toHaveBeenCalledWith(User, { where: { id: USER_ID }, select: { id: true }, lock: { mode: 'pessimistic_write' } })
      expect(manager.findOne.mock.invocationCallOrder[0]).toBeLessThan(manager.find.mock.invocationCallOrder[0]!)
    })

    it('컬럼 길이를 넘는 이름·설명·언어 이름은 잘라서 저장한다', async () => {
      const longLanguageName = 'L'.repeat(60)
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([
        createRepoData({
          name: 'n'.repeat(101),
          description: '설'.repeat(401),
          primaryLanguage: longLanguageName,
          languages: [{ name: longLanguageName, bytes: 10 }],
        }),
      ])

      await service.syncUser(USER_ID)

      const [, rows] = manager.save.mock.calls[0] as [unknown, Record<string, unknown>[]]
      expect(rows[0]).toMatchObject({ name: 'n'.repeat(100), description: '설'.repeat(400), primaryLanguage: 'L'.repeat(50) })
      expect(manager.insert).toHaveBeenCalledWith(UserLanguage, [expect.objectContaining({ name: 'L'.repeat(50), percentage: '100.00' })])
    })

    it('설명을 자를 때 이모지를 반으로 쪼개지 않는다', async () => {
      // 이모지는 UTF-16 두 칸이라 칸 수로 자르면 401번째 글자가 반쪽만 남음
      const description = `${'a'.repeat(399)}😀😀`
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData({ description })])

      await service.syncUser(USER_ID)

      const [, rows] = manager.save.mock.calls[0] as [unknown, Record<string, unknown>[]]
      expect(rows[0]?.description).toBe(`${'a'.repeat(399)}😀`)
    })

    it('사용자가 없으면 UNAUTHORIZED를 던진다', async () => {
      userRepository.findOne.mockResolvedValue(null)

      await expect(service.syncUser(USER_ID)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
      expect(githubApiClient.fetchOwnedPublicRepos).not.toHaveBeenCalled()
    })

    it('저장된 토큰이 없으면 GitHub를 부르지 않고 GITHUB_REAUTH_REQUIRED를 던진다', async () => {
      userRepository.findOne.mockResolvedValue({ id: USER_ID, githubTokenEncrypted: null })

      await expect(service.syncUser(USER_ID)).rejects.toMatchObject({ code: 'GITHUB_REAUTH_REQUIRED' })
      expect(githubApiClient.fetchOwnedPublicRepos).not.toHaveBeenCalled()
      expect(dataSource.transaction).not.toHaveBeenCalled()
    })

    it('토큰을 복호화하지 못하면 토큰은 그대로 두고 GITHUB_REAUTH_REQUIRED를 던진다', async () => {
      tokenCipher.decrypt.mockImplementation(() => {
        throw new Error('bad payload')
      })

      await expect(service.syncUser(USER_ID)).rejects.toMatchObject({ code: 'GITHUB_REAUTH_REQUIRED' })
      expect(userRepository.update).not.toHaveBeenCalled()
      expect(githubApiClient.fetchOwnedPublicRepos).not.toHaveBeenCalled()
    })

    it('GitHub가 토큰을 거부하면 저장된 토큰을 지우고 GITHUB_REAUTH_REQUIRED를 던진다', async () => {
      githubApiClient.fetchOwnedPublicRepos.mockRejectedValue(new GithubUnauthorizedError('401'))

      await expect(service.syncUser(USER_ID)).rejects.toMatchObject({ code: 'GITHUB_REAUTH_REQUIRED' })
      expect(userRepository.update).toHaveBeenCalledWith({ id: USER_ID }, { githubTokenEncrypted: null })
      expect(dataSource.transaction).not.toHaveBeenCalled()
    })

    it('GitHub 장애이면 토큰과 기존 데이터를 그대로 두고 GITHUB_UNAVAILABLE을 던진다', async () => {
      githubApiClient.fetchOwnedPublicRepos.mockRejectedValue(new GithubUnavailableError('503'))

      await expect(service.syncUser(USER_ID)).rejects.toMatchObject({ code: 'GITHUB_UNAVAILABLE' })
      expect(userRepository.update).not.toHaveBeenCalled()
      expect(dataSource.transaction).not.toHaveBeenCalled()
    })

    it('분류되지 않은 오류이면 그대로 던진다', async () => {
      const unexpected = new Error('boom')
      githubApiClient.fetchOwnedPublicRepos.mockRejectedValue(unexpected)

      await expect(service.syncUser(USER_ID)).rejects.toBe(unexpected)
    })

    it('GitHub 조회 사이에 계정이 지워졌으면 아무것도 쓰지 않고 UNAUTHORIZED를 던진다', async () => {
      manager.findOne.mockResolvedValue(null)
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData()])

      await expect(service.syncUser(USER_ID)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
      expect(manager.save).not.toHaveBeenCalled()
      expect(manager.delete).not.toHaveBeenCalled()
    })

    it('마지막 동기화가 방금이었어도 제한 없이 다시 동기화한다', async () => {
      userRepository.findOne.mockResolvedValue({ id: USER_ID, githubTokenEncrypted: 'encrypted-token', lastSyncedAt: NOW })

      await expect(service.syncUser(USER_ID)).resolves.toEqual(NOW)
    })
  })

  describe('syncManually', () => {
    const mockLastSyncedAt = (lastSyncedAt: Date | null): void => {
      userRepository.findOne.mockResolvedValue({ id: USER_ID, githubTokenEncrypted: 'encrypted-token', lastSyncedAt })
    }

    it('한 번도 동기화한 적이 없으면 동기화한다', async () => {
      mockLastSyncedAt(null)

      await expect(service.syncManually(USER_ID)).resolves.toEqual(NOW)
      expect(githubApiClient.fetchOwnedPublicRepos).toHaveBeenCalledTimes(1)
    })

    it.each([
      ['방금', 0],
      ['10분에서 1ms 모자란 때', MANUAL_SYNC_INTERVAL_MS - 1],
    ])('마지막 동기화가 %s이면 GitHub를 부르지 않고 RATE_LIMITED를 던진다', async (_, elapsedMs) => {
      mockLastSyncedAt(new Date(NOW.getTime() - elapsedMs))

      await expect(service.syncManually(USER_ID)).rejects.toMatchObject({ code: 'RATE_LIMITED' })
      expect(githubApiClient.fetchOwnedPublicRepos).not.toHaveBeenCalled()
    })

    it.each([
      ['정확히 10분 전', MANUAL_SYNC_INTERVAL_MS],
      ['10분보다 1ms 더 전', MANUAL_SYNC_INTERVAL_MS + 1],
    ])('마지막 동기화가 %s이면 동기화한다', async (_, elapsedMs) => {
      mockLastSyncedAt(new Date(NOW.getTime() - elapsedMs))

      await expect(service.syncManually(USER_ID)).resolves.toEqual(NOW)
      expect(githubApiClient.fetchOwnedPublicRepos).toHaveBeenCalledTimes(1)
    })

    it('제한 간격은 10분이다', () => {
      expect(MANUAL_SYNC_INTERVAL_MS).toBe(10 * 60 * 1000)
    })

    it('사용자가 없으면 UNAUTHORIZED를 던진다', async () => {
      userRepository.findOne.mockResolvedValue(null)

      await expect(service.syncManually(USER_ID)).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
    })

    it('같은 사용자의 수동 동기화가 아직 끝나지 않았으면 두 번째 요청은 RATE_LIMITED를 던진다', async () => {
      mockLastSyncedAt(null)

      const outcomes = await Promise.allSettled([service.syncManually(USER_ID), service.syncManually(USER_ID)])

      expect(outcomes).toEqual([
        { status: 'fulfilled', value: NOW },
        { status: 'rejected', reason: expect.objectContaining({ code: 'RATE_LIMITED' }) },
      ])
      expect(githubApiClient.fetchOwnedPublicRepos).toHaveBeenCalledTimes(1)
    })

    it('다른 사용자의 수동 동기화가 진행 중이어도 막지 않는다', async () => {
      mockLastSyncedAt(null)

      const outcomes = await Promise.allSettled([service.syncManually(USER_ID), service.syncManually(USER_ID + 1)])

      expect(outcomes.map(outcome => outcome.status)).toEqual(['fulfilled', 'fulfilled'])
      expect(githubApiClient.fetchOwnedPublicRepos).toHaveBeenCalledTimes(2)
    })

    it('수동 동기화가 실패한 뒤에는 바로 다시 요청할 수 있다', async () => {
      mockLastSyncedAt(null)
      githubApiClient.fetchOwnedPublicRepos.mockRejectedValueOnce(new GithubUnavailableError('503'))

      await expect(service.syncManually(USER_ID)).rejects.toMatchObject({ code: 'GITHUB_UNAVAILABLE' })

      await expect(service.syncManually(USER_ID)).resolves.toEqual(NOW)
    })
  })
})
