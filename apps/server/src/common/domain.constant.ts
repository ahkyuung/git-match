export const GENDERS = ['male', 'female', 'nonbinary'] as const
export type TGender = (typeof GENDERS)[number]

export const REGIONS = [
  'seoul',
  'busan',
  'daegu',
  'incheon',
  'gwangju',
  'daejeon',
  'ulsan',
  'sejong',
  'gyeonggi',
  'gangwon',
  'chungbuk',
  'chungnam',
  'jeonbuk',
  'jeonnam',
  'gyeongbuk',
  'gyeongnam',
  'jeju',
] as const
export type TRegion = (typeof REGIONS)[number]

export const REPORT_REASONS = ['spam', 'harassment', 'inappropriate', 'fake', 'underage', 'other'] as const
export type TReportReason = (typeof REPORT_REASONS)[number]

export const USER_STATUSES = ['onboarding', 'active'] as const
export type TUserStatus = (typeof USER_STATUSES)[number]

export const REACTION_TYPES = ['like', 'pass'] as const
export type TReactionType = (typeof REACTION_TYPES)[number]

export const MATCH_STATUSES = ['active', 'closed'] as const
export type TMatchStatus = (typeof MATCH_STATUSES)[number]

export const MIN_AGE = 19
export const MAX_AGE = 99
export const DISPLAY_NAME_MIN = 2
export const DISPLAY_NAME_MAX = 20
export const BIO_MAX = 300
export const INTEREST_MAX_COUNT = 10
export const INTEREST_NAME_MAX = 30
export const PINNED_REPO_MAX = 6
export const LANGUAGE_MAX_COUNT = 8
export const MESSAGE_MAX = 1000
export const REPORT_DETAIL_MAX = 500
