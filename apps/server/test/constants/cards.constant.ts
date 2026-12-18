import type { Profile } from '../../src/database/entities/profile.entity'

// 실제 시계를 쓰면 결과가 달라지게 실행하는 해와 다른 해로 고정함. 이 시각 기준 2001년생이 30세
export const NOW = new Date('2031-06-15T00:00:00Z')
export const VIEWER_ID = 1

export const VIEWER_PROFILE: Partial<Profile> = {
  gender: 'male',
  preferredGenders: ['female'],
  birthYear: 2001,
  region: 'seoul',
  ageMin: 25,
  ageMax: 35,
}
export const CANDIDATE_PROFILE: Partial<Profile> = { gender: 'female', preferredGenders: ['male'], birthYear: 2001, region: 'seoul' }

// 나이 계산과 자격 조건의 해 경계 검증용으로 카드 피드와 다른 해를 씀
export const CARD_FILTER_NOW = new Date('2026-06-15T00:00:00Z')
