import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { CARD_FEED_CANDIDATE_MAX_TOKEN } from '../src/cards/cards.constant'
import { Clock } from '../src/common/clock'
import type { ICardResponse } from '../src/common/contract.interface'
import type { TReactionType } from '../src/common/domain.constant'
import { Block } from '../src/database/entities/block.entity'
import { CardReaction } from '../src/database/entities/cardReaction.entity'
import { GithubRepo } from '../src/database/entities/githubRepo.entity'
import { Interest } from '../src/database/entities/interest.entity'
import type { Profile } from '../src/database/entities/profile.entity'
import { User } from '../src/database/entities/user.entity'
import { UserInterest } from '../src/database/entities/userInterest.entity'
import { UserLanguage } from '../src/database/entities/userLanguage.entity'
import { CANDIDATE_PROFILE, NOW, VIEWER_PROFILE } from './constants/cards.constant'
import { createTestApp } from './createTestApp'
import { authCookie, createActiveUser, createUser } from './factories'
import { resetDatabase } from './resetDatabase'

const collectKeys = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(collectKeys)
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, child]) => [key, ...collectKeys(child)])
}

describe('카드 피드 (e2e)', () => {
  let app: INestApplication<App>
  let dataSource: DataSource

  const addLanguages = async (userId: number, languages: [name: string, percentage: string][]): Promise<void> => {
    await dataSource.getRepository(UserLanguage).save(languages.map(([name, percentage]) => ({ userId, name, bytes: '1000', percentage })))
  }

  const addInterests = async (userId: number, names: string[]): Promise<void> => {
    const interestRepository = dataSource.getRepository(Interest)
    for (const name of names) {
      const interest = (await interestRepository.findOne({ where: { name } })) ?? (await interestRepository.save({ name }))
      await dataSource.getRepository(UserInterest).save({ userId, interestId: interest.id })
    }
  }

  const addRepo = async (userId: number, overrides: Partial<GithubRepo>): Promise<void> => {
    await dataSource.getRepository(GithubRepo).save({
      userId,
      githubRepoId: `${userId}-${overrides.name}`,
      name: 'repo',
      description: null,
      url: `https://github.com/someone/${overrides.name}`,
      primaryLanguage: null,
      stars: 0,
      pushedAt: null,
      isPinned: false,
      pinnedOrder: null,
      ...overrides,
    })
  }

  const addReaction = async (actorId: number, targetId: number, type: TReactionType): Promise<void> => {
    await dataSource.getRepository(CardReaction).save({ actorId, targetId, type })
  }

  const addBlock = async (blockerId: number, blockedId: number): Promise<void> => {
    await dataSource.getRepository(Block).save({ blockerId, blockedId })
  }

  const setJoinedAt = async (userId: number, joinedAt: string): Promise<void> => {
    await dataSource.getRepository(User).update(userId, { createdAt: new Date(joinedAt) })
  }

  const getFeed = async (viewerId: number, query = ''): Promise<request.Response> =>
    request(app.getHttpServer())
      .get(`/api/cards${query}`)
      .set('Cookie', await authCookie(app, viewerId))

  const readUserIds = (response: request.Response): number[] => {
    const cards: ICardResponse[] = response.body
    return cards.map(card => card.userId)
  }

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

  it('서로 조건이 맞는 active 사용자만 나온다', async () => {
    const viewer = await createActiveUser(app, VIEWER_PROFILE)
    const matching = await createActiveUser(app, CANDIDATE_PROFILE)
    const youngestAllowed = await createActiveUser(app, { ...CANDIDATE_PROFILE, birthYear: 2006 })
    const oldestAllowed = await createActiveUser(app, { ...CANDIDATE_PROFILE, birthYear: 1996 })
    const acceptsViewerAtEdge = await createActiveUser(app, { ...CANDIDATE_PROFILE, ageMin: 30, ageMax: 30 })
    await createActiveUser(app, { ...CANDIDATE_PROFILE, gender: 'male' })
    await createActiveUser(app, { ...CANDIDATE_PROFILE, preferredGenders: ['female', 'nonbinary'] })
    await createActiveUser(app, { ...CANDIDATE_PROFILE, birthYear: 2007 })
    await createActiveUser(app, { ...CANDIDATE_PROFILE, birthYear: 1995 })
    await createActiveUser(app, { ...CANDIDATE_PROFILE, ageMin: 31 })
    await createActiveUser(app, { ...CANDIDATE_PROFILE, ageMax: 29 })
    await createActiveUser(app, { ...CANDIDATE_PROFILE, region: 'busan', isSameRegionOnly: true })
    await createActiveUser(app, CANDIDATE_PROFILE, { status: 'onboarding' })
    await createUser(app)

    const response = await getFeed(viewer.id, '?limit=20')

    expect(response.status).toBe(200)
    expect(readUserIds(response).toSorted((left, right) => left - right)).toEqual([
      matching.id,
      youngestAllowed.id,
      oldestAllowed.id,
      acceptsViewerAtEdge.id,
    ])
  })

  it('자기 성별을 원하는 사용자여도 본인 카드는 나오지 않는다', async () => {
    const viewer = await createActiveUser(app, { ...VIEWER_PROFILE, gender: 'female', preferredGenders: ['female'] })
    const other = await createActiveUser(app, { ...CANDIDATE_PROFILE, gender: 'female', preferredGenders: ['female'] })

    const response = await getFeed(viewer.id)

    expect(readUserIds(response)).toEqual([other.id])
  })

  it('보는 사람이 같은 지역만 보기이면 다른 지역 사람은 빠지고, 아니면 나온다', async () => {
    const localViewer = await createActiveUser(app, { ...VIEWER_PROFILE, isSameRegionOnly: true })
    const openViewer = await createActiveUser(app, { ...VIEWER_PROFILE, isSameRegionOnly: false })
    const sameRegion = await createActiveUser(app, { ...CANDIDATE_PROFILE, region: 'seoul' })
    const otherRegion = await createActiveUser(app, { ...CANDIDATE_PROFILE, region: 'jeju' })

    const localResponse = await getFeed(localViewer.id)
    const openResponse = await getFeed(openViewer.id)

    expect(readUserIds(localResponse)).toEqual([sameRegion.id])
    expect(readUserIds(openResponse).toSorted((left, right) => left - right)).toEqual([sameRegion.id, otherRegion.id])
  })

  it('이미 좋아요·패스한 사람은 빠지고, 나에게 반응한 사람은 그대로 나온다', async () => {
    const viewer = await createActiveUser(app, VIEWER_PROFILE)
    const liked = await createActiveUser(app, CANDIDATE_PROFILE)
    const passed = await createActiveUser(app, CANDIDATE_PROFILE)
    const likedViewer = await createActiveUser(app, CANDIDATE_PROFILE)
    const untouched = await createActiveUser(app, CANDIDATE_PROFILE)
    await addReaction(viewer.id, liked.id, 'like')
    await addReaction(viewer.id, passed.id, 'pass')
    await addReaction(likedViewer.id, viewer.id, 'like')
    await addReaction(likedViewer.id, untouched.id, 'pass')

    const response = await getFeed(viewer.id)

    expect(readUserIds(response).toSorted((left, right) => left - right)).toEqual([likedViewer.id, untouched.id])
  })

  it('내가 차단한 사람과 나를 차단한 사람은 양쪽 피드에서 모두 빠진다', async () => {
    const viewer = await createActiveUser(app, VIEWER_PROFILE)
    const blockedByViewer = await createActiveUser(app, CANDIDATE_PROFILE)
    const blockedViewer = await createActiveUser(app, CANDIDATE_PROFILE)
    const bystander = await createActiveUser(app, CANDIDATE_PROFILE)
    await addBlock(viewer.id, blockedByViewer.id)
    await addBlock(blockedViewer.id, viewer.id)
    await addBlock(bystander.id, blockedByViewer.id)

    const viewerResponse = await getFeed(viewer.id)
    const blockedByViewerResponse = await getFeed(blockedByViewer.id)
    const blockedViewerResponse = await getFeed(blockedViewer.id)

    expect(readUserIds(viewerResponse)).toEqual([bystander.id])
    expect(readUserIds(blockedByViewerResponse)).toEqual([])
    expect(readUserIds(blockedViewerResponse)).toEqual([])
  })

  it('점수가 높은 순으로, 점수가 같으면 최근 가입 순으로 나온다', async () => {
    const viewer = await createActiveUser(app, VIEWER_PROFILE)
    await addLanguages(viewer.id, [
      ['TypeScript', '60.00'],
      ['Go', '40.00'],
    ])
    await addInterests(viewer.id, ['커피', '등산'])
    const twoLanguages = await createActiveUser(app, { ...CANDIDATE_PROFILE, region: 'busan' })
    await addLanguages(twoLanguages.id, [
      ['TypeScript', '50.00'],
      ['Go', '50.00'],
    ])
    const interestAndRegion = await createActiveUser(app, { ...CANDIDATE_PROFILE, region: 'seoul' })
    await addInterests(interestAndRegion.id, ['커피', '요리'])
    const everything = await createActiveUser(app, { ...CANDIDATE_PROFILE, region: 'seoul' })
    await addLanguages(everything.id, [['Go', '100.00']])
    await addInterests(everything.id, ['등산'])
    const nothing = await createActiveUser(app, { ...CANDIDATE_PROFILE, region: 'busan' })
    await addLanguages(nothing.id, [['Rust', '100.00']])
    const nothingButNewer = await createActiveUser(app, { ...CANDIDATE_PROFILE, region: 'busan' })
    await setJoinedAt(twoLanguages.id, '2026-01-01T00:00:00Z')
    await setJoinedAt(interestAndRegion.id, '2026-02-01T00:00:00Z')
    await setJoinedAt(everything.id, '2025-01-01T00:00:00Z')
    await setJoinedAt(nothing.id, '2026-03-01T00:00:00Z')
    await setJoinedAt(nothingButNewer.id, '2026-04-01T00:00:00Z')

    const response = await getFeed(viewer.id)

    // 6점(언어 1 + 관심사 1 + 지역), 4점 둘(관심사 1 + 지역 / 언어 2)은 최근 가입 먼저, 0점 둘도 최근 가입 먼저
    expect(readUserIds(response)).toEqual([everything.id, interestAndRegion.id, twoLanguages.id, nothingButNewer.id, nothing.id])
  })

  it('카드에 나이, 언어, pinned 프로젝트, 관심사, 공통점을 담는다', async () => {
    const viewer = await createActiveUser(app, VIEWER_PROFILE)
    await addLanguages(viewer.id, [
      ['TypeScript', '70.00'],
      ['C', '30.00'],
    ])
    await addInterests(viewer.id, ['커피', '등산'])
    const candidate = await createActiveUser(
      app,
      { ...CANDIDATE_PROFILE, displayName: '지원', birthYear: 2003, region: 'busan', bio: '반가워요' },
      { avatarUrl: 'https://avatars.example.test/u/candidate' }
    )
    await addLanguages(candidate.id, [
      ['Go', '20.25'],
      ['TypeScript', '70.50'],
      ['C', '9.25'],
    ])
    await addInterests(candidate.id, ['커피', '요리', '등산'])
    await addRepo(candidate.id, { name: 'second', isPinned: true, pinnedOrder: 1, stars: 3, primaryLanguage: 'Go', description: '두 번째' })
    await addRepo(candidate.id, { name: 'first', isPinned: true, pinnedOrder: 0, stars: 12 })
    await addRepo(candidate.id, { name: 'not-pinned', stars: 99 })
    await addRepo(viewer.id, { name: 'viewer-pinned', isPinned: true, pinnedOrder: 0 })

    const response = await getFeed(viewer.id)

    expect(response.body).toStrictEqual([
      {
        userId: candidate.id,
        displayName: '지원',
        avatarUrl: 'https://avatars.example.test/u/candidate',
        age: 28,
        region: 'busan',
        bio: '반가워요',
        languages: [
          { name: 'TypeScript', percentage: 70.5 },
          { name: 'Go', percentage: 20.25 },
          { name: 'C', percentage: 9.25 },
        ],
        pinnedRepos: [
          { name: 'first', description: null, primaryLanguage: null, stars: 12 },
          { name: 'second', description: '두 번째', primaryLanguage: 'Go', stars: 3 },
        ],
        interests: ['등산', '요리', '커피'],
        commonLanguages: ['C', 'TypeScript'],
        commonInterests: ['등산', '커피'],
      },
    ])
  })

  it('응답 어디에도 githubLogin과 url 키가 없고 로그인 이름·레포 주소 값도 없다', async () => {
    const viewer = await createActiveUser(app, VIEWER_PROFILE)
    const candidate = await createActiveUser(app, CANDIDATE_PROFILE, { githubLogin: 'secret-login' })
    await addRepo(candidate.id, { name: 'project', url: 'https://github.com/secret-login/project', isPinned: true, pinnedOrder: 0 })

    const response = await getFeed(viewer.id)

    const keys = collectKeys(response.body)
    expect(response.body).toHaveLength(1)
    expect(keys).not.toContain('githubLogin')
    expect(keys).not.toContain('url')
    expect(JSON.stringify(response.body)).not.toContain('secret-login')
  })

  it('조건에 맞는 사람이 없으면 빈 배열이다', async () => {
    const viewer = await createActiveUser(app, VIEWER_PROFILE)
    await createActiveUser(app, { ...CANDIDATE_PROFILE, gender: 'male' })

    const response = await getFeed(viewer.id)

    expect(response.status).toBe(200)
    expect(response.body).toEqual([])
  })

  it('온보딩 중인 사용자이면 403 ONBOARDING_REQUIRED다', async () => {
    const onboardingUser = await createUser(app)
    await createActiveUser(app, CANDIDATE_PROFILE)

    const response = await getFeed(onboardingUser.id)

    expect(response.status).toBe(403)
    expect(response.body.code).toBe('ONBOARDING_REQUIRED')
  })

  it('쿠키가 없으면 401 UNAUTHORIZED다', async () => {
    const response = await request(app.getHttpServer()).get('/api/cards')

    expect(response.status).toBe(401)
    expect(response.body.code).toBe('UNAUTHORIZED')
  })

  it.each([
    ['', 10],
    ['?limit=1', 1],
    ['?limit=3', 3],
    ['?limit=20', 20],
  ])('후보가 22명이고 쿼리가 "%s"이면 %i장을 준다', async (query, expectedCount) => {
    const viewer = await createActiveUser(app, VIEWER_PROFILE)
    for (let index = 0; index < 22; index += 1) await createActiveUser(app, CANDIDATE_PROFILE)

    const response = await getFeed(viewer.id, query)

    expect(response.status).toBe(200)
    expect(response.body).toHaveLength(expectedCount)
  })

  it.each([['0'], ['21'], ['-1'], ['1.5'], ['abc'], ['']])('limit이 "%s"이면 400 INVALID_INPUT이고 issue path는 limit이다', async limit => {
    const viewer = await createActiveUser(app, VIEWER_PROFILE)

    const response = await getFeed(viewer.id, `?limit=${limit}`)

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('INVALID_INPUT')
    expect(response.body.issues).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'limit' })]))
  })

  it('반응하면 다음 요청에서 그 카드가 빠져 다음 묶음이 나온다', async () => {
    const viewer = await createActiveUser(app, VIEWER_PROFILE)
    for (let index = 0; index < 5; index += 1) await createActiveUser(app, CANDIDATE_PROFILE)
    const firstResponse = await getFeed(viewer.id, '?limit=3')
    const firstUserIds = readUserIds(firstResponse)
    for (const targetId of firstUserIds) await addReaction(viewer.id, targetId, 'pass')

    const secondResponse = await getFeed(viewer.id, '?limit=3')

    const secondUserIds = readUserIds(secondResponse)
    expect(firstUserIds).toHaveLength(3)
    expect(secondUserIds).toHaveLength(2)
    expect(secondUserIds.filter(userId => firstUserIds.includes(userId))).toEqual([])
  })
})

