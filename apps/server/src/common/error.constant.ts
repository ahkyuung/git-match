export const ERROR_STATUS = {
  INVALID_INPUT: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  ONBOARDING_REQUIRED: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  GITHUB_REAUTH_REQUIRED: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
  GITHUB_UNAVAILABLE: 502,
} as const

export type TErrorCode = keyof typeof ERROR_STATUS

export const INTERNAL_ERROR_MESSAGE = '일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요'
export const INVALID_INPUT_MESSAGE = '입력값을 확인해 주세요'

export const HTTP_STATUS_ERROR_CODE: Partial<Record<number, TErrorCode>> = {
  400: 'INVALID_INPUT',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'INVALID_INPUT',
  429: 'RATE_LIMITED',
}

export const ERROR_CODE_MESSAGE: Partial<Record<TErrorCode, string>> = {
  INVALID_INPUT: '요청을 처리할 수 없습니다',
  UNAUTHORIZED: '로그인이 필요합니다',
  FORBIDDEN: '권한이 없습니다',
  NOT_FOUND: '찾을 수 없습니다',
  CONFLICT: '이미 처리된 요청입니다',
  RATE_LIMITED: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요',
}

export interface IErrorIssue {
  path: string
  message: string
}

export interface IErrorResponse {
  statusCode: number
  code: TErrorCode
  message: string
  issues?: IErrorIssue[]
}
