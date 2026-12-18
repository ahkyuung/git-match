import { GENDERS, REGIONS, type TGender, type TRegion } from '../common/domain.constant'
import {
  SEED_AGE_MAX,
  SEED_AGE_MIN,
  SEED_BIRTH_YEAR_SPAN,
  SEED_BIRTH_YEAR_START,
  SEED_GITHUB_ID_START,
  SEED_INTEREST_COUNT,
  SEED_INTERESTS,
  SEED_LANGUAGES,
  SEED_LOGIN_PREFIX,
  SEED_PINNED_COUNT,
  SEED_REGION_COUNT,
  SEED_REPO_COUNT,
  SEED_SAME_REGION_EVERY,
  SEED_USER_COUNT,
} from './ops.constant'

export interface ISeedUser {
  githubId: string
  githubLogin: string
  avatarUrl: string
  profile: {
    displayName: string
    gender: TGender
    preferredGenders: TGender[]
    birthYear: number
    region: TRegion
    bio: string
    ageMin: number
    ageMax: number
    isSameRegionOnly: boolean
  }
  languages: { name: string; bytes: number; percentage: number }[]
  repos: { githubRepoId: string; name: string; stars: number; primaryLanguage: string; isPinned: boolean; pinnedOrder: number | null }[]
  interests: string[]
}

const PREFERRED_GENDERS: TGender[][] = [['female'], ['male'], ['male', 'female'], [...GENDERS]]
const LANGUAGE_PERCENTAGES = [60, 30, 10]
const LANGUAGE_BYTES_UNIT = 10_000

const pick = <T>(items: readonly T[], index: number): T => items[index % items.length] as T

const buildSeedUser = (index: number): ISeedUser => {
  const githubId = String(SEED_GITHUB_ID_START + index)
  const languages = LANGUAGE_PERCENTAGES.map((percentage, offset) => ({
    name: pick(SEED_LANGUAGES, index + offset),
    bytes: percentage * LANGUAGE_BYTES_UNIT,
    percentage,
  }))

  return {
    githubId,
    githubLogin: `${SEED_LOGIN_PREFIX}${index + 1}`,
    avatarUrl: `https://avatars.githubusercontent.com/u/${githubId}`,
    profile: {
      displayName: `시드${index + 1}`,
      gender: index % 2 === 0 ? 'male' : 'female',
      preferredGenders: pick(PREFERRED_GENDERS, index),
      birthYear: SEED_BIRTH_YEAR_START + (index % SEED_BIRTH_YEAR_SPAN),
      region: pick(REGIONS.slice(0, SEED_REGION_COUNT), index),
      bio: `개발과 ${pick(SEED_INTERESTS, index)}을 좋아하는 시드 사용자 ${index + 1}`,
      ageMin: SEED_AGE_MIN,
      ageMax: SEED_AGE_MAX,
      isSameRegionOnly: index % SEED_SAME_REGION_EVERY === 0,
    },
    languages,
    repos: Array.from({ length: SEED_REPO_COUNT }, (_, repoIndex) => ({
      githubRepoId: `${githubId}${repoIndex}`,
      name: `project-${index + 1}-${repoIndex + 1}`,
      stars: (index + 1) * (repoIndex + 1),
      primaryLanguage: pick(languages, repoIndex).name,
      isPinned: repoIndex < SEED_PINNED_COUNT,
      pinnedOrder: repoIndex < SEED_PINNED_COUNT ? repoIndex : null,
    })),
    interests: Array.from({ length: SEED_INTEREST_COUNT }, (_, offset) => pick(SEED_INTERESTS, index + offset)),
  }
}

export const buildSeedUsers = (): ISeedUser[] => Array.from({ length: SEED_USER_COUNT }, (_, index) => buildSeedUser(index))
