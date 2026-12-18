import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { TokenCipher } from '../src/common/tokenCipher'
import { GithubRepo } from '../src/database/entities/githubRepo.entity'
import { User } from '../src/database/entities/user.entity'
import { UserLanguage } from '../src/database/entities/userLanguage.entity'
import { GithubUnauthorizedError, GithubUnavailableError } from '../src/github/github.error'
import type { IGithubRepoData } from '../src/github/github.interface'
import { GithubApiClient } from '../src/github/githubApi.client'
import { GithubSyncService } from '../src/github/githubSync.service'
import { CONCURRENT_ROUND_COUNT, CONCURRENT_USER_COUNT, ELEVEN_MINUTES_MS, GITHUB_TOKEN, STORED_TIME_TOLERANCE_MS } from './constants/github.constant'
import { createTestApp } from './createTestApp'
import { authCookie, createUser } from './factories'
import { resetDatabase } from './resetDatabase'

const createRepoData = (overrides: Partial<IGithubRepoData> = {}): IGithubRepoData => ({
  githubRepoId: '1001',
  name: 'hello-world',
  description: '첫 레포',
  url: 'https://github.com/octocat/hello-world',
  primaryLanguage: 'TypeScript',
  stars: 5,
  pushedAt: new Date('2026-09-17T09:30:00Z'),
  languages: [{ name: 'TypeScript', bytes: 3000 }],
  ...overrides,
})

