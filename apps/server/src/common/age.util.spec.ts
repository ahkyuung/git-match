import { AGE_NOW } from '../../test/constants/common.constant'
import { calculateAge } from './age.util'

describe('calculateAge', () => {
  it('올해에서 출생연도를 뺀 값이다', () => {
    expect(calculateAge(1996, AGE_NOW)).toBe(30)
  })

  it.each([
    ['2026-12-31T23:59:59Z', 30],
    ['2027-01-01T00:00:00Z', 31],
    // 한국 시각으로는 2027년이지만 UTC로는 아직 2026년
    ['2027-01-01T08:59:59+09:00', 30],
  ])('시각이 %s이면 UTC 연도로 계산해 %i세다', (now, expectedAge) => {
    expect(calculateAge(1996, new Date(now))).toBe(expectedAge)
  })

  it.each([
    [2007, '2026-06-15T00:00:00.000Z', 19],
    [2008, '2026-06-15T00:00:00.000Z', 18],
    [2007, '2026-01-01T00:00:00.000Z', 19],
    [2007, '2026-12-31T23:59:59.999Z', 19],
    [2007, '2025-12-31T23:59:59.999Z', 18],
    [1927, '2026-06-15T00:00:00.000Z', 99],
  ])('%d년생이고 지금이 %s이면 %d살이다', (birthYear, now, expected) => {
    expect(calculateAge(birthYear, new Date(now))).toBe(expected)
  })
})
