import { NOW } from '../../test/constants/cards.constant'
import type { GithubRepo } from '../database/entities/githubRepo.entity'
import type { UserLanguage } from '../database/entities/userLanguage.entity'
import { type ICardSource, toCardResponse } from './cards.util'

const createLanguage = (name: string, percentage: string): UserLanguage => ({ id: 1, userId: 2, name, bytes: '100', percentage }) as UserLanguage

const createRepo = (overrides: Partial<GithubRepo>): GithubRepo =>
  ({
    id: 1,
    userId: 2,
    githubRepoId: '900',
    name: 'repo',
    description: null,
    url: 'https://github.com/secret-login/repo',
    primaryLanguage: null,
    stars: 0,
    pushedAt: null,
    isPinned: true,
    pinnedOrder: 0,
    ...overrides,
  }) as GithubRepo

const createSource = (overrides: Partial<ICardSource> = {}): ICardSource => ({
  profile: { userId: 2, displayName: '지원', birthYear: 1996, region: 'busan', bio: '안녕하세요' },
  avatarUrl: 'https://avatars.example.test/u/2',
  languages: [],
  pinnedRepos: [],
  interests: [],
  viewerLanguages: [],
  viewerInterests: [],
  now: NOW,
  ...overrides,
})

describe('toCardResponse', () => {
  it('프로필과 아바타를 카드 모양으로 옮기고 나이는 올해에서 출생연도를 뺀 값이다', () => {
    const card = toCardResponse(createSource())

    expect(card).toStrictEqual({
      userId: 2,
      displayName: '지원',
      avatarUrl: 'https://avatars.example.test/u/2',
      age: 35,
      region: 'busan',
      bio: '안녕하세요',
      languages: [],
      pinnedRepos: [],
      interests: [],
      commonLanguages: [],
      commonInterests: [],
    })
  })

  it('언어는 비율이 높은 순이고 비율은 숫자다', () => {
    const languages = [createLanguage('Go', '9.50'), createLanguage('TypeScript', '70.25'), createLanguage('Rust', '20.25')]

    const card = toCardResponse(createSource({ languages }))

    expect(card.languages).toStrictEqual([
      { name: 'TypeScript', percentage: 70.25 },
      { name: 'Rust', percentage: 20.25 },
      { name: 'Go', percentage: 9.5 },
    ])
  })

  it('비율이 같은 언어는 이름순이다', () => {
    const languages = [createLanguage('Rust', '50.00'), createLanguage('Go', '50.00')]

    const card = toCardResponse(createSource({ languages }))

    expect(card.languages.map(language => language.name)).toEqual(['Go', 'Rust'])
  })

  it('pinned 프로젝트는 pinnedOrder 순이고 url을 싣지 않는다', () => {
    const pinnedRepos = [
      createRepo({ id: 11, name: 'second', pinnedOrder: 1, stars: 3, primaryLanguage: 'Go', description: '두 번째' }),
      createRepo({ id: 12, name: 'first', pinnedOrder: 0, stars: 7 }),
    ]

    const card = toCardResponse(createSource({ pinnedRepos }))

    expect(card.pinnedRepos).toStrictEqual([
      { name: 'first', description: null, primaryLanguage: null, stars: 7 },
      { name: 'second', description: '두 번째', primaryLanguage: 'Go', stars: 3 },
    ])
  })

  it('pinnedOrder가 비어 있는 프로젝트는 맨 뒤다', () => {
    const pinnedRepos = [createRepo({ id: 11, name: 'unordered', pinnedOrder: null }), createRepo({ id: 12, name: 'ordered', pinnedOrder: 5 })]

    const card = toCardResponse(createSource({ pinnedRepos }))

    expect(card.pinnedRepos.map(repo => repo.name)).toEqual(['ordered', 'unordered'])
  })

  it('관심사와 공통 언어·관심사는 이름순이다', () => {
    const source = createSource({
      languages: [createLanguage('TypeScript', '60.00'), createLanguage('Go', '30.00'), createLanguage('C', '10.00')],
      interests: ['커피', '등산', '요리'],
      viewerLanguages: ['TypeScript', 'Kotlin', 'C'],
      viewerInterests: ['커피', '등산', '독서'],
    })

    const card = toCardResponse(source)

    expect(card.interests).toEqual(['등산', '요리', '커피'])
    expect(card.commonLanguages).toEqual(['C', 'TypeScript'])
    expect(card.commonInterests).toEqual(['등산', '커피'])
  })
})
