import type { GithubRepo } from '../database/entities/githubRepo.entity'
import type { Profile } from '../database/entities/profile.entity'
import type { User } from '../database/entities/user.entity'
import type { UserLanguage } from '../database/entities/userLanguage.entity'
import { toMeResponse, toProfileResponse, toRepoResponse } from './users.util'

const createUser = (overrides: Partial<User> = {}): User =>
  ({
    id: 7,
    githubId: '1007',
    githubLogin: 'octocat',
    avatarUrl: 'https://avatars.example.test/u/7',
    githubTokenEncrypted: 'secret',
    status: 'active',
    lastSyncedAt: new Date('2026-06-01T03:00:00.000Z'),
    createdAt: new Date('2026-05-01T00:00:00.000Z'),
    updatedAt: new Date('2026-05-02T00:00:00.000Z'),
    ...overrides,
  }) as User

const createProfile = (): Profile =>
  ({
    userId: 7,
    displayName: '옥토',
    gender: 'female',
    preferredGenders: ['male', 'nonbinary'],
    birthYear: 1995,
    region: 'seoul',
    bio: '안녕하세요',
    ageMin: 25,
    ageMax: 35,
    isSameRegionOnly: true,
    createdAt: new Date('2026-05-01T00:00:00.000Z'),
    updatedAt: new Date('2026-05-02T00:00:00.000Z'),
  }) as Profile

const createRepo = (overrides: Partial<GithubRepo> = {}): GithubRepo =>
  ({
    id: 3,
    userId: 7,
    githubRepoId: '9001',
    name: 'git-match',
    description: null,
    url: 'https://github.com/octocat/git-match',
    primaryLanguage: 'TypeScript',
    stars: 12,
    pushedAt: new Date('2026-05-30T00:00:00.000Z'),
    isPinned: true,
    pinnedOrder: 0,
    ...overrides,
  }) as GithubRepo

describe('toProfileResponse', () => {
  it('계약에 있는 필드만 옮긴다', () => {
    expect(toProfileResponse(createProfile())).toEqual({
      displayName: '옥토',
      gender: 'female',
      preferredGenders: ['male', 'nonbinary'],
      birthYear: 1995,
      region: 'seoul',
      bio: '안녕하세요',
      ageMin: 25,
      ageMax: 35,
      isSameRegionOnly: true,
    })
  })
})

describe('toRepoResponse', () => {
  it('계약에 있는 필드만 옮긴다', () => {
    expect(toRepoResponse(createRepo())).toEqual({
      id: 3,
      name: 'git-match',
      description: null,
      url: 'https://github.com/octocat/git-match',
      primaryLanguage: 'TypeScript',
      stars: 12,
      isPinned: true,
    })
  })
})

describe('toMeResponse', () => {
  it('사용자와 딸린 데이터를 응답 모양으로 합친다', () => {
    // decimal 컬럼은 드라이버가 문자열로 줌
    const languages = [{ name: 'TypeScript', percentage: '61.50' }] as UserLanguage[]

    const response = toMeResponse({
      user: createUser(),
      isGithubLinked: true,
      profile: createProfile(),
      languages,
      pinnedRepos: [createRepo()],
      interests: ['rust', '등산'],
    })

    expect(response).toEqual({
      id: 7,
      githubLogin: 'octocat',
      avatarUrl: 'https://avatars.example.test/u/7',
      status: 'active',
      lastSyncedAt: '2026-06-01T03:00:00.000Z',
      isGithubLinked: true,
      profile: toProfileResponse(createProfile()),
      languages: [{ name: 'TypeScript', percentage: 61.5 }],
      pinnedRepos: [toRepoResponse(createRepo())],
      interests: ['rust', '등산'],
    })
  })

  it('온보딩 전이라 프로필과 동기화 기록이 없으면 null로 둔다', () => {
    const response = toMeResponse({
      user: createUser({ status: 'onboarding', lastSyncedAt: null }),
      isGithubLinked: false,
      profile: null,
      languages: [],
      pinnedRepos: [],
      interests: [],
    })

    expect(response).toMatchObject({ status: 'onboarding', lastSyncedAt: null, isGithubLinked: false, profile: null, languages: [], pinnedRepos: [] })
  })
})