describe('GitHub 동기화 (e2e)', () => {
  const githubApiClient = { fetchOwnedPublicRepos: jest.fn<Promise<IGithubRepoData[]>, [string]>() }
  let app: INestApplication<App>
  let dataSource: DataSource

  const createLinkedUser = (overrides: Partial<User> = {}): Promise<User> =>
    createUser(app, { githubTokenEncrypted: app.get(TokenCipher).encrypt(GITHUB_TOKEN), ...overrides })

  const postSync = async (userId: number): Promise<request.Response> =>
    request(app.getHttpServer())
      .post('/api/github/sync')
      .set('Cookie', await authCookie(app, userId))

  const findRepos = (userId: number): Promise<GithubRepo[]> =>
    dataSource.getRepository(GithubRepo).find({ where: { userId }, order: { githubRepoId: 'ASC' } })

  const findLanguages = (userId: number): Promise<UserLanguage[]> =>
    dataSource.getRepository(UserLanguage).find({ where: { userId }, order: { percentage: 'DESC' } })

  const findUserWithToken = (userId: number): Promise<User> =>
    dataSource.getRepository(User).findOneOrFail({ where: { id: userId }, select: { id: true, githubTokenEncrypted: true, lastSyncedAt: true } })

  const rewindLastSync = async (userId: number): Promise<void> => {
    await dataSource.getRepository(User).update(userId, { lastSyncedAt: new Date(Date.now() - ELEVEN_MINUTES_MS) })
  }

  beforeAll(async () => {
    app = await createTestApp(builder => builder.overrideProvider(GithubApiClient).useValue(githubApiClient))
    dataSource = app.get(DataSource)
  })

  beforeEach(async () => {
    await resetDatabase(app)
    githubApiClient.fetchOwnedPublicRepos.mockReset()
    githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([])
  })

  afterAll(async () => {
    await app.close()
  })

  describe('POST /api/github/sync', () => {
    it('동기화하면 레포와 언어 집계가 저장되고 동기화 시각을 돌려준다', async () => {
      const user = await createLinkedUser()
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([
        createRepoData({ githubRepoId: '1001', name: 'hello-world', languages: [{ name: 'TypeScript', bytes: 3000 }] }),
        createRepoData({
          githubRepoId: '1002',
          name: 'gopher',
          description: null,
          primaryLanguage: 'Go',
          stars: 0,
          languages: [
            { name: 'Go', bytes: 6000 },
            { name: 'TypeScript', bytes: 1000 },
          ],
        }),
      ])

      const response = await postSync(user.id)

      expect(response.status).toBe(200)
      expect(Object.keys(response.body)).toEqual(['lastSyncedAt'])
      expect(githubApiClient.fetchOwnedPublicRepos).toHaveBeenCalledWith(GITHUB_TOKEN)
      expect(await findRepos(user.id)).toEqual([
        expect.objectContaining({
          githubRepoId: '1001',
          name: 'hello-world',
          description: '첫 레포',
          url: 'https://github.com/octocat/hello-world',
          primaryLanguage: 'TypeScript',
          stars: 5,
          pushedAt: new Date('2026-09-17T09:30:00Z'),
          isPinned: false,
          pinnedOrder: null,
        }),
        expect.objectContaining({ githubRepoId: '1002', name: 'gopher', description: null, primaryLanguage: 'Go', stars: 0 }),
      ])
      expect((await findLanguages(user.id)).map(({ name, bytes, percentage }) => ({ name, bytes, percentage }))).toEqual([
        { name: 'Go', bytes: '6000', percentage: '60.00' },
        { name: 'TypeScript', bytes: '4000', percentage: '40.00' },
      ])
      const { lastSyncedAt } = await findUserWithToken(user.id)
      expect(Math.abs(lastSyncedAt!.getTime() - new Date(response.body.lastSyncedAt).getTime())).toBeLessThanOrEqual(STORED_TIME_TOLERANCE_MS)
    })

    it('다시 동기화하면 사라진 레포는 지워지고 남은 레포는 값이 갱신되며 pinned 표시는 유지된다', async () => {
      const user = await createLinkedUser()
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([
        createRepoData({ githubRepoId: '1001', name: 'kept', stars: 1 }),
        createRepoData({ githubRepoId: '1002', name: 'gone' }),
        createRepoData({ githubRepoId: '1003', name: 'unpinned' }),
      ])
      await postSync(user.id)
      const [keptBefore, goneBefore] = await findRepos(user.id)
      await dataSource.getRepository(GithubRepo).update(keptBefore!.id, { isPinned: true, pinnedOrder: 0 })
      await dataSource.getRepository(GithubRepo).update(goneBefore!.id, { isPinned: true, pinnedOrder: 1 })
      await rewindLastSync(user.id)
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([
        createRepoData({ githubRepoId: '1001', name: 'kept-renamed', stars: 99, languages: [{ name: 'Rust', bytes: 10 }] }),
        createRepoData({ githubRepoId: '1003', name: 'unpinned', languages: [] }),
        createRepoData({ githubRepoId: '1004', name: 'brand-new', languages: [] }),
      ])

      const response = await postSync(user.id)

      expect(response.status).toBe(200)
      const repos = await findRepos(user.id)
      expect(repos.map(({ githubRepoId, name, stars, isPinned, pinnedOrder }) => ({ githubRepoId, name, stars, isPinned, pinnedOrder }))).toEqual([
        { githubRepoId: '1001', name: 'kept-renamed', stars: 99, isPinned: true, pinnedOrder: 0 },
        { githubRepoId: '1003', name: 'unpinned', stars: 5, isPinned: false, pinnedOrder: null },
        { githubRepoId: '1004', name: 'brand-new', stars: 5, isPinned: false, pinnedOrder: null },
      ])
      expect(repos[0]?.id).toBe(keptBefore!.id)
      expect((await findLanguages(user.id)).map(({ name, percentage }) => ({ name, percentage }))).toEqual([{ name: 'Rust', percentage: '100.00' }])
    })

    it('마지막 동기화 후 10분이 지나지 않았으면 429 RATE_LIMITED를 주고 GitHub를 부르지 않는다', async () => {
      const user = await createLinkedUser()
      await postSync(user.id)
      githubApiClient.fetchOwnedPublicRepos.mockClear()

      const response = await postSync(user.id)

      expect(response.status).toBe(429)
      expect(response.body).toMatchObject({ statusCode: 429, code: 'RATE_LIMITED' })
      expect(typeof response.body.message).toBe('string')
      expect(githubApiClient.fetchOwnedPublicRepos).not.toHaveBeenCalled()
    })

    it('마지막 동기화 후 10분이 지났으면 다시 동기화한다', async () => {
      const user = await createLinkedUser({ lastSyncedAt: new Date(Date.now() - ELEVEN_MINUTES_MS) })

      const response = await postSync(user.id)

      expect(response.status).toBe(200)
      expect(githubApiClient.fetchOwnedPublicRepos).toHaveBeenCalledTimes(1)
    })

    it('저장된 토큰이 없는 사용자이면 409 GITHUB_REAUTH_REQUIRED를 준다', async () => {
      const user = await createUser(app, { githubTokenEncrypted: null })

      const response = await postSync(user.id)

      expect(response.status).toBe(409)
      expect(response.body).toMatchObject({ statusCode: 409, code: 'GITHUB_REAUTH_REQUIRED' })
      expect(githubApiClient.fetchOwnedPublicRepos).not.toHaveBeenCalled()
    })

    it('GitHub가 레포 0개를 주면 오류 없이 레포와 언어가 빈 상태로 동기화된다', async () => {
      const user = await createLinkedUser()
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([])

      const response = await postSync(user.id)

      expect(response.status).toBe(200)
      expect(await findRepos(user.id)).toEqual([])
      expect(await findLanguages(user.id)).toEqual([])
      expect((await findUserWithToken(user.id)).lastSyncedAt).not.toBeNull()
    })

    it('레포가 있다가 0개가 되면 기존 레포와 언어가 모두 지워진다', async () => {
      const user = await createLinkedUser()
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData()])
      await postSync(user.id)
      await rewindLastSync(user.id)
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([])

      const response = await postSync(user.id)

      expect(response.status).toBe(200)
      expect(await findRepos(user.id)).toEqual([])
      expect(await findLanguages(user.id)).toEqual([])
    })

    it('레포는 있지만 언어가 0개이거나 바이트가 모두 0이면 레포만 저장되고 언어는 비어 있다', async () => {
      const user = await createLinkedUser()
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([
        createRepoData({ githubRepoId: '1001', primaryLanguage: null, pushedAt: null, languages: [] }),
        createRepoData({ githubRepoId: '1002', languages: [{ name: 'TypeScript', bytes: 0 }] }),
      ])

      const response = await postSync(user.id)

      expect(response.status).toBe(200)
      expect((await findRepos(user.id)).map(repo => repo.githubRepoId)).toEqual(['1001', '1002'])
      expect(await findLanguages(user.id)).toEqual([])
    })

    it('컬럼 길이를 넘는 이름·설명과 이모지가 와도 잘라서 저장한다', async () => {
      const user = await createLinkedUser()
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData({ name: 'n'.repeat(150), description: `${'가'.repeat(399)}😀😀` })])

      const response = await postSync(user.id)

      expect(response.status).toBe(200)
      const [repo] = await findRepos(user.id)
      expect(repo?.name).toBe('n'.repeat(100))
      expect(repo?.description).toBe(`${'가'.repeat(399)}😀`)
    })

    it('GitHub가 토큰을 거부하면 409를 주고 저장된 토큰을 지운다', async () => {
      const user = await createLinkedUser()
      githubApiClient.fetchOwnedPublicRepos.mockRejectedValue(new GithubUnauthorizedError('401'))

      const response = await postSync(user.id)

      expect(response.status).toBe(409)
      expect(response.body).toMatchObject({ code: 'GITHUB_REAUTH_REQUIRED' })
      expect((await findUserWithToken(user.id)).githubTokenEncrypted).toBeNull()
    })

    it('GitHub 장애이면 502를 주고 기존 데이터·토큰·동기화 시각을 그대로 둔다', async () => {
      const user = await createLinkedUser()
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData()])
      await postSync(user.id)
      await rewindLastSync(user.id)
      const before = await findUserWithToken(user.id)
      githubApiClient.fetchOwnedPublicRepos.mockRejectedValue(new GithubUnavailableError('503'))

      const response = await postSync(user.id)

      expect(response.status).toBe(502)
      expect(response.body).toMatchObject({ statusCode: 502, code: 'GITHUB_UNAVAILABLE' })
      expect(await findRepos(user.id)).toHaveLength(1)
      expect(await findLanguages(user.id)).toHaveLength(1)
      const after = await findUserWithToken(user.id)
      expect(after.githubTokenEncrypted).toBe(before.githubTokenEncrypted)
      expect(after.lastSyncedAt).toEqual(before.lastSyncedAt)
    })

    it('GitHub 장애로 실패한 뒤에는 10분을 기다리지 않고 다시 요청할 수 있다', async () => {
      const user = await createLinkedUser()
      githubApiClient.fetchOwnedPublicRepos.mockRejectedValueOnce(new GithubUnavailableError('503'))
      await postSync(user.id)

      const response = await postSync(user.id)

      expect(response.status).toBe(200)
    })

    it('다른 사용자의 레포와 언어는 건드리지 않는다', async () => {
      const user = await createLinkedUser()
      const other = await createLinkedUser()
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData({ githubRepoId: '1001' })])
      await postSync(other.id)
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([])

      await postSync(user.id)

      expect(await findRepos(other.id)).toHaveLength(1)
      expect(await findLanguages(other.id)).toHaveLength(1)
    })

    it('두 사용자가 같은 GitHub 레포 id를 가져도 각자 저장된다', async () => {
      const user = await createLinkedUser()
      const other = await createLinkedUser()
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData({ githubRepoId: '1001' })])

      const responses = [await postSync(user.id), await postSync(other.id)]

      expect(responses.map(response => response.status)).toEqual([200, 200])
      expect(await findRepos(user.id)).toHaveLength(1)
      expect(await findRepos(other.id)).toHaveLength(1)
    })

    it('온보딩을 마치지 않은 사용자도 동기화할 수 있다', async () => {
      const user = await createLinkedUser({ status: 'onboarding' })

      const response = await postSync(user.id)

      expect(response.status).toBe(200)
    })

    it('로그인 쿠키가 없으면 401을 준다', async () => {
      const response = await request(app.getHttpServer()).post('/api/github/sync')

      expect(response.status).toBe(401)
      expect(response.body).toMatchObject({ code: 'UNAUTHORIZED' })
    })

    it('같은 사용자가 동시에 두 번 요청하면 한 번만 동기화되고 나머지는 429를 받는다', async () => {
      const user = await createLinkedUser()
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData()])

      const responses = await Promise.all([postSync(user.id), postSync(user.id)])

      expect(responses.map(response => response.status).sort()).toEqual([200, 429])
      expect(githubApiClient.fetchOwnedPublicRepos).toHaveBeenCalledTimes(1)
      expect(await findRepos(user.id)).toHaveLength(1)
    })
  })

  describe('GithubSyncService.syncUser', () => {
    it('마지막 동기화가 방금이었어도 10분 제한 없이 다시 동기화한다', async () => {
      const user = await createLinkedUser()
      const service = app.get(GithubSyncService)
      await service.syncUser(user.id)
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([createRepoData()])

      await expect(service.syncUser(user.id)).resolves.toBeInstanceOf(Date)

      expect(await findRepos(user.id)).toHaveLength(1)
    })

    it('같은 사용자의 동기화가 동시에 돌아도 둘 다 성공하고 행이 겹치지 않는다', async () => {
      const user = await createLinkedUser()
      const service = app.get(GithubSyncService)
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([
        createRepoData({ githubRepoId: '1001', languages: [{ name: 'TypeScript', bytes: 10 }] }),
        createRepoData({ githubRepoId: '1002', languages: [{ name: 'Go', bytes: 30 }] }),
      ])

      await Promise.all([service.syncUser(user.id), service.syncUser(user.id), service.syncUser(user.id)])

      expect((await findRepos(user.id)).map(repo => repo.githubRepoId)).toEqual(['1001', '1002'])
      expect((await findLanguages(user.id)).map(language => language.name)).toEqual(['Go', 'TypeScript'])
    })

    it('서로 다른 사용자의 동기화가 동시에 돌아도 모두 성공한다', async () => {
      const service = app.get(GithubSyncService)
      const users: User[] = []
      for (let index = 0; index < CONCURRENT_USER_COUNT; index += 1) users.push(await createLinkedUser())
      githubApiClient.fetchOwnedPublicRepos.mockResolvedValue([
        createRepoData({
          languages: [
            { name: 'TypeScript', bytes: 10 },
            { name: 'Go', bytes: 30 },
          ],
        }),
      ])

      const results: PromiseSettledResult<Date>[] = []
      for (let round = 0; round < CONCURRENT_ROUND_COUNT; round += 1) {
        results.push(...(await Promise.allSettled(users.map(user => service.syncUser(user.id)))))
      }

      expect(results.filter(result => result.status === 'rejected')).toEqual([])
      expect(await findLanguages(users[0]?.id ?? 0)).toHaveLength(2)
    })

    it('토큰이 없으면 GITHUB_REAUTH_REQUIRED를 던진다', async () => {
      const user = await createUser(app, { githubTokenEncrypted: null })

      await expect(app.get(GithubSyncService).syncUser(user.id)).rejects.toMatchObject({ code: 'GITHUB_REAUTH_REQUIRED' })
    })
  })
})
