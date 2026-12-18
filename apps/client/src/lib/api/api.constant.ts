export const ERROR_CODES = [
  'INVALID_INPUT',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'ONBOARDING_REQUIRED',
  'NOT_FOUND',
  'CONFLICT',
  'GITHUB_REAUTH_REQUIRED',
  'RATE_LIMITED',
  'INTERNAL',
  'GITHUB_UNAVAILABLE',
] as const
export type TErrorCode = (typeof ERROR_CODES)[number]

export const GITHUB_LOGIN_URL = '/api/auth/github'

export const API_PREFIX = '/api'
export const REFRESH_PATH = '/auth/refresh'
export const FALLBACK_ERROR_MESSAGE = '요청을 처리하지 못했습니다'