describe('카드 피드 후보 상한 (e2e)', () => {
  const CANDIDATE_MAX = 2
  let app: INestApplication<App>

  const readFeedUserIds = async (viewerId: number): Promise<number[]> => {
    const response = await request(app.getHttpServer())
      .get('/api/cards?limit=20')
      .set('Cookie', await authCookie(app, viewerId))
    const cards: ICardResponse[] = response.body
    return cards.map(card => card.userId).toSorted((left, right) => left - right)
  }

  beforeAll(async () => {
    // 500명을 넣지 않고도 상한에 걸리는 상황을 만들려고 상한을 2로 낮춤
    app = await createTestApp(builder =>
      builder
        .overrideProvider(Clock)
        .useValue({ now: () => NOW })
        .overrideProvider(CARD_FEED_CANDIDATE_MAX_TOKEN)
        .useValue(CANDIDATE_MAX)
    )
  })

  beforeEach(async () => {
    await resetDatabase(app)
  })

  afterAll(async () => {
    await app.close()
  })

  it.each<[string, Partial<Profile>, Partial<Profile>]>([
    ['보는 사람이 원하지 않는 성별', {}, { gender: 'male' }],
    ['보는 사람의 성별을 원하지 않음', {}, { preferredGenders: ['female', 'nonbinary'] }],
    ['보는 사람이 원하는 나이보다 어림', {}, { birthYear: 2007 }],
    ['보는 사람이 원하는 나이보다 많음', {}, { birthYear: 1995 }],
    ['보는 사람이 상대가 원하는 나이보다 어림', {}, { ageMin: 31 }],
    ['보는 사람이 상대가 원하는 나이보다 많음', {}, { ageMax: 29 }],
    ['상대가 같은 지역만 보는데 지역이 다름', {}, { region: 'busan', isSameRegionOnly: true }],
    ['보는 사람이 같은 지역만 보는데 지역이 다름', { isSameRegionOnly: true }, { region: 'busan' }],
  ])('조건이 안 맞는 최근 가입자(%s)가 상한을 채워도 조건이 맞는 사람이 나온다', async (_reason, viewerOverrides, ineligibleOverrides) => {
    const viewer = await createActiveUser(app, { ...VIEWER_PROFILE, ...viewerOverrides })
    const eligible = await createActiveUser(app, CANDIDATE_PROFILE)
    for (let index = 0; index < CANDIDATE_MAX; index += 1) await createActiveUser(app, { ...CANDIDATE_PROFILE, ...ineligibleOverrides })

    expect(await readFeedUserIds(viewer.id)).toEqual([eligible.id])
  })

  it('원하는 성별이 여럿이어도 조건이 맞는 사람을 상한까지 고른다', async () => {
    const viewer = await createActiveUser(app, { ...VIEWER_PROFILE, gender: 'nonbinary', preferredGenders: ['female', 'nonbinary'] })
    const female = await createActiveUser(app, { ...CANDIDATE_PROFILE, gender: 'female', preferredGenders: ['male', 'nonbinary'] })
    const nonbinary = await createActiveUser(app, { ...CANDIDATE_PROFILE, gender: 'nonbinary', preferredGenders: ['nonbinary', 'female'] })
    await createActiveUser(app, { ...CANDIDATE_PROFILE, gender: 'male', preferredGenders: ['male', 'female', 'nonbinary'] })
    await createActiveUser(app, { ...CANDIDATE_PROFILE, gender: 'female', preferredGenders: ['male', 'female'] })

    expect(await readFeedUserIds(viewer.id)).toEqual([female.id, nonbinary.id])
  })

  it('조건이 맞는 사람이 상한보다 많으면 상한만큼만 나온다', async () => {
    const viewer = await createActiveUser(app, VIEWER_PROFILE)
    for (let index = 0; index < CANDIDATE_MAX + 2; index += 1) await createActiveUser(app, CANDIDATE_PROFILE)

    expect(await readFeedUserIds(viewer.id)).toHaveLength(CANDIDATE_MAX)
  })
})
