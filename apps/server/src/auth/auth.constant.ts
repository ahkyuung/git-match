import { MS_PER_SECOND } from '../common/time.constant'

export const ACCESS_TOKEN_COOKIE = 'gm_access'
export const REFRESH_TOKEN_COOKIE = 'gm_refresh'
export const OAUTH_STATE_COOKIE = 'gm_oauth_state'

export const REFRESH_COOKIE_PATH = '/api/auth'
export const OAUTH_STATE_COOKIE_PATH = `${REFRESH_COOKIE_PATH}/github`
export const LOGIN_PATH = '/login'

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60
export const REFRESH_TOKEN_TTL_SECONDS = 14 * 24 * 60 * 60
export const OAUTH_STATE_TTL_SECONDS = 10 * 60

export const LOGIN_SYNC_WAIT_MS = 8_000

export const GITHUB_OAUTH_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize'
export const GITHUB_OAUTH_TOKEN_URL = 'https://github.com/login/oauth/access_token'
export const GITHUB_OAUTH_USER_URL = 'https://api.github.com/user'
export const GITHUB_OAUTH_SCOPE = 'read:user'
export const GITHUB_OAUTH_REQUEST_TIMEOUT_MS = 10_000

export const OAUTH_STATE_BYTES = 32
export const REFRESH_TOKEN_BYTES = 32
/** 두 탭이 같은 토큰으로 동시에 갱신한 경우를 탈취로 보지 않는 시간 */
export const REFRESH_TOKEN_REUSE_GRACE_MS = 10 * MS_PER_SECOND

export const IS_PUBLIC_KEY = 'isPublic'
