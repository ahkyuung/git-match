import type { ICardResponse, IMeResponse, IMessageResponse, IProfileResponse } from '@/lib/api/contract.interface'

export const createProfile = (overrides: Partial<IProfileResponse> = {}): IProfileResponse => ({
  displayName: '김개발',
  gender: 'female',
  preferredGenders: ['male'],
  birthYear: 1996,
  region: 'seoul',
  bio: '타입스크립트를 좋아합니다',
  ageMin: 25,
  ageMax: 35,
  isSameRegionOnly: false,
  ...overrides,
})

export const createMe = (overrides: Partial<IMeResponse> = {}): IMeResponse => ({
  id: 1,
  githubLogin: 'octocat',
  avatarUrl: 'https://avatars.githubusercontent.com/u/1',
  status: 'active',
  lastSyncedAt: '2026-10-04T00:00:00.000Z',
  isGithubLinked: true,
  profile: createProfile(),
  languages: [{ name: 'TypeScript', percentage: 100 }],
  pinnedRepos: [],
  interests: ['react'],
  ...overrides,
})

export const createCard = (overrides: Partial<ICardResponse> = {}): ICardResponse => ({
  userId: 2,
  displayName: '이코딩',
  avatarUrl: 'https://avatars.githubusercontent.com/u/2',
  age: 29,
  region: 'seoul',
  bio: '주말에는 오픈소스에 기여합니다',
  languages: [{ name: 'TypeScript', percentage: 100 }],
  pinnedRepos: [{ name: 'side-project', description: null, primaryLanguage: 'TypeScript', stars: 3 }],
  interests: ['react'],
  commonLanguages: ['TypeScript'],
  commonInterests: ['react'],
  ...overrides,
})

export const createMessage = (overrides: Partial<IMessageResponse> = {}): IMessageResponse => ({
  id: 1,
  matchId: 5,
  senderId: 2,
  content: '안녕하세요',
  createdAt: '2026-10-04T00:00:00.000Z',
  readAt: null,
  ...overrides,
})
