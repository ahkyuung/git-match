import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'

import { NOW, VIEWER_ID } from '../../test/constants/cards.constant'
import { Clock } from '../common/clock'
import { GithubRepo } from '../database/entities/githubRepo.entity'
import { Profile } from '../database/entities/profile.entity'
import type { User } from '../database/entities/user.entity'
import { UserInterest } from '../database/entities/userInterest.entity'
import { UserLanguage } from '../database/entities/userLanguage.entity'
import { CARD_FEED_CANDIDATE_MAX, CARD_FEED_CANDIDATE_MAX_TOKEN } from './cards.constant'
import { CardsService } from './cards.service'

interface IUserIdOptions {
  where: { userId: { value: number[] }; isPinned?: boolean }
}

const createProfile = (userId: number, overrides: Partial<Profile> = {}, joinedAt = new Date('2026-01-01T00:00:00Z')): Profile =>
  ({
    userId,
    user: { id: userId, githubLogin: `login${userId}`, avatarUrl: `https://avatars.example.test/u/${userId}`, createdAt: joinedAt } as User,
    displayName: `사용자${userId}`,
    gender: 'female',
    preferredGenders: ['male', 'female', 'nonbinary'],
    birthYear: 1996,
    region: 'seoul',
    bio: '',
    ageMin: 19,
    ageMax: 99,
    isSameRegionOnly: false,
    ...overrides,
  }) as Profile

const createLanguage = (userId: number, name: string, percentage = '50.00'): UserLanguage =>
  ({ id: 0, userId, name, bytes: '100', percentage }) as UserLanguage

const createUserInterest = (userId: number, name: string): UserInterest => ({ userId, interestId: 0, interest: { id: 0, name } }) as UserInterest

const createPinnedRepo = (userId: number, name: string, pinnedOrder: number): GithubRepo =>
  ({
    id: pinnedOrder + 1,
    userId,
    githubRepoId: '900',
    name,
    description: null,
    url: `https://github.com/login${userId}/${name}`,
    primaryLanguage: 'TypeScript',
    stars: 5,
    pushedAt: null,
    isPinned: true,
    pinnedOrder,
  }) as GithubRepo

