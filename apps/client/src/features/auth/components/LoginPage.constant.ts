export const OAUTH_ERRORS = ['oauth_denied', 'oauth_state', 'oauth_failed'] as const
export type TOauthError = (typeof OAUTH_ERRORS)[number]

export const OAUTH_ERROR_MESSAGE = {
  oauth_denied: 'GitHub 로그인을 취소했습니다. 다시 시도해 주세요.',
  oauth_state: '로그인 요청이 만료되었습니다. 다시 시도해 주세요.',
  oauth_failed: 'GitHub 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.',
} as const satisfies Record<TOauthError, string>
