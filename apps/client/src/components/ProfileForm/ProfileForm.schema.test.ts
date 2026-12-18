import { describe, expect, it } from 'vitest'

import { BIO_MAX, DISPLAY_NAME_MAX, DISPLAY_NAME_MIN, MAX_AGE, MIN_AGE } from '@/lib/domain.constant'

import { createProfileSchema } from './ProfileForm.schema'

const currentYear = 2026
const schema = createProfileSchema(currentYear)

const createInput = (overrides: Record<string, unknown> = {}) => ({
  displayName: '김개발',
  gender: 'female',
  preferredGenders: ['male'],
  birthYear: 1996,
  region: 'seoul',
  bio: '',
  ageMin: 25,
  ageMax: 35,
  isSameRegionOnly: false,
  ...overrides,
})

const findIssuePaths = (input: unknown): string[] => {
  const result = schema.safeParse(input)

  return result.success ? [] : result.error.issues.map(issue => issue.path.join('.'))
}

describe('createProfileSchema', () => {
  it.each([
    ['정확히 만 19세', currentYear - MIN_AGE, true],
    ['만 18세', currentYear - MIN_AGE + 1, false],
    ['정확히 만 99세', currentYear - MAX_AGE, true],
    ['만 100세', currentYear - MAX_AGE - 1, false],
  ])('나이가 %s이면 통과 여부는 %s다', (_label, birthYear, isValid) => {
    expect(schema.safeParse(createInput({ birthYear })).success).toBe(isValid)
  })

  it.each([
    ['2자', 'a'.repeat(DISPLAY_NAME_MIN), true],
    ['20자', 'a'.repeat(DISPLAY_NAME_MAX), true],
    ['1자', 'a'.repeat(DISPLAY_NAME_MIN - 1), false],
    ['21자', 'a'.repeat(DISPLAY_NAME_MAX + 1), false],
    ['공백을 빼면 1자', ' a ', false],
    ['공백을 빼면 20자', ` ${'a'.repeat(DISPLAY_NAME_MAX)} `, true],
  ])('표시 이름이 %s이면 통과 여부는 %s다', (_label, displayName, isValid) => {
    expect(schema.safeParse(createInput({ displayName })).success).toBe(isValid)
  })

  it.each([
    ['300자', 'a'.repeat(BIO_MAX), true],
    ['301자', 'a'.repeat(BIO_MAX + 1), false],
  ])('한 줄 소개가 %s이면 통과 여부는 %s다', (_label, bio, isValid) => {
    expect(schema.safeParse(createInput({ bio })).success).toBe(isValid)
  })

  it('최소 나이가 최대 나이보다 크면 ageMax 항목에 오류를 남긴다', () => {
    expect(findIssuePaths(createInput({ ageMin: 40, ageMax: 30 }))).toEqual(['ageMax'])
  })

  it('최소 나이와 최대 나이가 같으면 통과한다', () => {
    expect(schema.safeParse(createInput({ ageMin: 30, ageMax: 30 })).success).toBe(true)
  })
})
