import { MAX_AGE, MIN_AGE } from '../common/domain.constant'
import { SEED_GITHUB_ID_START, SEED_PINNED_COUNT, SEED_USER_COUNT } from './ops.constant'
import { buildSeedUsers } from './seed.util'

describe('buildSeedUsers', () => {
  const users = buildSeedUsers()

  it('정해진 수만큼 만들고 githubId가 겹치지 않으며 가짜 범위에서 시작한다', () => {
    const ids = users.map(user => user.githubId)

    expect(users).toHaveLength(SEED_USER_COUNT)
    expect(new Set(ids).size).toBe(SEED_USER_COUNT)
    expect(ids.every(id => Number(id) >= SEED_GITHUB_ID_START)).toBe(true)
  })

  it('두 번 만들어도 같은 결과다', () => {
    expect(buildSeedUsers()).toEqual(users)
  })

  it('성별·지역·출생연도·선호가 다양하다', () => {
    expect(new Set(users.map(user => user.profile.gender)).size).toBeGreaterThan(1)
    expect(new Set(users.map(user => user.profile.region)).size).toBeGreaterThan(1)
    expect(new Set(users.map(user => user.profile.birthYear)).size).toBeGreaterThan(5)
    expect(new Set(users.map(user => user.profile.preferredGenders.join())).size).toBeGreaterThan(1)
  })

  it('나이 범위는 서비스 범위 안이고 최소가 최대보다 크지 않다', () => {
    for (const { profile } of users) {
      expect(profile.ageMin).toBeGreaterThanOrEqual(MIN_AGE)
      expect(profile.ageMax).toBeLessThanOrEqual(MAX_AGE)
      expect(profile.ageMin).toBeLessThanOrEqual(profile.ageMax)
    }
  })

  it('언어 비율의 합이 100이고 pinned 레포는 정해진 수이며 순서가 0부터다', () => {
    for (const user of users) {
      expect(user.languages.reduce((sum, language) => sum + language.percentage, 0)).toBe(100)
      const pinned = user.repos.filter(repo => repo.isPinned)
      expect(pinned.map(repo => repo.pinnedOrder)).toEqual(Array.from({ length: SEED_PINNED_COUNT }, (_, index) => index))
    }
  })

  it('한 사용자 안에서 언어와 관심사 이름이 겹치지 않는다', () => {
    for (const user of users) {
      expect(new Set(user.languages.map(language => language.name)).size).toBe(user.languages.length)
      expect(new Set(user.interests).size).toBe(user.interests.length)
    }
  })
})
