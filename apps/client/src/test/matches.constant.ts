import type { IMatchDetailResponse } from '@/lib/api/contract.interface'

import { createCard } from './fixtures'

export const MATCH: IMatchDetailResponse = {
  id: 5,
  partner: { userId: 2, displayName: '이코딩', avatarUrl: 'https://avatars.githubusercontent.com/u/2', githubLogin: 'leecoding' },
  card: createCard(),
  pinnedRepos: [
    {
      id: 11,
      name: 'side-project',
      description: '사이드 프로젝트',
      url: 'https://github.com/leecoding/side-project',
      primaryLanguage: 'TypeScript',
      stars: 3,
      isPinned: true,
    },
  ],
  createdAt: '2026-10-04T00:00:00.000Z',
}

export const MATCH_WITHOUT_REPOS: IMatchDetailResponse = { ...MATCH, id: 3, pinnedRepos: [] }
