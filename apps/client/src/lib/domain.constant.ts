// API의 공통 상수와 같은 값. 한쪽만 고치면 어긋남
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

export const GENDER_LABEL = {
  male: '남성',
  female: '여성',
  nonbinary: '논바이너리',
} as const satisfies Record<TGender, string>

export const REGION_LABEL = {
  seoul: '서울',
  busan: '부산',
  daegu: '대구',
  incheon: '인천',
  gwangju: '광주',
  daejeon: '대전',
  ulsan: '울산',
  sejong: '세종',
  gyeonggi: '경기',
  gangwon: '강원',
  chungbuk: '충북',
  chungnam: '충남',
  jeonbuk: '전북',
  jeonnam: '전남',
  gyeongbuk: '경북',
  gyeongnam: '경남',
  jeju: '제주',
} as const satisfies Record<TRegion, string>

export const REPORT_REASON_LABEL = {
  spam: '스팸·광고',
  harassment: '괴롭힘·욕설',
  inappropriate: '부적절한 내용',
  fake: '가짜 계정',
  underage: '미성년자 의심',
  other: '기타',
} as const satisfies Record<TReportReason, string>