describe('CardsService', () => {
  let profiles: Profile[]
  let candidates: Profile[]
  let languages: UserLanguage[]
  let userInterests: UserInterest[]
  let repos: GithubRepo[]
  let service: CardsService

  // 실제 저장소처럼 IN 목록에 든 사용자의 행만 돌려주고, 빈 IN 목록은 잘못된 SQL이 되므로 바로 실패시킴
  const createFindByUserIds = <T extends { userId: number }>(readRows: () => T[]) =>
    jest.fn(async (options: IUserIdOptions) => {
      const userIds = options.where.userId.value
      if (userIds.length === 0) throw new Error('빈 IN 목록으로 조회함')
      return readRows().filter(row => userIds.includes(row.userId))
    })

  const subQueryBuilder = {
    select: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getQuery: jest.fn(() => '(SELECT 1)'),
  }
  const queryBuilder = {
    innerJoinAndSelect: jest.fn().mockReturnThis(),
    subQuery: jest.fn(() => subQueryBuilder),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    setParameters: jest.fn().mockReturnThis(),
    getMany: jest.fn(async () => candidates),
  }
  const profileRepository = {
    findOne: jest.fn(async (options: { where: { userId: number } }) => profiles.find(profile => profile.userId === options.where.userId) ?? null),
    find: createFindByUserIds(() => profiles),
    createQueryBuilder: jest.fn(() => queryBuilder),
  }
  const languageRepository = { find: createFindByUserIds(() => languages) }
  const userInterestRepository = { find: createFindByUserIds(() => userInterests) }
  const repoRepository = { find: createFindByUserIds(() => repos.filter(repo => repo.isPinned)) }

  const countQueries = (): number =>
    profileRepository.findOne.mock.calls.length +
    profileRepository.find.mock.calls.length +
    queryBuilder.getMany.mock.calls.length +
    languageRepository.find.mock.calls.length +
    userInterestRepository.find.mock.calls.length +
    repoRepository.find.mock.calls.length

  const seedCandidates = (rows: Profile[]): void => {
    candidates = rows
    profiles = [createProfile(VIEWER_ID, { gender: 'male' }), ...rows]
  }

  beforeEach(async () => {
    jest.clearAllMocks()
    profiles = [createProfile(VIEWER_ID, { gender: 'male' })]
    candidates = []
    languages = []
    userInterests = []
    repos = []
    const moduleRef = await Test.createTestingModule({
      providers: [
        CardsService,
        { provide: getRepositoryToken(Profile), useValue: profileRepository },
        { provide: getRepositoryToken(UserLanguage), useValue: languageRepository },
        { provide: getRepositoryToken(UserInterest), useValue: userInterestRepository },
        { provide: getRepositoryToken(GithubRepo), useValue: repoRepository },
        { provide: Clock, useValue: { now: () => NOW } },
        { provide: CARD_FEED_CANDIDATE_MAX_TOKEN, useValue: CARD_FEED_CANDIDATE_MAX },
      ],
    }).compile()
    service = moduleRef.get(CardsService)
  })

  describe('buildCards', () => {
    it('넘겨받은 id 순서대로 카드를 돌려준다', async () => {
      profiles.push(createProfile(2), createProfile(3), createProfile(4))

      const cards = await service.buildCards(VIEWER_ID, [4, 2, 3])

      expect(cards.map(card => card.userId)).toEqual([4, 2, 3])
    })

    it('프로필이 없는 id는 건너뛴다', async () => {
      profiles.push(createProfile(2), createProfile(4))

      const cards = await service.buildCards(VIEWER_ID, [2, 3, 4, 999])

      expect(cards.map(card => card.userId)).toEqual([2, 4])
    })

    it('id가 없으면 조회하지 않고 빈 배열을 돌려준다', async () => {
      const cards = await service.buildCards(VIEWER_ID, [])

      expect(cards).toEqual([])
      expect(countQueries()).toBe(0)
    })

    it('카드에 프로필, 언어, pinned 프로젝트, 관심사, 보는 사람과의 공통점을 담는다', async () => {
      profiles.push(createProfile(2, { displayName: '지원', birthYear: 1990, region: 'busan', bio: '반가워요' }))
      languages.push(
        createLanguage(VIEWER_ID, 'TypeScript'),
        createLanguage(VIEWER_ID, 'Go'),
        createLanguage(2, 'Go', '30.00'),
        createLanguage(2, 'TypeScript', '60.50'),
        createLanguage(2, 'Rust', '9.50')
      )
      userInterests.push(
        createUserInterest(VIEWER_ID, '커피'),
        createUserInterest(VIEWER_ID, '등산'),
        createUserInterest(2, '커피'),
        createUserInterest(2, '요리')
      )
      repos.push(createPinnedRepo(2, 'second', 1), createPinnedRepo(2, 'first', 0))

      const cards = await service.buildCards(VIEWER_ID, [2])

      expect(cards).toStrictEqual([
        {
          userId: 2,
          displayName: '지원',
          avatarUrl: 'https://avatars.example.test/u/2',
          age: 41,
          region: 'busan',
          bio: '반가워요',
          languages: [
            { name: 'TypeScript', percentage: 60.5 },
            { name: 'Go', percentage: 30 },
            { name: 'Rust', percentage: 9.5 },
          ],
          pinnedRepos: [
            { name: 'first', description: null, primaryLanguage: 'TypeScript', stars: 5 },
            { name: 'second', description: null, primaryLanguage: 'TypeScript', stars: 5 },
          ],
          interests: ['요리', '커피'],
          commonLanguages: ['Go', 'TypeScript'],
          commonInterests: ['커피'],
        },
      ])
    })

    it('다른 사람의 언어·관심사·프로젝트가 카드에 섞이지 않는다', async () => {
      profiles.push(createProfile(2), createProfile(3))
      languages.push(createLanguage(2, 'Go'), createLanguage(3, 'Rust'))
      userInterests.push(createUserInterest(2, '커피'), createUserInterest(3, '요리'))
      repos.push(createPinnedRepo(2, 'mine', 0), createPinnedRepo(3, 'theirs', 0))

      const cards = await service.buildCards(VIEWER_ID, [3, 2])

      expect(cards.map(card => card.languages.map(language => language.name))).toEqual([['Rust'], ['Go']])
      expect(cards.map(card => card.interests)).toEqual([['요리'], ['커피']])
      expect(cards.map(card => card.pinnedRepos.map(repo => repo.name))).toEqual([['theirs'], ['mine']])
    })

    it('pinned가 아닌 프로젝트는 카드에 싣지 않는다', async () => {
      profiles.push(createProfile(2))
      repos.push(createPinnedRepo(2, 'pinned', 0), { ...createPinnedRepo(2, 'plain', 1), isPinned: false, pinnedOrder: null })

      const cards = await service.buildCards(VIEWER_ID, [2])

      expect(cards[0]?.pinnedRepos.map(repo => repo.name)).toEqual(['pinned'])
      expect(repoRepository.find.mock.calls[0]?.[0].where.isPinned).toBe(true)
    })

    it('보는 사람에게 프로필이 없어도 상대 카드를 만든다', async () => {
      profiles = [createProfile(2)]

      const cards = await service.buildCards(VIEWER_ID, [2])

      expect(cards.map(card => card.userId)).toEqual([2])
    })

    it('카드 수가 늘어도 조회 횟수는 같다', async () => {
      const manyIds = Array.from({ length: 30 }, (_unused, index) => index + 2)
      profiles.push(...manyIds.map(userId => createProfile(userId)))

      await service.buildCards(VIEWER_ID, [2])
      const queryCountForOne = countQueries()
      jest.clearAllMocks()
      await service.buildCards(VIEWER_ID, manyIds)

      expect(countQueries()).toBe(queryCountForOne)
    })
  })

  describe('getFeed', () => {
    it('서로 조건이 맞는 후보만 카드로 돌려준다', async () => {
      seedCandidates([
        createProfile(2),
        createProfile(3, { preferredGenders: ['female'] }),
        createProfile(4, { ageMin: 40 }),
        createProfile(5, { region: 'busan', isSameRegionOnly: true }),
        createProfile(6, { birthYear: 1950 }),
        createProfile(7, { ageMin: 35 }),
      ])
      profiles[0] = createProfile(VIEWER_ID, { gender: 'male', ageMax: 60 })

      const cards = await service.getFeed(VIEWER_ID, 10)

      expect(cards.map(card => card.userId).toSorted((left, right) => left - right)).toEqual([2, 7])
    })

    it('점수가 높은 순으로, 점수가 같으면 최근 가입 순으로 놓는다', async () => {
      seedCandidates([
        createProfile(2, { region: 'busan' }, new Date('2026-03-01T00:00:00Z')),
        createProfile(3, { region: 'busan' }, new Date('2026-05-01T00:00:00Z')),
        createProfile(4, { region: 'busan' }, new Date('2026-01-01T00:00:00Z')),
        createProfile(5, { region: 'busan' }, new Date('2026-02-01T00:00:00Z')),
      ])
      languages.push(createLanguage(VIEWER_ID, 'Go'), createLanguage(4, 'Go'))
      userInterests.push(createUserInterest(VIEWER_ID, '커피'), createUserInterest(5, '커피'))

      const cards = await service.getFeed(VIEWER_ID, 10)

      expect(cards.map(card => card.userId)).toEqual([5, 4, 3, 2])
    })

    it('같은 지역이면 1점을 더해 순서에 반영한다', async () => {
      seedCandidates([
        createProfile(2, { region: 'busan' }, new Date('2026-05-01T00:00:00Z')),
        createProfile(3, { region: 'seoul' }, new Date('2026-01-01T00:00:00Z')),
      ])

      const cards = await service.getFeed(VIEWER_ID, 10)

      expect(cards.map(card => card.userId)).toEqual([3, 2])
    })

    it('limit만큼만 점수 상위부터 돌려준다', async () => {
      seedCandidates([createProfile(2, { region: 'busan' }), createProfile(3, { region: 'busan' }), createProfile(4, { region: 'busan' })])
      languages.push(createLanguage(VIEWER_ID, 'Go'), createLanguage(3, 'Go'))
      userInterests.push(createUserInterest(VIEWER_ID, '커피'), createUserInterest(4, '커피'))

      const cards = await service.getFeed(VIEWER_ID, 2)

      expect(cards.map(card => card.userId)).toEqual([4, 3])
    })

    it('후보를 최근 가입순 500명까지만 가져오고 본인·반응한 사람·차단 관계를 SQL에서 뺀다', async () => {
      seedCandidates([createProfile(2)])

      await service.getFeed(VIEWER_ID, 10)

      expect(queryBuilder.limit).toHaveBeenCalledWith(CARD_FEED_CANDIDATE_MAX)
      expect(CARD_FEED_CANDIDATE_MAX).toBe(500)
      expect(queryBuilder.orderBy).toHaveBeenCalledWith('user.createdAt', 'DESC')
      expect(queryBuilder.setParameters).toHaveBeenCalledWith(expect.objectContaining({ viewerId: VIEWER_ID, status: 'active' }))
      expect(queryBuilder.andWhere.mock.calls.filter(([condition]) => String(condition).startsWith('NOT EXISTS'))).toHaveLength(3)
    })

    it('조건에 맞는 후보가 없으면 빈 IN 조회 없이 빈 배열을 돌려준다', async () => {
      seedCandidates([createProfile(2, { preferredGenders: ['female'] })])

      const cards = await service.getFeed(VIEWER_ID, 10)

      expect(cards).toEqual([])
      expect(languageRepository.find).not.toHaveBeenCalled()
      expect(userInterestRepository.find).not.toHaveBeenCalled()
      expect(repoRepository.find).not.toHaveBeenCalled()
    })

    it('SQL에서 걸러진 뒤 후보가 한 명도 없으면 빈 배열을 돌려준다', async () => {
      seedCandidates([])

      await expect(service.getFeed(VIEWER_ID, 10)).resolves.toEqual([])
    })

    it('보는 사람이 원하는 성별이 비어 있으면 후보를 조회하지 않고 빈 배열을 돌려준다', async () => {
      seedCandidates([createProfile(2)])
      profiles[0] = createProfile(VIEWER_ID, { gender: 'male', preferredGenders: [] })

      const cards = await service.getFeed(VIEWER_ID, 10)

      expect(cards).toEqual([])
      expect(queryBuilder.getMany).not.toHaveBeenCalled()
    })

    it('보는 사람의 프로필이 없으면 빈 배열을 돌려준다', async () => {
      candidates = [createProfile(2)]
      profiles = [createProfile(2)]

      await expect(service.getFeed(VIEWER_ID, 10)).resolves.toEqual([])
    })

    it('카드에 공통 언어와 공통 관심사를 담는다', async () => {
      seedCandidates([createProfile(2)])
      languages.push(createLanguage(VIEWER_ID, 'Go'), createLanguage(VIEWER_ID, 'C'), createLanguage(2, 'Go'), createLanguage(2, 'C'))
      userInterests.push(createUserInterest(VIEWER_ID, '커피'), createUserInterest(2, '커피'))

      const cards = await service.getFeed(VIEWER_ID, 10)

      expect(cards[0]?.commonLanguages).toEqual(['C', 'Go'])
      expect(cards[0]?.commonInterests).toEqual(['커피'])
    })

    it('카드에 githubLogin과 레포 url이 없다', async () => {
      seedCandidates([createProfile(2)])
      repos.push(createPinnedRepo(2, 'project', 0))

      const cards = await service.getFeed(VIEWER_ID, 10)

      expect(cards).toHaveLength(1)
      expect(JSON.stringify(cards)).not.toContain('githubLogin')
      expect(JSON.stringify(cards)).not.toContain('login2')
      expect(JSON.stringify(cards)).not.toContain('"url"')
    })

    it('후보 수가 늘어도 조회 횟수는 같다', async () => {
      seedCandidates([createProfile(2)])
      await service.getFeed(VIEWER_ID, 20)
      const queryCountForOne = countQueries()
      jest.clearAllMocks()
      seedCandidates(Array.from({ length: 60 }, (_unused, index) => createProfile(index + 2)))

      const cards = await service.getFeed(VIEWER_ID, 20)

      expect(cards).toHaveLength(20)
      expect(countQueries()).toBe(queryCountForOne)
    })
  })
})
