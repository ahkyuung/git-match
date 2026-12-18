import type { INestApplication } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { ACCESS_TOKEN_COOKIE, REFRESH_COOKIE_PATH, REFRESH_TOKEN_COOKIE } from '../src/auth/auth.constant'
import { Clock } from '../src/common/clock'
import { MATCH_CLOSED_EVENT } from '../src/common/event.constant'
import { GithubRepo } from '../src/database/entities/githubRepo.entity'
import { Interest } from '../src/database/entities/interest.entity'
import { Match } from '../src/database/entities/match.entity'
import { Profile } from '../src/database/entities/profile.entity'
import { RefreshToken } from '../src/database/entities/refreshToken.entity'
import { User } from '../src/database/entities/user.entity'
import { UserInterest } from '../src/database/entities/userInterest.entity'
import { UserLanguage } from '../src/database/entities/userLanguage.entity'
import { BIRTH_YEAR_OF_19, NOW, PROFILE_INPUT } from './constants/users.constant'
import { createTestApp } from './createTestApp'
import { authCookie, createActiveUser, createUser } from './factories'
import { resetDatabase } from './resetDatabase'

describe('사용자·프로필·관심사 (e2e)', () => {
  let app: INestApplication<App>
  let dataSource: DataSource
  let repoSequence = 0

  const createRepo = (userId: number, overrides: Partial<GithubRepo> = {}): Promise<GithubRepo> => {
    repoSequence += 1
    const repository = dataSource.getRepository(GithubRepo)
    return repository.save(
      repository.create({
        userId,
        githubRepoId: String(5000 + repoSequence),
        name: `repo${repoSequence}`,
        description: null,
        url: `https://github.com/someone/repo${repoSequence}`,
        primaryLanguage: 'TypeScript',
        stars: 0,
        pushedAt: null,
        isPinned: false,
        pinnedOrder: null,
        ...overrides,
      })
    )
  }

  const findRepo = (id: number): Promise<GithubRepo> => dataSource.getRepository(GithubRepo).findOneByOrFail({ id })

  const send = async (method: 'get' | 'put' | 'delete', path: string, userId: number, body?: object): Promise<request.Response> => {
    const pending = request(app.getHttpServer())
      [method](`/api${path}`)
      .set('Cookie', await authCookie(app, userId))
    return body ? pending.send(body) : pending
  }

  const putInterests = (userId: number, names: unknown[]): Promise<request.Response> => send('put', '/users/me/interests', userId, { names })

  const putPinnedRepos = (userId: number, repoIds: unknown[]): Promise<request.Response> => send('put', '/users/me/pinned-repos', userId, { repoIds })

  const getMyInterests = async (userId: number): Promise<string[]> => (await send('get', '/users/me', userId)).body.interests

  beforeAll(async () => {
    app = await createTestApp(builder => builder.overrideProvider(Clock).useValue({ now: () => NOW }))
    dataSource = app.get(DataSource)
  })

  beforeEach(async () => {
    await resetDatabase(app)
  })

  afterAll(async () => {
    await app.close()
  })

  describe('GET /api/users/me', () => {
    it('쿠키가 없으면 401을 준다', async () => {
      const response = await request(app.getHttpServer()).get('/api/users/me')

      expect(response.status).toBe(401)
      expect(response.body.code).toBe('UNAUTHORIZED')
    })

    it('온보딩 중인 사용자이면 프로필 없이 기본 정보만 준다', async () => {
      const user = await createUser(app)

      const response = await send('get', '/users/me', user.id)

      expect(response.status).toBe(200)
      expect(response.body).toEqual({
        id: user.id,
        githubLogin: user.githubLogin,
        avatarUrl: user.avatarUrl,
        status: 'onboarding',
        lastSyncedAt: null,
        isGithubLinked: false,
        profile: null,
        languages: [],
        pinnedRepos: [],
        interests: [],
      })
    })

    it('GitHub 토큰이 저장돼 있으면 isGithubLinked가 true이고 토큰은 응답에 없다', async () => {
      const user = await createUser(app, { githubTokenEncrypted: 'encrypted-token-value' })

      const response = await send('get', '/users/me', user.id)

      expect(response.body.isGithubLinked).toBe(true)
      expect(JSON.stringify(response.body)).not.toContain('encrypted-token-value')
    })

    it('언어는 비율이 높은 순, pinned는 고른 순서로 준다', async () => {
      const user = await createUser(app)
      await dataSource.getRepository(UserLanguage).save([
        { userId: user.id, name: 'Go', bytes: '100', percentage: '9.50' },
        { userId: user.id, name: 'TypeScript', bytes: '700', percentage: '70.25' },
        { userId: user.id, name: 'Rust', bytes: '200', percentage: '20.25' },
      ])
      const second = await createRepo(user.id, { isPinned: true, pinnedOrder: 1 })
      const first = await createRepo(user.id, { isPinned: true, pinnedOrder: 0 })
      await createRepo(user.id)

      const response = await send('get', '/users/me', user.id)

      expect(response.body.languages).toEqual([
        { name: 'TypeScript', percentage: 70.25 },
        { name: 'Rust', percentage: 20.25 },
        { name: 'Go', percentage: 9.5 },
      ])
      expect(response.body.pinnedRepos.map((repo: { id: number }) => repo.id)).toEqual([first.id, second.id])
    })
  })

  describe('PUT /api/users/me/profile', () => {
    it('온보딩 중인 사용자가 프로필을 저장하면 active가 되고 내 정보에 반영된다', async () => {
      const user = await createUser(app)

      const response = await send('put', '/users/me/profile', user.id, PROFILE_INPUT)

      expect(response.status).toBe(200)
      expect(response.body).toMatchObject({ id: user.id, status: 'active', profile: PROFILE_INPUT })
      const me = await send('get', '/users/me', user.id)
      expect(me.body).toMatchObject({ status: 'active', profile: PROFILE_INPUT })
    })

    it('이미 프로필이 있으면 새 값으로 고치고 행은 하나로 남는다', async () => {
      const user = await createActiveUser(app)

      const response = await send('put', '/users/me/profile', user.id, { ...PROFILE_INPUT, displayName: '새 이름', preferredGenders: ['female'] })

      expect(response.status).toBe(200)
      expect(response.body.profile).toEqual({ ...PROFILE_INPUT, displayName: '새 이름', preferredGenders: ['female'] })
      await expect(dataSource.getRepository(Profile).countBy({ userId: user.id })).resolves.toBe(1)
    })

    it('올해 19세가 되는 출생연도이면 저장한다', async () => {
      const user = await createUser(app)

      const response = await send('put', '/users/me/profile', user.id, { ...PROFILE_INPUT, birthYear: BIRTH_YEAR_OF_19 })

      expect(response.status).toBe(200)
    })

    it('미성년이면 birthYear issue와 함께 400을 주고 온보딩 상태로 남는다', async () => {
      const user = await createUser(app)

      const response = await send('put', '/users/me/profile', user.id, { ...PROFILE_INPUT, birthYear: BIRTH_YEAR_OF_19 + 1 })

      expect(response.status).toBe(400)
      expect(response.body).toMatchObject({ statusCode: 400, code: 'INVALID_INPUT', issues: [{ path: 'birthYear' }] })
      await expect(dataSource.getRepository(Profile).countBy({ userId: user.id })).resolves.toBe(0)
      await expect(dataSource.getRepository(User).findOneByOrFail({ id: user.id })).resolves.toMatchObject({ status: 'onboarding' })
    })

    it('최소 나이가 최대 나이보다 크면 ageMax issue와 함께 400을 준다', async () => {
      const user = await createUser(app)

      const response = await send('put', '/users/me/profile', user.id, { ...PROFILE_INPUT, ageMin: 40, ageMax: 30 })

      expect(response.status).toBe(400)
      expect(response.body.issues).toEqual([expect.objectContaining({ path: 'ageMax' })])
    })

    it('형식이 틀린 필드가 여럿이면 필드마다 issue를 준다', async () => {
      const user = await createUser(app)

      const response = await send('put', '/users/me/profile', user.id, { ...PROFILE_INPUT, displayName: '옥', preferredGenders: [], region: 'tokyo' })

      expect(response.status).toBe(400)
      const paths = response.body.issues.map((issue: { path: string }) => issue.path)
      expect(new Set(paths)).toEqual(new Set(['displayName', 'preferredGenders', 'region']))
    })

    it.each([
      ['빈 객체', {}],
      ['배열', [PROFILE_INPUT]],
      ['계약에 없는 필드가 든 객체', { ...PROFILE_INPUT, status: 'active' }],
    ])('본문이 %s이면 400을 주고 프로필을 만들지 않는다', async (_label, body) => {
      const user = await createUser(app)

      const response = await send('put', '/users/me/profile', user.id, body)

      expect(response.status).toBe(400)
      expect(response.body.code).toBe('INVALID_INPUT')
      await expect(dataSource.getRepository(Profile).countBy({ userId: user.id })).resolves.toBe(0)
    })

    it('이모지가 든 표시 이름과 소개도 그대로 저장한다', async () => {
      const user = await createUser(app)

      const response = await send('put', '/users/me/profile', user.id, { ...PROFILE_INPUT, displayName: '🎸'.repeat(20), bio: '☕️'.repeat(150) })

      expect(response.status).toBe(200)
      expect(response.body.profile).toMatchObject({ displayName: '🎸'.repeat(20), bio: '☕️'.repeat(150) })
    })

    it('같은 저장을 동시에 두 번 보내도 둘 다 성공하고 프로필은 하나다', async () => {
      const user = await createUser(app)

      const responses = await Promise.all([
        send('put', '/users/me/profile', user.id, PROFILE_INPUT),
        send('put', '/users/me/profile', user.id, PROFILE_INPUT),
      ])

      expect(responses.map(response => response.status)).toEqual([200, 200])
      await expect(dataSource.getRepository(Profile).countBy({ userId: user.id })).resolves.toBe(1)
    })
  })

  describe('GET /api/users/me/repos', () => {
    it('내 레포만 pinned 먼저, 그다음 별이 많은 순으로 준다', async () => {
      const user = await createUser(app)
      const other = await createUser(app)
      const fewStars = await createRepo(user.id, { stars: 1 })
      const manyStars = await createRepo(user.id, { stars: 50 })
      const pinnedSecond = await createRepo(user.id, { stars: 99, isPinned: true, pinnedOrder: 1 })
      const pinnedFirst = await createRepo(user.id, { stars: 0, isPinned: true, pinnedOrder: 0 })
      await createRepo(other.id, { stars: 1000 })

      const response = await send('get', '/users/me/repos', user.id)

      expect(response.status).toBe(200)
      expect(response.body.map((repo: { id: number }) => repo.id)).toEqual([pinnedFirst.id, pinnedSecond.id, manyStars.id, fewStars.id])
      expect(response.body[0]).toEqual({
        id: pinnedFirst.id,
        name: pinnedFirst.name,
        description: null,
        url: pinnedFirst.url,
        primaryLanguage: 'TypeScript',
        stars: 0,
        isPinned: true,
      })
    })
  })

  describe('PUT /api/users/me/pinned-repos', () => {
    it('보낸 순서대로 pinned로 만들고 pinned만 순서대로 돌려준다', async () => {
      const user = await createUser(app)
      const repoA = await createRepo(user.id)
      const repoB = await createRepo(user.id)
      await createRepo(user.id)

      const response = await putPinnedRepos(user.id, [repoB.id, repoA.id])

      expect(response.status).toBe(200)
      expect(response.body.map((repo: { id: number; isPinned: boolean }) => [repo.id, repo.isPinned])).toEqual([
        [repoB.id, true],
        [repoA.id, true],
      ])
      const me = await send('get', '/users/me', user.id)
      expect(me.body.pinnedRepos.map((repo: { id: number }) => repo.id)).toEqual([repoB.id, repoA.id])
    })

    it('다시 보내면 전체를 바꿔서 빠진 레포는 pinned가 풀린다', async () => {
      const user = await createUser(app)
      const repoA = await createRepo(user.id, { isPinned: true, pinnedOrder: 0 })
      const repoB = await createRepo(user.id, { isPinned: true, pinnedOrder: 1 })
      const repoC = await createRepo(user.id)

      const response = await putPinnedRepos(user.id, [repoC.id, repoB.id])

      expect(response.body.map((repo: { id: number }) => repo.id)).toEqual([repoC.id, repoB.id])
      await expect(findRepo(repoA.id)).resolves.toMatchObject({ isPinned: false, pinnedOrder: null })
      await expect(findRepo(repoB.id)).resolves.toMatchObject({ isPinned: true, pinnedOrder: 1 })
      await expect(findRepo(repoC.id)).resolves.toMatchObject({ isPinned: true, pinnedOrder: 0 })
    })

    it('빈 배열이면 내 pinned를 모두 풀고 남의 pinned는 그대로 둔다', async () => {
      const user = await createUser(app)
      const other = await createUser(app)
      const mine = await createRepo(user.id, { isPinned: true, pinnedOrder: 0 })
      const others = await createRepo(other.id, { isPinned: true, pinnedOrder: 0 })

      const response = await putPinnedRepos(user.id, [])

      expect(response.status).toBe(200)
      expect(response.body).toEqual([])
      await expect(findRepo(mine.id)).resolves.toMatchObject({ isPinned: false, pinnedOrder: null })
      await expect(findRepo(others.id)).resolves.toMatchObject({ isPinned: true, pinnedOrder: 0 })
    })

    it('남의 레포 id가 섞여 있으면 400을 주고 남의 레포도 내 기존 pinned도 바뀌지 않는다', async () => {
      const user = await createUser(app)
      const other = await createUser(app)
      const pinnedBefore = await createRepo(user.id, { isPinned: true, pinnedOrder: 0 })
      const mine = await createRepo(user.id)
      const others = await createRepo(other.id)

      const response = await putPinnedRepos(user.id, [mine.id, others.id])

      expect(response.status).toBe(400)
      expect(response.body).toMatchObject({ code: 'INVALID_INPUT', issues: [{ path: 'repoIds' }] })
      await expect(findRepo(others.id)).resolves.toMatchObject({ isPinned: false, pinnedOrder: null })
      await expect(findRepo(mine.id)).resolves.toMatchObject({ isPinned: false, pinnedOrder: null })
      await expect(findRepo(pinnedBefore.id)).resolves.toMatchObject({ isPinned: true, pinnedOrder: 0 })
    })

    it('남이 pinned로 둔 레포를 내 목록에 넣어도 400이고 그 레포의 순서는 그대로다', async () => {
      const user = await createUser(app)
      const other = await createUser(app)
      const others = await createRepo(other.id, { isPinned: true, pinnedOrder: 3 })

      const response = await putPinnedRepos(user.id, [others.id])

      expect(response.status).toBe(400)
      await expect(findRepo(others.id)).resolves.toMatchObject({ userId: other.id, isPinned: true, pinnedOrder: 3 })
    })

    it.each([999999, Number.MAX_SAFE_INTEGER, 1e20])('없는 레포 id %d이면 400을 준다', async repoId => {
      const user = await createUser(app)

      const response = await putPinnedRepos(user.id, [repoId])

      expect(response.status).toBe(400)
      expect(response.body.code).toBe('INVALID_INPUT')
    })

    it('6개까지는 받고 7개이면 400을 준다', async () => {
      const user = await createUser(app)
      const repos = await Promise.all(Array.from({ length: 7 }, () => createRepo(user.id)))
      const repoIds = repos.map(repo => repo.id)

      const sixResponse = await putPinnedRepos(user.id, repoIds.slice(0, 6))
      const sevenResponse = await putPinnedRepos(user.id, repoIds)

      expect(sixResponse.status).toBe(200)
      expect(sevenResponse.status).toBe(400)
      expect(sevenResponse.body.issues).toEqual([expect.objectContaining({ path: 'repoIds' })])
      await expect(dataSource.getRepository(GithubRepo).countBy({ userId: user.id, isPinned: true })).resolves.toBe(6)
    })

    it('여러 사용자가 동시에 pinned를 바꿔도 모두 성공하고 각자 고른 것만 pinned가 된다', async () => {
      const users = await Promise.all(Array.from({ length: 6 }, () => createUser(app)))
      const reposByUser = await Promise.all(users.map(user => Promise.all([createRepo(user.id), createRepo(user.id), createRepo(user.id)])))
      const chosenIds = reposByUser.map(repos => repos.slice(0, 2).map(repo => repo.id))

      const responses = await Promise.all(users.map((user, index) => putPinnedRepos(user.id, chosenIds[index] ?? [])))

      expect(responses.map(response => response.status)).toEqual(users.map(() => 200))
      expect(responses.map(response => response.body.map((repo: { id: number }) => repo.id))).toEqual(chosenIds)
      await expect(dataSource.getRepository(GithubRepo).countBy({ isPinned: true })).resolves.toBe(users.length * 2)
    })

    it('한 사용자가 서로 다른 목록을 동시에 보내면 둘 중 한 목록만 온전히 남는다', async () => {
      const user = await createUser(app)
      const [repoA, repoB, repoC] = await Promise.all([createRepo(user.id), createRepo(user.id), createRepo(user.id)])
      const lists = [
        [repoA.id, repoB.id],
        [repoC.id, repoA.id],
      ]

      const responses = await Promise.all(lists.map(repoIds => putPinnedRepos(user.id, repoIds)))

      expect(responses.map(response => response.status)).toEqual([200, 200])
      const me = await send('get', '/users/me', user.id)
      expect(lists).toContainEqual(me.body.pinnedRepos.map((repo: { id: number }) => repo.id))
    })

    it.each([
      ['같은 id가 두 번', (id: number) => [id, id]],
      ['문자열 id', (id: number) => [String(id)]],
      ['소수 id', (id: number) => [id + 0.5]],
    ])('%s이면 400을 주고 pinned를 바꾸지 않는다', async (_label, toRepoIds) => {
      const user = await createUser(app)
      const repo = await createRepo(user.id)

      const response = await putPinnedRepos(user.id, toRepoIds(repo.id))

      expect(response.status).toBe(400)
      await expect(findRepo(repo.id)).resolves.toMatchObject({ isPinned: false })
    })
  })

  describe('PUT /api/users/me/interests', () => {
    it('정규화해 저장하고 내 정보에 반영한다', async () => {
      const user = await createUser(app)

      const response = await putInterests(user.id, ['  Rust ', '등산', 'RUST', '🎸 기타'])

      expect(response.status).toBe(200)
      expect([...response.body].sort()).toEqual(['rust', '등산', '🎸 기타'].sort())
      await expect(getMyInterests(user.id)).resolves.toEqual(response.body)
    })

    it('다시 보내면 전체를 바꾸고, 빈 배열이면 모두 지운다', async () => {
      const user = await createUser(app)
      await putInterests(user.id, ['rust', 'go'])

      const replaced = await putInterests(user.id, ['go', '커피'])
      const afterReplace = await getMyInterests(user.id)
      const cleared = await putInterests(user.id, [])

      expect([...replaced.body].sort()).toEqual(['go', '커피'].sort())
      expect(afterReplace).toEqual(replaced.body)
      expect(cleared.status).toBe(200)
      expect(cleared.body).toEqual([])
      await expect(getMyInterests(user.id)).resolves.toEqual([])
    })

    it.each([
      ['30자 이름', ['a'.repeat(30)]],
      ['앞뒤 공백을 빼면 30자인 이름', [`  ${'a'.repeat(30)}  `]],
      ['이모지 30개짜리 이름', ['🎸'.repeat(30)]],
      ['서로 다른 이름 10개', Array.from({ length: 10 }, (_unused, index) => `tag${index}`)],
      ['대소문자만 다른 중복을 합치면 10개', [...Array.from({ length: 10 }, (_unused, index) => `tag${index}`), 'TAG3']],
    ])('%s이면 저장한다', async (_label, names) => {
      const user = await createUser(app)

      const response = await putInterests(user.id, names)

      expect(response.status).toBe(200)
      await expect(dataSource.getRepository(UserInterest).countBy({ userId: user.id })).resolves.toBe(response.body.length)
    })

    it.each([
      ['빈 문자열', ['rust', '']],
      ['공백만 있는 값', ['rust', '   ']],
      ['31자 이름', ['a'.repeat(31)]],
      ['이모지 31개짜리 이름', ['🎸'.repeat(31)]],
      ['서로 다른 이름 11개', Array.from({ length: 11 }, (_unused, index) => `tag${index}`)],
      ['문자열이 아닌 값', ['rust', 7]],
    ])('%s이면 names issue와 함께 400을 주고 기존 관심사를 그대로 둔다', async (_label, names) => {
      const user = await createUser(app)
      await putInterests(user.id, ['기존'])

      const response = await putInterests(user.id, names)

      expect(response.status).toBe(400)
      expect(response.body).toMatchObject({ code: 'INVALID_INPUT', issues: expect.arrayContaining([expect.objectContaining({ path: 'names' })]) })
      await expect(getMyInterests(user.id)).resolves.toEqual(['기존'])
    })

    it('대소문자만 다른 이름을 두 사용자가 쓰면 사전에는 한 행만 생긴다', async () => {
      const userA = await createUser(app)
      const userB = await createUser(app)

      await putInterests(userA.id, ['React'])
      await putInterests(userB.id, ['react '])

      await expect(dataSource.getRepository(Interest).count()).resolves.toBe(1)
      await expect(getMyInterests(userB.id)).resolves.toEqual(['react'])
    })

    it('DB가 같은 글자로 보는 두 이름이면 오류 없이 하나로 저장한다', async () => {
      const user = await createUser(app)

      const response = await putInterests(user.id, ['cafe', 'café'])

      expect(response.status).toBe(200)
      expect(response.body).toHaveLength(1)
    })

    it('여러 사용자가 같은 새 이름들을 동시에 저장해도 모두 성공하고 이름마다 한 행만 생긴다', async () => {
      const users = await Promise.all(Array.from({ length: 6 }, () => createUser(app)))
      const names = ['rust', 'go', '등산', '커피', 'zig']

      const responses = await Promise.all(users.map((user, index) => putInterests(user.id, index % 2 === 0 ? names : names.toReversed())))

      expect(responses.map(response => response.status)).toEqual(users.map(() => 200))
      await expect(dataSource.getRepository(Interest).count()).resolves.toBe(names.length)
      await expect(dataSource.getRepository(UserInterest).count()).resolves.toBe(users.length * names.length)
    })

    it('한 사용자가 서로 다른 목록을 동시에 저장하면 둘 중 한 목록만 온전히 남는다', async () => {
      const user = await createUser(app)

      const responses = await Promise.all([putInterests(user.id, ['a1', 'a2', 'a3']), putInterests(user.id, ['b1', 'b2'])])

      expect(responses.map(response => response.status)).toEqual([200, 200])
      const stored = await getMyInterests(user.id)
      expect([
        ['a1', 'a2', 'a3'],
        ['b1', 'b2'],
      ]).toContainEqual(stored)
    })
  })

  describe('GET /api/interests', () => {
    const getSuggestions = async (userId: number, query?: string): Promise<request.Response> => {
      const pending = request(app.getHttpServer())
        .get('/api/interests')
        .set('Cookie', await authCookie(app, userId))
      return query === undefined ? pending : pending.query({ query })
    }

    it('앞 글자가 맞는 이름을 쓰는 사람이 많은 순으로 준다', async () => {
      const [userA, userB, userC] = await Promise.all([createUser(app), createUser(app), createUser(app)])
      await putInterests(userA.id, ['ruby', 'rust', 'go', 'trust'])
      await putInterests(userB.id, ['rust', 'go'])
      await putInterests(userC.id, ['rust', 'rubik'])

      const response = await getSuggestions(userA.id, 'ru')

      expect(response.status).toBe(200)
      expect(response.body).toEqual(['rust', 'rubik', 'ruby'])
    })

    it('query의 대문자와 앞뒤 공백은 정규화해서 찾는다', async () => {
      const user = await createUser(app)
      await putInterests(user.id, ['rust'])

      const response = await getSuggestions(user.id, '  RU ')

      expect(response.body).toEqual(['rust'])
    })

    it.each([undefined, ''])('query가 %p이면 인기순으로 10개만 준다', async query => {
      const [userA, userB] = await Promise.all([createUser(app), createUser(app)])
      await putInterests(userA.id, ['popular', ...Array.from({ length: 9 }, (_unused, index) => `a${index}`)])
      await putInterests(userB.id, ['popular', 'b0', 'b1'])

      const response = await getSuggestions(userA.id, query)

      expect(response.status).toBe(200)
      expect(response.body).toHaveLength(10)
      expect(response.body[0]).toBe('popular')
    })

    it.each([
      ['%', ['%할인']],
      ['_', ['_private']],
      ['100%', ['100%']],
      ['!', ['!important']],
    ])('query가 %s이면 그 글자로 시작하는 이름만 준다', async (query, expected) => {
      const user = await createUser(app)
      await putInterests(user.id, ['%할인', '_private', '100%', '100점', '!important', 'rust'])

      const response = await getSuggestions(user.id, query)

      expect(response.body).toEqual(expected)
    })

    it('아무도 쓰지 않게 된 이름은 주지 않는다', async () => {
      const user = await createUser(app)
      await putInterests(user.id, ['rust'])
      await putInterests(user.id, ['go'])

      const response = await getSuggestions(user.id, 'ru')

      expect(response.body).toEqual([])
    })

    it('query가 여러 번 오면 400을 준다', async () => {
      const user = await createUser(app)

      const response = await request(app.getHttpServer())
        .get('/api/interests?query=a&query=b')
        .set('Cookie', await authCookie(app, user.id))

      expect(response.status).toBe(400)
      expect(response.body.code).toBe('INVALID_INPUT')
    })

    it('쿠키가 없으면 401을 준다', async () => {
      const response = await request(app.getHttpServer()).get('/api/interests')

      expect(response.status).toBe(401)
    })
  })

  describe('DELETE /api/users/me', () => {
    it('계정을 지우고 쿠키를 지우며, 같은 쿠키로는 401을 받는다', async () => {
      const user = await createActiveUser(app)
      const cookie = await authCookie(app, user.id)

      const response = await request(app.getHttpServer()).delete('/api/users/me').set('Cookie', cookie)
      const me = await request(app.getHttpServer()).get('/api/users/me').set('Cookie', cookie)

      expect(response.status).toBe(204)
      const setCookies = [response.headers['set-cookie']].flat().map(String)
      expect(setCookies).toEqual(
        expect.arrayContaining([
          expect.stringMatching(new RegExp(`^${ACCESS_TOKEN_COOKIE}=;.*Path=/;.*Expires=Thu, 01 Jan 1970`)),
          expect.stringMatching(new RegExp(`^${REFRESH_TOKEN_COOKIE}=;.*Path=${REFRESH_COOKIE_PATH};.*Expires=Thu, 01 Jan 1970`)),
        ])
      )
      expect(me.status).toBe(401)
      expect(me.body.code).toBe('UNAUTHORIZED')
    })

    it('딸린 데이터를 모두 지우고 남의 데이터는 그대로 둔다', async () => {
      const user = await createActiveUser(app)
      const other = await createActiveUser(app)
      await createRepo(user.id, { isPinned: true, pinnedOrder: 0 })
      const othersRepo = await createRepo(other.id)
      await putInterests(user.id, ['rust'])
      await putInterests(other.id, ['rust'])
      await dataSource.getRepository(UserLanguage).save({ userId: user.id, name: 'Go', bytes: '10', percentage: '100.00' })
      await dataSource.getRepository(RefreshToken).save({ userId: user.id, tokenHash: 'a'.repeat(64), expiresAt: new Date('2027-01-01T00:00:00Z') })

      const response = await send('delete', '/users/me', user.id)

      expect(response.status).toBe(204)
      await expect(dataSource.getRepository(User).countBy({ id: user.id })).resolves.toBe(0)
      await expect(dataSource.getRepository(Profile).countBy({ userId: user.id })).resolves.toBe(0)
      await expect(dataSource.getRepository(GithubRepo).countBy({ userId: user.id })).resolves.toBe(0)
      await expect(dataSource.getRepository(UserLanguage).countBy({ userId: user.id })).resolves.toBe(0)
      await expect(dataSource.getRepository(UserInterest).countBy({ userId: user.id })).resolves.toBe(0)
      await expect(dataSource.getRepository(RefreshToken).countBy({ userId: user.id })).resolves.toBe(0)
      await expect(dataSource.getRepository(Profile).countBy({ userId: other.id })).resolves.toBe(1)
      await expect(findRepo(othersRepo.id)).resolves.toMatchObject({ userId: other.id })
      await expect(getMyInterests(other.id)).resolves.toEqual(['rust'])
    })

    it('활성 매칭이 있으면 닫힘을 알린 뒤 지워서 상대의 매칭 목록에서 빠진다', async () => {
      const user = await createActiveUser(app)
      const partner = await createActiveUser(app)
      const [userAId, userBId] = [user.id, partner.id].toSorted((left, right) => left - right)
      const match = await dataSource.getRepository(Match).save({ userAId, userBId, status: 'active', lastMessageAt: null, closedAt: null })
      const handleClosed = jest.fn()
      app.get(EventEmitter2).on(MATCH_CLOSED_EVENT, handleClosed)

      const response = await send('delete', '/users/me', user.id)
      const partnerMatches = await send('get', '/matches', partner.id)
      app.get(EventEmitter2).off(MATCH_CLOSED_EVENT, handleClosed)

      expect(response.status).toBe(204)
      expect(handleClosed).toHaveBeenCalledTimes(1)
      expect(handleClosed).toHaveBeenCalledWith({ matchId: match.id, userIds: [userAId, userBId] })
      expect(partnerMatches.status).toBe(200)
      expect(partnerMatches.body).toEqual([])
    })

    it.each([
      ['프로필 저장', '/users/me/profile', PROFILE_INPUT],
      ['pinned 교체', '/users/me/pinned-repos', { repoIds: [] }],
      ['관심사 교체', '/users/me/interests', { names: ['rust'] }],
    ])('지운 계정의 쿠키로 %s을 보내면 401을 주고 아무것도 만들지 않는다', async (_label, path, body) => {
      const user = await createUser(app)
      await send('delete', '/users/me', user.id)

      const response = await send('put', path, user.id, body)

      expect(response.status).toBe(401)
      await expect(dataSource.getRepository(Profile).count()).resolves.toBe(0)
      await expect(dataSource.getRepository(UserInterest).count()).resolves.toBe(0)
    })

    it('온보딩 중인 사용자도 계정을 지울 수 있다', async () => {
      const user = await createUser(app)

      const response = await send('delete', '/users/me', user.id)

      expect(response.status).toBe(204)
      await expect(dataSource.getRepository(User).countBy({ id: user.id })).resolves.toBe(0)
    })
  })
})
