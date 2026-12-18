import { CARD_FILTER_NOW } from '../../test/constants/cards.constant'
import { type IEligibilityInput, isMutuallyEligible } from './cardFilter.util'

// CARD_FILTER_NOW 기준 30세
const createPerson = (overrides: Partial<IEligibilityInput> = {}): IEligibilityInput => ({
  gender: 'female',
  preferredGenders: ['male', 'female', 'nonbinary'],
  birthYear: 1996,
  region: 'seoul',
  ageMin: 19,
  ageMax: 99,
  isSameRegionOnly: false,
  ...overrides,
})

describe('isMutuallyEligible', () => {
  it('성별 선호, 나이 범위, 지역 조건이 서로 맞으면 통과한다', () => {
    const viewer = createPerson({ gender: 'male', preferredGenders: ['female'] })
    const candidate = createPerson({ gender: 'female', preferredGenders: ['male'] })

    expect(isMutuallyEligible(viewer, candidate, CARD_FILTER_NOW)).toBe(true)
  })

  it.each<[string, Partial<IEligibilityInput>, Partial<IEligibilityInput>]>([
    ['보는 사람이 상대의 성별을 원하지 않음', { gender: 'male', preferredGenders: ['male'] }, { gender: 'female', preferredGenders: ['male'] }],
    ['상대가 보는 사람의 성별을 원하지 않음', { gender: 'male', preferredGenders: ['female'] }, { gender: 'female', preferredGenders: ['female'] }],
    ['상대가 보는 사람의 최소 나이보다 어림', { ageMin: 31 }, {}],
    ['상대가 보는 사람의 최대 나이보다 많음', { ageMax: 29 }, {}],
    ['보는 사람이 상대의 최소 나이보다 어림', {}, { ageMin: 31 }],
    ['보는 사람이 상대의 최대 나이보다 많음', {}, { ageMax: 29 }],
    ['보는 사람만 같은 지역만 보기인데 지역이 다름', { region: 'seoul', isSameRegionOnly: true }, { region: 'busan' }],
    ['상대만 같은 지역만 보기인데 지역이 다름', { region: 'seoul' }, { region: 'busan', isSameRegionOnly: true }],
  ])('%s이면 걸러진다', (_reason, viewerOverrides, candidateOverrides) => {
    const viewer = createPerson(viewerOverrides)
    const candidate = createPerson(candidateOverrides)

    expect(isMutuallyEligible(viewer, candidate, CARD_FILTER_NOW)).toBe(false)
  })

  it.each<[string, Partial<IEligibilityInput>, Partial<IEligibilityInput>]>([
    ['둘 다 같은 지역만 보기가 아니고 지역이 다름', { region: 'seoul' }, { region: 'busan' }],
    ['보는 사람이 같은 지역만 보기이고 지역이 같음', { region: 'jeju', isSameRegionOnly: true }, { region: 'jeju' }],
    ['상대가 같은 지역만 보기이고 지역이 같음', { region: 'jeju' }, { region: 'jeju', isSameRegionOnly: true }],
    [
      '성별이 nonbinary이고 서로 원함',
      { gender: 'nonbinary', preferredGenders: ['nonbinary'] },
      { gender: 'nonbinary', preferredGenders: ['nonbinary'] },
    ],
  ])('%s이면 통과한다', (_reason, viewerOverrides, candidateOverrides) => {
    const viewer = createPerson(viewerOverrides)
    const candidate = createPerson(candidateOverrides)

    expect(isMutuallyEligible(viewer, candidate, CARD_FILTER_NOW)).toBe(true)
  })

  it.each([
    [29, 29, false],
    [30, 30, true],
    [31, 31, false],
    [19, 29, false],
    [19, 30, true],
    [30, 99, true],
    [31, 99, false],
  ])('보는 사람의 범위가 %i~%i세이고 상대가 30세이면 통과 여부는 %s다', (ageMin, ageMax, isEligible) => {
    const viewer = createPerson({ ageMin, ageMax })
    const candidate = createPerson({ birthYear: 1996 })

    expect(isMutuallyEligible(viewer, candidate, CARD_FILTER_NOW)).toBe(isEligible)
  })

  it.each([
    [19, 29, false],
    [19, 30, true],
    [30, 99, true],
    [31, 99, false],
  ])('상대의 범위가 %i~%i세이고 보는 사람이 30세이면 통과 여부는 %s다', (ageMin, ageMax, isEligible) => {
    const viewer = createPerson({ birthYear: 1996 })
    const candidate = createPerson({ ageMin, ageMax })

    expect(isMutuallyEligible(viewer, candidate, CARD_FILTER_NOW)).toBe(isEligible)
  })

  it('해가 바뀌어 상대가 범위를 넘으면 걸러진다', () => {
    const viewer = createPerson({ ageMax: 30 })
    const candidate = createPerson({ birthYear: 1996 })

    expect(isMutuallyEligible(viewer, candidate, new Date('2026-12-31T23:59:59Z'))).toBe(true)
    expect(isMutuallyEligible(viewer, candidate, new Date('2027-01-01T00:00:00Z'))).toBe(false)
  })
})
