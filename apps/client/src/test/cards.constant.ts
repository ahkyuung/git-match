import { createCard } from './fixtures'

export const FIRST = createCard({
  userId: 2,
  displayName: '이코딩',
  languages: [
    { name: 'TypeScript', percentage: 70 },
    { name: 'Go', percentage: 30 },
  ],
  commonLanguages: ['TypeScript'],
  interests: ['react', 'music'],
  commonInterests: ['react'],
  pinnedRepos: [{ name: 'side-project', description: '사이드 프로젝트', primaryLanguage: 'TypeScript', stars: 3 }],
})
export const SECOND = createCard({ userId: 3, displayName: '박러스트' })
export const THIRD = createCard({ userId: 4, displayName: '최고랭' })
export const FOURTH = createCard({ userId: 5, displayName: '정파이썬' })
