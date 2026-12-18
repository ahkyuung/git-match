import type { IProfileInput } from '../../src/common/contract.interface'

export const USER_ID = 7
export const USER = { id: USER_ID }
export const NOW = new Date('2026-06-15T00:00:00.000Z')
// 이 시각에는 2007년생이 19세
export const BIRTH_YEAR_OF_19 = 2007

export const PROFILE_INPUT: IProfileInput = {
  displayName: '옥토',
  gender: 'female',
  preferredGenders: ['male', 'nonbinary'],
  birthYear: 1995,
  region: 'seoul',
  bio: '안녕하세요',
  ageMin: 25,
  ageMax: 35,
  isSameRegionOnly: true,
}

export const VALID_PROFILE_INPUT: IProfileInput = {
  displayName: '옥토',
  gender: 'female',
  preferredGenders: ['male', 'nonbinary'],
  birthYear: 1995,
  region: 'seoul',
  bio: '',
  ageMin: 19,
  ageMax: 99,
  isSameRegionOnly: false,
}
