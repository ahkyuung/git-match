import { MATCH } from '../../test/constants/matches.constant'
import type { GithubRepo } from '../database/entities/githubRepo.entity'
import type { Message } from '../database/entities/message.entity'
import type { Profile } from '../database/entities/profile.entity'
import { getPartnerId, sortUserPair, toMatchEvent, toMatchPartnerResponse, toMatchRepoResponse, toMessageResponse } from './matches.util'

describe('sortUserPair', () => {
  it.each([
    [3, 7],
    [7, 3],
  ])('%i와 %i를 넣으면 작은 id가 앞에 온다', (first, second) => {
    expect(sortUserPair(first, second)).toEqual([3, 7])
  })
})

describe('getPartnerId', () => {
  it.each([
    [3, 7],
    [7, 3],
  ])('사용자 %i가 보면 상대는 %i다', (userId, partnerId) => {
    expect(getPartnerId(MATCH, userId)).toBe(partnerId)
  })
})

describe('toMatchEvent', () => {
  it('매칭을 넣으면 매칭 id와 두 사용자 id를 담는다', () => {
    expect(toMatchEvent(MATCH)).toEqual({ matchId: 5, userIds: [3, 7] })
  })
})

describe('toMatchPartnerResponse', () => {
  it('프로필과 사용자를 넣으면 표시 이름과 GitHub 로그인 이름을 함께 준다', () => {
    const profile = {
      userId: 7,
      displayName: '지수',
      user: { id: 7, githubLogin: 'jisoo', avatarUrl: 'https://avatars.example.test/u/7' },
    } as Profile

    expect(toMatchPartnerResponse(profile)).toEqual({
      userId: 7,
      displayName: '지수',
      avatarUrl: 'https://avatars.example.test/u/7',
      githubLogin: 'jisoo',
    })
  })
})

describe('toMessageResponse', () => {
  const message = { id: 11, matchId: 5, senderId: 7, content: '안녕하세요', createdAt: new Date('2026-10-04T01:02:03.000Z'), readAt: null } as Message

  it('읽지 않은 메시지이면 readAt이 null이다', () => {
    expect(toMessageResponse(message)).toEqual({
      id: 11,
      matchId: 5,
      senderId: 7,
      content: '안녕하세요',
      createdAt: '2026-10-04T01:02:03.000Z',
      readAt: null,
    })
  })

  it('읽은 메시지이면 readAt을 ISO 문자열로 준다', () => {
    const readMessage = { ...message, readAt: new Date('2026-10-04T02:00:00.000Z') } as Message

    expect(toMessageResponse(readMessage).readAt).toBe('2026-10-04T02:00:00.000Z')
  })
})

describe('toMatchRepoResponse', () => {
  it('레포를 넣으면 URL을 포함하고 내부 컬럼은 뺀다', () => {
    const repo = {
      id: 21,
      userId: 7,
      githubRepoId: '9001',
      name: 'git-match',
      description: null,
      url: 'https://github.com/jisoo/git-match',
      primaryLanguage: 'TypeScript',
      stars: 12,
      pushedAt: null,
      isPinned: true,
      pinnedOrder: 0,
    } as GithubRepo

    expect(toMatchRepoResponse(repo)).toEqual({
      id: 21,
      name: 'git-match',
      description: null,
      url: 'https://github.com/jisoo/git-match',
      primaryLanguage: 'TypeScript',
      stars: 12,
      isPinned: true,
    })
  })
})
