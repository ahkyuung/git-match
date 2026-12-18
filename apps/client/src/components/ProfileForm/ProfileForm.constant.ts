import type { IProfileInput } from '@/lib/api/contract.interface'
import { GENDER_LABEL, GENDERS, MAX_AGE, MIN_AGE, REGION_LABEL, REGIONS } from '@/lib/domain.constant'

// 성별·지역·출생연도는 기본값이 없어야 사용자가 직접 고름
export const PROFILE_FORM_DEFAULT_VALUES = {
  displayName: '',
  preferredGenders: [],
  bio: '',
  ageMin: MIN_AGE,
  ageMax: MAX_AGE,
  isSameRegionOnly: false,
} satisfies Partial<IProfileInput>

export const PROFILE_FIELD_NAMES = [
  'displayName',
  'gender',
  'preferredGenders',
  'birthYear',
  'region',
  'bio',
  'ageMin',
  'ageMax',
  'isSameRegionOnly',
] as const satisfies readonly (keyof IProfileInput)[]

export const GENDER_OPTIONS = [{ value: '', label: '선택' }, ...GENDERS.map(value => ({ value, label: GENDER_LABEL[value] }))]
export const REGION_OPTIONS = [{ value: '', label: '선택' }, ...REGIONS.map(value => ({ value, label: REGION_LABEL[value] }))]
